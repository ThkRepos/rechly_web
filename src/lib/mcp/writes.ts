import { hasZeroVatLine, isZeroVatReasonMissing, zeroVatInput, type ZeroVat, type ZeroVatReason } from "@/lib/eRechnung/zeroVat";
import { ZERO_VAT_REASON_WARNING } from "./drafting";
import { isValidVatRate } from "@/lib/vatDefaults";
import { ID, Permission, Query, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { writeClientWithMetadata } from "@/lib/server/clientMetadata";
import { eInvoiceWrite } from "@/lib/eRechnung/identifiers";
import { createInvoiceRecord, InvoiceWriteError, updateDraftInvoiceRecord } from "@/lib/server/invoiceWrite";
import { readEInvoiceData } from "@/lib/eRechnung/identifiers";
import { clientNotFoundMessage, findInvoiceDoc, invoiceNotFoundMessage, skontoFields } from "./queries";
import { NO_SKONTO_MESSAGE, writeInvoiceStatus } from "@/lib/server/invoiceStatusWrite";
import { roundCurrency } from "@/lib/currencyUtils";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { berlinIsoDate } from "@/lib/localDate";
import { productUnit } from "@/lib/units";
import { canDeleteInvoice } from "@/lib/invoiceStatus";
import { deleteTimeInvoice } from "@/lib/workspace/work";
import { WorkspaceError } from "@/lib/workspace/repository";
import { storedUnitPrice } from "@/lib/currencyUtils";
import { createOnce, findOwnDocument, idempotentId, untouchedSinceCreation } from "@/lib/server/idempotency";
import { accountDefaults, completeItems, dateWarnings, requestKey, type DraftItemInput } from "./drafting";
import { InvalidInputError, isRealIsoDate, NeedsInputError, NOT_A_REAL_DATE } from "./guard";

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

/** One wrong argument, answered as `invalid_input` with the field named. */
const invalid = (field: string, problem: string) => new InvalidInputError([{ field, problem }]);

const required = (value: string | undefined, field: string, max: number): string => {
    const text = (value ?? "").trim();
    if (!text) throw invalid(field, "is required and must not be empty");
    if (text.length > max) throw invalid(field, `must be at most ${max} characters`);
    return text;
};

const optional = (value: string | undefined, field: string, max: number): string | null => {
    const text = (value ?? "").trim();
    if (!text) return null;
    if (text.length > max) throw invalid(field, `must be at most ${max} characters`);
    return text;
};

const amount = (value: number, field: string): number => {
    if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000) {
        throw invalid(field, "must be a number between 0 and 1000000000");
    }
    return value;
};

const taxRate = (value: number, field = "tax_rate_percent"): number => {
    if (!isValidVatRate(value)) {
        throw invalid(field, "must be between 0 and 100 with at most two decimals");
    }
    return value;
};

const emailAddress = (value: string | undefined): string | null => {
    const email = optional(value, "email", 128);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid("email", "must be a valid email address");
    return email;
};

/** How long an identical create request counts as a repeat of the first. */
const REPEAT_WINDOW_MS = 10 * 60_000;
export const REPEATED_RECORD_NOTE =
    "Ein identischer Eintrag wurde vor wenigen Minuten angelegt; es wurde kein zweiter erstellt. allow_duplicate=true legt bewusst einen zweiten an.";

export interface RepeatOptions {
    /** true creates a second, identical record on purpose. */
    allowDuplicate?: boolean;
}

/**
 * Document id for a create that is safe to repeat. The id is derived from
 * the content, so the same request sent twice (a timeout, an assistant that
 * calls again) meets the first record instead of making a clone. That holds
 * for ten minutes and while the record is unchanged; after that the same
 * content means a new record and gets the next free id.
 */
async function repeatSafeId(
    db: Databases,
    userId: string,
    scope: "client" | "product" | "expense",
    collection: string,
    content: unknown,
    options: RepeatOptions,
) {
    if (options.allowDuplicate) return { id: ID.unique(), earlier: null, keyed: false };
    for (let attempt = 0; attempt < 12; attempt++) {
        const id = idempotentId(userId, `mcp-${scope}`, requestKey([scope, content, attempt]));
        const earlier = await findOwnDocument(db, collection, id, userId);
        if (!earlier) return { id, earlier: null, keyed: true };
        const age = Date.now() - Date.parse(String(earlier.$createdAt ?? ""));
        if (age < REPEAT_WINDOW_MS && untouchedSinceCreation(earlier)) return { id, earlier, keyed: true };
    }
    return { id: ID.unique(), earlier: null, keyed: false };
}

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

export async function createClientRecord(db: Databases, userId: string, input: CreateClientInput, options: RepeatOptions = {}) {
    const content = {
        clientType: "company",
        name: required(input.name, "name", 128),
        contactPerson: optional(input.contact_person, "contact_person", 128),
        addressLine1: required(input.address_line1, "address_line1", 255),
        addressLine2: optional(input.address_line2, "address_line2", 255),
        postalCode: required(input.postal_code, "postal_code", 32),
        city: required(input.city, "city", 128),
        country: optional(input.country, "country", 128) || "Deutschland",
        email: emailAddress(input.email),
        phone: optional(input.phone, "phone", 48),
        vatId: optional(input.vat_id, "vat_id", 32),
    };
    const slot = await repeatSafeId(db, userId, "client", COLLECTIONS.CLIENTS, content, options);
    if (slot.earlier) {
        return { id: slot.earlier.$id, name: String(slot.earlier.name ?? content.name), repeated: true, note: REPEATED_RECORD_NOTE };
    }

    // A second client with the same name makes "Rechnung an Müller" ambiguous
    // for good. Same name and postal code is almost always a slip: ask first.
    const sameName = options.allowDuplicate ? [] : await clientsNamed(db, userId, content.name);
    const twin = sameName.find((doc) => String(doc.postalCode ?? "").trim() === content.postalCode);
    if (twin) {
        throw new NeedsInputError([{
            field: "allow_duplicate",
            ask: `Der Kunde „${String(twin.name ?? "")}“ (${String(twin.postalCode ?? "")} ${String(twin.city ?? "")}) ist schon angelegt. Soll wirklich ein zweiter Kunde mit demselben Namen angelegt werden?`,
            options: [{ client_id: twin.$id, name: String(twin.name ?? ""), city: twin.city ?? null }],
        }], { hint: "To use the existing client, take its client_id. Only after the user's yes call create_client again with allow_duplicate=true." });
    }

    const documentData: Record<string, unknown> = {
        userId,
        ...eInvoiceWrite(undefined),
        ...content,
        taxNumber: null,
        leitwegId: null,
        registrationDate: new Date().toISOString(),
        status: "active",
    };
    const { doc, repeated } = await createOnce(db, COLLECTIONS.CLIENTS, slot.id, userId, slot.keyed, () =>
        writeClientWithMetadata(db, documentData, (data) =>
            db.createDocument(DATABASE_ID, COLLECTIONS.CLIENTS, slot.id, data, ownerPermissions(userId)),
        ),
    );
    return {
        id: doc.$id,
        name: String(doc.name ?? content.name),
        ...(repeated ? { repeated: true, note: REPEATED_RECORD_NOTE } : {}),
        ...(sameName.length > 0 && !repeated
            ? { warnings: [`Es gibt schon einen Kunden mit dem Namen „${content.name}“ an anderer Adresse (${sameName.map((doc) => `${String(doc.city ?? "")}, client_id ${doc.$id}`).join("; ")}). Beim Schreiben von Rechnungen dann die client_id angeben.`] }
            : {}),
    };
}

/** The user's clients with exactly this name, ignoring case. */
async function clientsNamed(db: Databases, userId: string, name: string) {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, [Query.equal("userId", userId), Query.limit(1000)]);
    const wanted = name.trim().toLowerCase();
    return res.documents.filter((doc) => String(doc.name ?? "").trim().toLowerCase() === wanted);
}

export type UpdateClientInput = Partial<CreateClientInput> & { client_id: string };

/**
 * Changes fields of the user's own client. Only the given fields change;
 * an empty string clears an optional field. Required fields can't be cleared.
 */
export async function updateClientRecord(db: Databases, userId: string, input: UpdateClientInput) {
    let doc;
    try {
        if (!isAppwriteId(input.client_id)) throw new Error("invalid id");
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
    if (input.email !== undefined) changes.email = emailAddress(input.email);
    if (Object.keys(changes).length === 0) {
        throw new NeedsInputError([{
            field: "fields",
            ask: `Was soll beim Kunden „${String(doc.name ?? "")}“ geändert werden (Name, Adresse, Ansprechpartner, E-Mail, Telefon, USt-IdNr.)?`,
        }]);
    }

    // Old and new value per field, so the assistant can show the user exactly
    // what was overwritten. An empty field is null on both sides, and a value
    // that is already there is not a change.
    const blank = (value: unknown) => (value === undefined || value === null || value === "" ? null : value);
    const changed = Object.keys(changes)
        .map((field) => ({ field, from: blank(doc[field]), to: blank(changes[field]) }))
        .filter((change) => change.from !== change.to);
    if (changed.length === 0) {
        return { id: doc.$id, name: String(doc.name ?? ""), changed, note: "Nichts geändert: Der Kunde hat diese Werte bereits." };
    }
    const updated = await db.updateDocument(DATABASE_ID, COLLECTIONS.CLIENTS, doc.$id, Object.fromEntries(changed.map((change) => [change.field, changes[change.field]])));
    return { id: updated.$id, name: String(updated.name ?? ""), changed };
}

export interface CreateProductInput {
    name: string;
    price: number;
    tax_rate_percent: number;
    description?: string;
    unit_of_measure?: string;
}

export async function createProductRecord(db: Databases, userId: string, input: CreateProductInput, options: RepeatOptions = {}) {
    const content = {
        name: required(input.name, "name", 255),
        description: optional(input.description, "description", 1000),
        price: amount(input.price, "price"),
        taxRatePercent: taxRate(input.tax_rate_percent),
        unitOfMeasure: productUnit(optional(input.unit_of_measure, "unit_of_measure", 32)),
    };
    const slot = await repeatSafeId(db, userId, "product", COLLECTIONS.PRODUCTS, content, options);
    const { doc, repeated } = slot.earlier
        ? { doc: slot.earlier, repeated: true }
        : await createOnce(db, COLLECTIONS.PRODUCTS, slot.id, userId, slot.keyed, () =>
            db.createDocument(DATABASE_ID, COLLECTIONS.PRODUCTS, slot.id, { userId, ...content }, ownerPermissions(userId)),
        );
    return {
        id: doc.$id,
        name: String(doc.name ?? input.name),
        price: doc.price,
        ...(repeated ? { repeated: true, note: REPEATED_RECORD_NOTE } : {}),
    };
}

type LineItemInput = CreateInvoiceInput["items"][number];

function validateLineItem(item: Partial<LineItemInput>, field: string) {
    required(item.description, `${field}.description`, 1000);
    if (!Number.isFinite(item.quantity) || (item.quantity as number) <= 0 || (item.quantity as number) > 1_000_000) {
        throw invalid(`${field}.quantity`, "must be greater than 0");
    }
    amount(item.price as number, `${field}.price`);
    taxRate(item.tax_rate_percent as number, `${field}.tax_rate_percent`);
    if (
        item.discount_percent !== undefined &&
        (!Number.isFinite(item.discount_percent) || item.discount_percent < 0 || item.discount_percent > 100)
    ) {
        throw invalid(`${field}.discount_percent`, "must be between 0 and 100");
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
    skonto_percent?: number;
    skonto_days?: number;
    /** "gross" when the item prices include VAT; default net. */
    price_mode?: "net" | "gross";
    /** Why lines carry 0 % VAT; left out, the customer's default applies. */
    zero_vat?: ZeroVat;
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
        ...(input.skonto_percent !== undefined || input.skonto_days !== undefined
            ? { skonto_percent: input.skonto_percent, skonto_days: input.skonto_days }
            : {}),
        ...(input.price_mode === "gross" ? { price_mode: "gross" } : {}),
        ...(input.zero_vat ? { e_invoice: { zero_vat: input.zero_vat } } : {}),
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
    /** The Skonto the invoice grants, when it is about to be marked as paid. */
    skonto?: ReturnType<typeof skontoFields>;
    /** true: the customer deducted the Skonto, so less money arrived. */
    with_skonto?: boolean;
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
    withSkonto?: boolean,
): Promise<StatusPreview & { applied: boolean; previousStatus?: InvoiceStatus }> {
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
    if (requested === "paid") {
        const skonto = skontoFields(doc);
        if (withSkonto && !skonto) throw invalid("with_skonto", NO_SKONTO_MESSAGE);
        if (skonto) {
            preview.skonto = skonto;
            preview.with_skonto = withSkonto === true;
        }
    }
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
    await writeInvoiceStatus(db, doc, requested, undefined, preview.with_skonto);
    // After the change the invoice has the new status; the old one is named apart.
    return { ...preview, previousStatus: current, currentStatus: requested, applied: true };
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

export async function createExpenseRecord(db: Databases, userId: string, input: CreateExpenseInput, options: RepeatOptions = {}) {
    const gross = amount(input.amount_gross, "amount_gross");
    if (gross === 0) throw invalid("amount_gross", "must be greater than 0: an expense of 0 € is not a booking. Ask the user for the amount");
    const vatRatePercent = taxRate(input.vat_rate_percent ?? 19, "vat_rate_percent");
    const amountNet = roundCurrency(gross / (1 + vatRatePercent / 100));
    const date = input.date?.trim() || berlinIsoDate();
    if (!isRealIsoDate(date)) throw invalid("date", NOT_A_REAL_DATE);
    const content = {
        date,
        vendorName: required(input.vendor_name, "vendor_name", 200),
        description: optional(input.description, "description", 1000),
        amountNet,
        vatAmount: roundCurrency(gross - amountNet),
        amountGross: gross,
        vatRatePercent,
        category: optional(input.category, "category", 50) || "other",
    };
    const slot = await repeatSafeId(db, userId, "expense", COLLECTIONS.EXPENSES, content, options);
    const { doc, repeated } = slot.earlier
        ? { doc: slot.earlier, repeated: true }
        : await createOnce(db, COLLECTIONS.EXPENSES, slot.id, userId, slot.keyed, () =>
            db.createDocument(
                DATABASE_ID,
                COLLECTIONS.EXPENSES,
                slot.id,
                { userId, ...content, paymentMethod: "bank_transfer", status: "pending" },
                ownerPermissions(userId),
            ),
        );
    return {
        id: doc.$id,
        vendor: content.vendorName,
        amount_gross: gross,
        date,
        ...(repeated ? { repeated: true, note: REPEATED_RECORD_NOTE } : {}),
        ...(date > berlinIsoDate() ? { warnings: [`Das Datum ${date} liegt in der Zukunft (heute ist ${berlinIsoDate()}). Bitte mit dem Nutzer klären, ob das so gewollt ist.`] } : {}),
    };
}

export interface UpdateInvoiceDraftInput {
    invoice_id: string;
    /** New lines; what is left out is filled in as in create_invoice. */
    add_items?: DraftItemInput[];
    /** Change fields of existing lines; `line` is the 1-based number from get_invoice. */
    update_items?: Array<Partial<LineItemInput> & { line: number }>;
    /** 1-based line numbers from get_invoice. */
    remove_lines?: number[];
    /** "gross" when the prices given in this call include VAT; default net. */
    price_mode?: "net" | "gross";
    issue_date?: string;
    due_date?: string;
    notes?: string;
    payment_terms?: string;
    /** 0 removes the Skonto. */
    skonto_percent?: number;
    skonto_days?: number;
    zero_vat_reason?: ZeroVatReason;
    zero_vat_note?: string;
}

/**
 * Change a DRAFT invoice: add, change or remove lines and update dates and
 * texts. Issued invoices are locked (GoBD) and must be corrected with a
 * credit note. Goes through the same update path as the dashboard editor.
 * New lines get the same defaults and questions as in create_invoice.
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
        input.payment_terms === undefined &&
        input.skonto_percent === undefined &&
        input.skonto_days === undefined &&
        input.zero_vat_reason === undefined &&
        input.zero_vat_note === undefined
    ) {
        throw new NeedsInputError([{
            field: "changes",
            ask: `Was soll am Entwurf ${String(doc.invoiceNumber ?? "")} geändert werden: Position hinzufügen, ändern oder entfernen, Datum, Notiz oder Zahlungsbedingungen?`,
        }]);
    }
    for (const field of ["issue_date", "due_date"] as const) {
        if (input[field] && !isRealIsoDate(input[field]!)) throw invalid(field, NOT_A_REAL_DATE);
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
    const noSuchLine = (line: number) =>
        `line ${line} does not exist: the draft has ${current.length} ${current.length === 1 ? "line" : "lines"} (get_invoice shows them)`;

    for (const [index, change] of (input.update_items ?? []).entries()) {
        if (!lineOk(change.line)) throw invalid(`update_items[${index}].line`, noSuchLine(change.line));
        const { line, ...fields } = change;
        const given = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as Partial<LineItemInput>;
        // Rechly stores net unit prices; a price named as gross is converted with the line's rate.
        if (given.price !== undefined && input.price_mode === "gross") {
            given.price = storedUnitPrice(given.price, given.tax_rate_percent ?? current[line - 1].tax_rate_percent, "gross");
        }
        current[line - 1] = { ...current[line - 1], ...given };
    }
    const remove = new Set(input.remove_lines ?? []);
    for (const [index, line] of (input.remove_lines ?? []).entries()) {
        if (!lineOk(line)) throw invalid(`remove_lines[${index}]`, noSuchLine(line));
    }

    // New lines: quantity 1, the account's VAT rate and product data are filled
    // in; a missing description or price becomes a question, as in create_invoice.
    const assumptions: string[] = [];
    const warnings: string[] = [];
    let added: LineItemInput[] = [];
    if (input.add_items?.length) {
        const lines = await completeItems(db, userId, input.add_items, await accountDefaults(db, userId), input.price_mode, "add_items");
        if (lines.missing.length > 0) throw new NeedsInputError(lines.missing);
        added = lines.items;
        assumptions.push(...lines.assumptions);
        warnings.push(...lines.warnings);
    }

    const items = [...current.filter((_, i) => !remove.has(i + 1)), ...added];
    if (items.length === 0)
        throw new McpWriteError("A draft needs at least one line. To remove the whole draft use delete_invoice_draft.");
    if (items.length > 100) throw new McpWriteError("A draft can have at most 100 lines.");
    items.forEach((item, index) => validateLineItem(item, `line ${index + 1}`));

    const zeroVat = zeroVatInput(input);
    const keep = (value: unknown) => (typeof value === "string" && value ? value : undefined);
    const issueDate = input.issue_date ?? keep(doc.issueDate)?.slice(0, 10);
    const dueDate = input.due_date ?? keep(doc.dueDate)?.slice(0, 10);
    if (input.issue_date || input.due_date) warnings.push(...dateWarnings({ issueDate, dueDate, today: berlinIsoDate() }));
    try {
        await updateDraftInvoiceRecord(db, userId, doc as never, {
            client_id: doc.clientId,
            items,
            issue_date: issueDate,
            due_date: dueDate,
            notes: input.notes ?? keep(doc.notes),
            payment_terms: input.payment_terms ?? keep(doc.paymentTerms),
            purchase_order_ref: keep(doc.purchaseOrderRef),
            delivery_date: keep(doc.deliveryDate)?.slice(0, 10),
            delivery_date_start: keep(doc.deliveryDateStart)?.slice(0, 10),
            delivery_date_end: keep(doc.deliveryDateEnd)?.slice(0, 10),
            price_mode: doc.priceMode === "gross" ? "gross" : "net",
            // Left out, the stored Skonto stays; one given value keeps the other.
            ...(input.skonto_percent === 0
                ? { skonto_percent: null, skonto_days: null }
                : input.skonto_percent !== undefined || input.skonto_days !== undefined
                  ? { skonto_percent: input.skonto_percent ?? doc.skontoPercent, skonto_days: input.skonto_days ?? doc.skontoDays }
                  : {}),
            ...(doc.eInvoiceData || zeroVat ? { e_invoice: { ...readEInvoiceData(doc.eInvoiceData), ...(zeroVat ? { zero_vat: zeroVat } : {}) } } : {}),
        });
    } catch (error) {
        if (error instanceof InvoiceWriteError) throw new McpWriteError(error.message);
        throw error;
    }
    const updated = await db.getDocument(DATABASE_ID, COLLECTIONS.INVOICES, doc.$id);
    const updatedSkonto = skontoFields(updated);
    if (hasZeroVatLine(items)) {
        const { isSmallBusiness } = await accountDefaults(db, userId);
        if (isZeroVatReasonMissing(items, isSmallBusiness, readEInvoiceData(updated.eInvoiceData).zero_vat)) warnings.push(ZERO_VAT_REASON_WARNING);
    }
    return {
        id: doc.$id,
        invoice_number: updated.invoiceNumber,
        status: "draft" as const,
        lines: items.length,
        subtotal: updated.subtotal ?? 0,
        total_vat: updated.totalVat ?? 0,
        total_gross: updated.totalGross ?? 0,
        ...(updatedSkonto ? { skonto: updatedSkonto } : {}),
        ...(assumptions.length ? { assumptions } : {}),
        ...(warnings.length ? { warnings } : {}),
    };
}
