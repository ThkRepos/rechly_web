import { isValidVatRate } from "@/lib/vatDefaults";
import { ID, Permission, Query, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { writeClientWithMetadata } from "@/lib/server/clientMetadata";
import { eInvoiceWrite } from "@/lib/eRechnung/identifiers";
import { createInvoiceRecord, InvoiceWriteError, updateDraftInvoiceRecord } from "@/lib/server/invoiceWrite";
import { readEInvoiceData } from "@/lib/eRechnung/identifiers";
import { clientNotFoundMessage, findInvoiceDoc, invoiceNotFoundMessage } from "./queries";
import { writeInvoiceStatus } from "@/lib/server/invoiceStatusWrite";
import { roundCurrency } from "@/lib/currencyUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { productUnit } from "@/lib/units";
import { canDeleteInvoice } from "@/lib/invoiceStatus";
import { deleteTimeInvoice } from "@/lib/workspace/work";
import { WorkspaceError } from "@/lib/workspace/repository";

/**
 * Write-side MCP tool operations. Each mirrors the corresponding HTTP
 * route's document shape and owner permissions, adds the validation the
 * model needs (precise field errors instead of Appwrite 400s), and stamps
 * every document with the token's userId — never a client-supplied one.
 */

export class McpWriteError extends Error {}

const ownerPermissions = (userId: string) => [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
];

const required = (value: string | undefined, field: string, max: number): string => {
    const text = (value ?? "").trim();
    if (!text) throw new McpWriteError(`${field} is required.`);
    if (text.length > max) throw new McpWriteError(`${field} must be at most ${max} characters.`);
    return text;
};

const optional = (value: string | undefined, field: string, max: number): string | null => {
    const text = (value ?? "").trim();
    if (!text) return null;
    if (text.length > max) throw new McpWriteError(`${field} must be at most ${max} characters.`);
    return text;
};

const amount = (value: number, field: string): number => {
    if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000) {
        throw new McpWriteError(`${field} must be a number between 0 and 1000000000.`);
    }
    return value;
};

const taxRate = (value: number, field = "tax_rate_percent"): number => {
    if (!isValidVatRate(value)) {
        throw new McpWriteError(`${field} must be between 0 and 100 with at most two decimals.`);
    }
    return value;
};

export interface CreateClientInput {
    name: string;
    address_line1: string;
    postal_code: string;
    city: string;
    contact_person?: string;
    address_line2?: string;
    country?: string;
    email?: string;
    phone?: string;
    vat_id?: string;
}

export async function createClientRecord(db: Databases, userId: string, input: CreateClientInput) {
    const email = optional(input.email, "email", 128);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new McpWriteError("email must be a valid email address.");
    }
    const documentData: Record<string, unknown> = {
        userId,
        ...eInvoiceWrite(undefined),
        clientType: "company",
        name: required(input.name, "name", 128),
        contactPerson: optional(input.contact_person, "contact_person", 128),
        addressLine1: required(input.address_line1, "address_line1", 255),
        addressLine2: optional(input.address_line2, "address_line2", 255),
        postalCode: required(input.postal_code, "postal_code", 32),
        city: required(input.city, "city", 128),
        country: optional(input.country, "country", 128) || "Deutschland",
        email,
        phone: optional(input.phone, "phone", 48),
        vatId: optional(input.vat_id, "vat_id", 32),
        taxNumber: null,
        leitwegId: null,
        registrationDate: new Date().toISOString(),
        status: "active",
    };
    const documentId = ID.unique();
    const doc = await writeClientWithMetadata(db, documentData, (data) =>
        db.createDocument(DATABASE_ID, COLLECTIONS.CLIENTS, documentId, data, ownerPermissions(userId)),
    );
    return { id: doc.$id, name: String(doc.name ?? documentData.name) };
}

export type UpdateClientInput = Partial<CreateClientInput> & { client_id: string };

/**
 * Changes fields of the user's own client. Only the given fields change;
 * an empty string clears an optional field. Required fields can't be cleared.
 */
export async function updateClientRecord(db: Databases, userId: string, input: UpdateClientInput) {
    let doc;
    try {
        doc = await db.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, input.client_id);
    } catch {
        doc = null;
    }
    if (!doc || doc.userId !== userId) throw new McpWriteError(await clientNotFoundMessage(db, userId, input.client_id));

    const changes: Record<string, unknown> = {};
    if (input.name !== undefined) changes.name = required(input.name, "name", 128);
    if (input.address_line1 !== undefined) changes.addressLine1 = required(input.address_line1, "address_line1", 255);
    if (input.postal_code !== undefined) changes.postalCode = required(input.postal_code, "postal_code", 32);
    if (input.city !== undefined) changes.city = required(input.city, "city", 128);
    if (input.contact_person !== undefined) changes.contactPerson = optional(input.contact_person, "contact_person", 128);
    if (input.address_line2 !== undefined) changes.addressLine2 = optional(input.address_line2, "address_line2", 255);
    if (input.country !== undefined) changes.country = optional(input.country, "country", 128) || "Deutschland";
    if (input.phone !== undefined) changes.phone = optional(input.phone, "phone", 48);
    if (input.vat_id !== undefined) changes.vatId = optional(input.vat_id, "vat_id", 32);
    if (input.email !== undefined) {
        const email = optional(input.email, "email", 128);
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new McpWriteError("email must be a valid email address.");
        changes.email = email;
    }
    if (Object.keys(changes).length === 0) throw new McpWriteError("Nothing to change: give at least one field.");

    // Old and new value per field, so the assistant can show the user exactly what was overwritten.
    const changed = Object.keys(changes).map((field) => ({ field, from: doc[field] ?? null, to: changes[field] ?? null }));
    const updated = await db.updateDocument(DATABASE_ID, COLLECTIONS.CLIENTS, doc.$id, changes);
    return { id: updated.$id, name: String(updated.name ?? ""), changed };
}

export interface CreateProductInput {
    name: string;
    price: number;
    tax_rate_percent: number;
    description?: string;
    unit_of_measure?: string;
}

export async function createProductRecord(db: Databases, userId: string, input: CreateProductInput) {
    const doc = await db.createDocument(
        DATABASE_ID,
        COLLECTIONS.PRODUCTS,
        ID.unique(),
        {
            userId,
            name: required(input.name, "name", 255),
            description: optional(input.description, "description", 1000),
            price: amount(input.price, "price"),
            taxRatePercent: taxRate(input.tax_rate_percent),
            unitOfMeasure: productUnit(optional(input.unit_of_measure, "unit_of_measure", 32)),
        },
        ownerPermissions(userId),
    );
    return {
        id: doc.$id,
        name: String(doc.name ?? input.name),
        price: doc.price,
    };
}

type LineItemInput = CreateInvoiceInput["items"][number];

function validateLineItem(item: Partial<LineItemInput>, field: string) {
    required(item.description, `${field}.description`, 1000);
    if (!Number.isFinite(item.quantity) || (item.quantity as number) <= 0 || (item.quantity as number) > 1_000_000) {
        throw new McpWriteError(`${field}.quantity must be greater than 0.`);
    }
    amount(item.price as number, `${field}.price`);
    taxRate(item.tax_rate_percent as number, `${field}.tax_rate_percent`);
    if (
        item.discount_percent !== undefined &&
        (!Number.isFinite(item.discount_percent) || item.discount_percent < 0 || item.discount_percent > 100)
    ) {
        throw new McpWriteError(`${field}.discount_percent must be between 0 and 100.`);
    }
}

export interface CreateInvoiceInput {
    client_id: string;
    items: Array<{
        description: string;
        quantity: number;
        price: number;
        tax_rate_percent: number;
        unit_of_measure?: string;
        discount_percent?: number;
        product_id?: string;
    }>;
    issue_date?: string;
    due_date?: string;
    notes?: string;
    payment_terms?: string;
    /** "gross" when the item prices include VAT; default net. */
    price_mode?: "net" | "gross";
}

/**
 * Creates a DRAFT invoice through the same code path as the web UI
 * (number allocated sequentially, identifier snapshot taken). The user
 * reviews and finalizes it in Rechly or via set_invoice_status.
 */
export async function createInvoiceDraft(
    db: Databases,
    userId: string,
    input: CreateInvoiceInput,
    options: { idempotencyKey?: string | null } = {},
) {
    required(input.client_id, "client_id", 64);
    if (!Array.isArray(input.items) || input.items.length === 0) {
        throw new McpWriteError("items must contain at least one line item.");
    }
    if (input.items.length > 100) throw new McpWriteError("items must contain at most 100 line items.");
    for (const [index, item] of input.items.entries()) validateLineItem(item, `items[${index}]`);
    const created = await createInvoiceRecord(db, userId, {
        client_id: input.client_id,
        items: input.items,
        ...(input.issue_date ? { issue_date: input.issue_date } : {}),
        ...(input.due_date ? { due_date: input.due_date } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
        ...(input.payment_terms ? { payment_terms: input.payment_terms } : {}),
        ...(input.price_mode === "gross" ? { price_mode: "gross" } : {}),
    }, options);
    return { ...created, status: "draft" as const };
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "cancelled";

const ALLOWED_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
    draft: ["sent", "paid", "cancelled"],
    sent: ["paid", "cancelled"],
    paid: [],
    cancelled: [],
};

export interface StatusPreview {
    invoiceId: string;
    invoiceNumber: string | null;
    currentStatus: InvoiceStatus;
    requestedStatus: InvoiceStatus;
    totalGross: number;
    /** § 19 UStG: set when issuing this draft crosses the 100.000 € cap. */
    warning?: string;
}

/** The user's invoice by id or number, or an error that names the closest numbers. */
async function loadOwnedInvoice(db: Databases, userId: string, invoiceRef: string) {
    const doc = await findInvoiceDoc(db, userId, invoiceRef);
    if (!doc) throw new McpWriteError(await invoiceNotFoundMessage(db, userId, invoiceRef));
    return doc;
}

export async function setInvoiceStatus(
    db: Databases,
    userId: string,
    invoiceRef: string,
    requested: InvoiceStatus,
    confirm: boolean,
): Promise<StatusPreview & { applied: boolean }> {
    const doc = await loadOwnedInvoice(db, userId, invoiceRef);
    const invoiceId = doc.$id;
    const current = (typeof doc.status === "string" && doc.status in ALLOWED_TRANSITIONS
        ? doc.status
        : "draft") as InvoiceStatus;
    if (current === requested) {
        throw new McpWriteError(`Invoice is already ${requested}.`);
    }
    if (!ALLOWED_TRANSITIONS[current].includes(requested)) {
        throw new McpWriteError(
            `Cannot change a ${current} invoice to ${requested}. Paid and cancelled invoices are final.`,
        );
    }
    const preview: StatusPreview = {
        invoiceId,
        invoiceNumber: typeof doc.invoiceNumber === "string" ? doc.invoiceNumber : null,
        currentStatus: current,
        requestedStatus: requested,
        totalGross: roundCurrency(Number(doc.totalGross ?? 0)),
    };
    // § 19 UStG: tell the assistant (and so the user) before a draft is
    // issued that takes the year's turnover above the 100.000 € cap.
    if (current === "draft" && requested !== "cancelled") {
        try {
            const { loadSmallBusinessReport } = await import("@/lib/server/smallBusinessMonitor");
            const { crossing } = await loadSmallBusinessReport(db, userId, { invoiceId });
            if (crossing?.crosses || crossing?.alreadyExceeded) {
                preview.warning = crossing.alreadyExceeded
                    ? `Achtung (§ 19 UStG): Der Umsatz ${crossing.year} liegt bereits über 100.000 €. Rechnungen ohne Umsatzsteuer sind dann nicht mehr zulässig. Bitte vorher mit der Steuerberatung klären.`
                    : `Achtung (§ 19 UStG): Mit dieser Rechnung steigt der Umsatz ${crossing.year} auf ${crossing.after.toFixed(2)} € und überschreitet die 100.000-€-Grenze. Diese Rechnung ist bereits umsatzsteuerpflichtig. Bitte vorher mit der Steuerberatung klären.`;
            }
        } catch {
            // A failed check must not block the status change.
        }
    }
    if (!confirm) return { ...preview, applied: false };
    // "paid" records today as the paid date; other states clear it.
    await writeInvoiceStatus(db, doc, requested);
    return { ...preview, applied: true };
}

export interface DraftDeletePreview {
    invoiceId: string;
    invoiceNumber: string | null;
    client: string | null;
    totalGross: number;
    lines: number;
    /** Changes when the draft is edited, so an old preview no longer applies. */
    version: string;
    warning?: string;
}

/**
 * Deletes a draft, or describes what would be deleted. Only drafts qualify,
 * as in the web app: an issued invoice stays on record and is cancelled or
 * credited instead.
 */
export async function deleteInvoiceDraft(
    db: Databases,
    userId: string,
    invoiceRef: string,
    apply: boolean,
): Promise<DraftDeletePreview & { applied: boolean; deleted?: true }> {
    const doc = await loadOwnedInvoice(db, userId, invoiceRef);
    const invoiceId = doc.$id;
    const status = typeof doc.status === "string" ? doc.status : undefined;
    if (!canDeleteInvoice(status as Parameters<typeof canDeleteInvoice>[0])) {
        throw new McpWriteError(
            status === "cancelled"
                ? "Diese Rechnung ist storniert und bleibt aufbewahrt. Nur Entwürfe können gelöscht werden."
                : "Nur Entwürfe können gelöscht werden. Ausgestellte Rechnungen bleiben aufbewahrt: mit set_invoice_status stornieren oder mit create_credit_note eine Gutschrift erstellen.",
        );
    }
    const items = await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, [
        Query.equal("invoiceId", invoiceId), Query.limit(200),
    ]);
    let client: string | null = null;
    if (typeof doc.clientId === "string" && doc.clientId) {
        try {
            const clientDoc = await db.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, doc.clientId);
            if (clientDoc.userId === userId && typeof clientDoc.name === "string") client = clientDoc.name;
        } catch {
            // The name is only shown in the preview.
        }
    }
    const preview: DraftDeletePreview = {
        invoiceId,
        invoiceNumber: typeof doc.invoiceNumber === "string" && doc.invoiceNumber ? doc.invoiceNumber : null,
        client,
        totalGross: roundCurrency(Number(doc.totalGross ?? 0)),
        lines: items.documents.length,
        version: String(doc.$updatedAt ?? ""),
    };
    try {
        const offers = await db.listDocuments(DATABASE_ID, COLLECTIONS.OFFERS, [
            Query.equal("userId", userId), Query.limit(200),
        ]);
        const source = offers.documents.find((offer) => offer.convertedInvoiceId === invoiceId);
        if (source) {
            const number = typeof source.offerNumber === "string" && source.offerNumber ? ` ${source.offerNumber}` : "";
            preview.warning = `Dieser Entwurf wurde aus dem Angebot${number} erstellt. Das Angebot bleibt als umgewandelt markiert und kann danach nicht noch einmal umgewandelt werden.`;
        }
    } catch {
        // The hint is optional; deleting does not depend on it.
    }
    if (!apply) return { ...preview, applied: false };

    try {
        // A draft made from tracked time releases its time entries with it.
        if (await deleteTimeInvoice(db, userId, invoiceId)) return { ...preview, applied: true, deleted: true };
    } catch (error) {
        if (error instanceof WorkspaceError) throw new McpWriteError(error.message);
        throw error;
    }
    let remaining = items.documents;
    for (let round = 0; remaining.length > 0 && round < 5; round++) {
        for (const item of remaining) await db.deleteDocument(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, item.$id);
        remaining = (await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, [
            Query.equal("invoiceId", invoiceId), Query.limit(200),
        ])).documents;
    }
    await db.deleteDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId);
    return { ...preview, applied: true, deleted: true };
}

export interface CreateExpenseInput {
    vendor_name: string;
    amount_gross: number;
    date?: string;
    description?: string;
    vat_rate_percent?: number;
    category?: string;
}

export async function createExpenseRecord(db: Databases, userId: string, input: CreateExpenseInput) {
    const gross = amount(input.amount_gross, "amount_gross");
    const vatRatePercent = taxRate(input.vat_rate_percent ?? 19, "vat_rate_percent");
    const amountNet = roundCurrency(gross / (1 + vatRatePercent / 100));
    const date = input.date?.trim() || berlinIsoDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
        throw new McpWriteError("date must be an ISO date (YYYY-MM-DD).");
    }
    const doc = await db.createDocument(
        DATABASE_ID,
        COLLECTIONS.EXPENSES,
        ID.unique(),
        {
            userId,
            date,
            vendorName: required(input.vendor_name, "vendor_name", 200),
            description: optional(input.description, "description", 1000),
            amountNet,
            vatAmount: roundCurrency(gross - amountNet),
            amountGross: gross,
            vatRatePercent,
            category: optional(input.category, "category", 50) || "other",
            paymentMethod: "bank_transfer",
            status: "pending",
        },
        ownerPermissions(userId),
    );
    return { id: doc.$id, vendor: input.vendor_name, amount_gross: gross, date };
}

export interface UpdateInvoiceDraftInput {
    invoice_id: string;
    add_items?: LineItemInput[];
    /** Change fields of existing lines; `line` is the 1-based number from get_invoice. */
    update_items?: Array<Partial<LineItemInput> & { line: number }>;
    /** 1-based line numbers from get_invoice. */
    remove_lines?: number[];
    issue_date?: string;
    due_date?: string;
    notes?: string;
    payment_terms?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Change a DRAFT invoice: add, change or remove lines and update dates and
 * texts. Issued invoices are locked (GoBD) and must be corrected with a
 * credit note. Goes through the same update path as the dashboard editor.
 */
export async function updateInvoiceDraft(db: Databases, userId: string, input: UpdateInvoiceDraftInput) {
    const ref = required(input.invoice_id, "invoice_id", 64);
    const doc = await findInvoiceDoc(db, userId, ref);
    if (!doc) throw new McpWriteError(await invoiceNotFoundMessage(db, userId, ref));
    if ((doc.status || "draft") !== "draft") {
        throw new McpWriteError(
            `Rechnung ${String(doc.invoiceNumber)} ist bereits ${String(doc.status)} und damit festgeschrieben (GoBD). Nur Entwürfe können geändert werden; Korrekturen bitte als Gutschrift in Rechly anlegen.`,
        );
    }
    const changes =
        (input.add_items?.length ?? 0) + (input.update_items?.length ?? 0) + (input.remove_lines?.length ?? 0);
    if (
        changes === 0 &&
        !input.issue_date &&
        !input.due_date &&
        input.notes === undefined &&
        input.payment_terms === undefined
    ) {
        throw new McpWriteError("Nothing to change: pass add_items, update_items, remove_lines or a date/text field.");
    }
    for (const field of ["issue_date", "due_date"] as const) {
        if (input[field] && !DATE.test(input[field]!)) throw new McpWriteError(`${field} must be YYYY-MM-DD.`);
    }

    const stored = await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, [
        Query.equal("invoiceId", doc.$id),
        Query.limit(500),
    ]);
    // Same order as get_invoice and the PDF, so line numbers match.
    const current = stored.documents.map((item) => ({
        description: String(item.description ?? ""),
        quantity: Number(item.quantity),
        unit_of_measure: item.unitOfMeasure ? String(item.unitOfMeasure) : undefined,
        price: Number(item.price),
        tax_rate_percent: Number(item.taxRatePercent ?? 19),
        discount_percent: Number(item.discountPercent ?? 0),
        ...(item.productId ? { product_id: String(item.productId) } : {}),
        ...(item.gtin ? { gtin: String(item.gtin) } : {}),
        ...(item.serviceDateStart ? { service_date_start: String(item.serviceDateStart) } : {}),
        ...(item.serviceDateEnd ? { service_date_end: String(item.serviceDateEnd) } : {}),
    }));
    const lineOk = (line: number) => Number.isInteger(line) && line >= 1 && line <= current.length;

    for (const change of input.update_items ?? []) {
        if (!lineOk(change.line))
            throw new McpWriteError(
                `update_items: line ${change.line} does not exist (the draft has ${current.length} lines).`,
            );
        const { line, ...fields } = change;
        current[line - 1] = {
            ...current[line - 1],
            ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
        };
    }
    const remove = new Set(input.remove_lines ?? []);
    for (const line of remove) {
        if (!lineOk(line))
            throw new McpWriteError(
                `remove_lines: line ${line} does not exist (the draft has ${current.length} lines).`,
            );
    }
    const items = [...current.filter((_, i) => !remove.has(i + 1)), ...(input.add_items ?? [])];
    if (items.length === 0)
        throw new McpWriteError("A draft needs at least one line. To remove the whole draft use delete_invoice_draft.");
    if (items.length > 100) throw new McpWriteError("A draft can have at most 100 lines.");
    items.forEach((item, index) => validateLineItem(item, `line ${index + 1}`));

    const keep = (value: unknown) => (typeof value === "string" && value ? value : undefined);
    try {
        await updateDraftInvoiceRecord(db, userId, doc as never, {
            client_id: doc.clientId,
            items,
            issue_date: input.issue_date ?? keep(doc.issueDate)?.slice(0, 10),
            due_date: input.due_date ?? keep(doc.dueDate)?.slice(0, 10),
            notes: input.notes ?? keep(doc.notes),
            payment_terms: input.payment_terms ?? keep(doc.paymentTerms),
            purchase_order_ref: keep(doc.purchaseOrderRef),
            delivery_date: keep(doc.deliveryDate)?.slice(0, 10),
            delivery_date_start: keep(doc.deliveryDateStart)?.slice(0, 10),
            delivery_date_end: keep(doc.deliveryDateEnd)?.slice(0, 10),
            price_mode: doc.priceMode === "gross" ? "gross" : "net",
            ...(doc.eInvoiceData ? { e_invoice: readEInvoiceData(doc.eInvoiceData) } : {}),
        });
    } catch (error) {
        if (error instanceof InvoiceWriteError) throw new McpWriteError(error.message);
        throw error;
    }
    const updated = await db.getDocument(DATABASE_ID, COLLECTIONS.INVOICES, doc.$id);
    return {
        id: doc.$id,
        invoice_number: updated.invoiceNumber,
        status: "draft" as const,
        lines: items.length,
        subtotal: updated.subtotal ?? 0,
        total_vat: updated.totalVat ?? 0,
        total_gross: updated.totalGross ?? 0,
    };
}
