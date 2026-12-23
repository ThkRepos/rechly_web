import { INVALID_VAT_RATE_MESSAGE, isValidVatRate } from "@/lib/vatDefaults";
import { ID, Permission, Query, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import {
    DEFAULT_NUMBER_PATTERN,
    DEFAULT_NUMBER_PREFIX,
    formatInvoiceNumber,
    readSequence,
    suggestNextSequence,
    validateNumberPattern,
} from "@/lib/invoiceNumbering";
import { parseGTIN, readEInvoiceData, snapshotIdentifiers, type EInvoiceData } from "@/lib/eRechnung/identifiers";
import { calculateInvoiceTotals, calculateLineItemTotals, normalizePriceMode, type PriceMode } from "@/lib/currencyUtils";
import { allDocuments } from "@/lib/server/pagination";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { addIsoDays, berlinIsoDate, paymentDaysFromTerms } from "@/lib/localDate";
import { companyPaymentDays } from "@/lib/documentStyle";
import { findOwnDocument, idempotentId, untouchedSinceCreation } from "@/lib/server/idempotency";
import { checkSkonto, SKONTO_PROBLEM_MESSAGES } from "@/lib/skonto";
import { invoiceItemUnit } from "@/lib/units";

/**
 * Shared validation and persistence helpers for creating invoices
 * (POST /api/invoices) and fully updating drafts (PUT /api/invoices/[id]).
 */

export class InvoiceWriteError extends Error {
    constructor(
        message: string,
        readonly status = 400,
    ) {
        super(message);
        this.name = "InvoiceWriteError";
    }
}

export const NUMBER_TAKEN_MESSAGE =
    "Rechnungsnummer bereits vergeben. Bitte eine andere Nummer wählen oder leer lassen für automatische Vergabe.";

export interface InvoiceItemInput {
    product_id?: string | null;
    description: string;
    gtin?: string;
    quantity: number;
    unit_of_measure?: string;
    price: number;
    tax_rate_percent: number;
    discount_percent?: number;
    service_date_start?: string;
    service_date_end?: string;
}

type Body = Record<string, unknown>;

const optionalDate = (value: unknown): string | undefined =>
    typeof value === "string" && value ? value : undefined;

const ownerPermissions = (userId: string) => [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
];

/**
 * Resolves only tenant-owned source records and takes the immutable
 * e-invoice identifier snapshot. Normalizes the line items (GTIN).
 */
export async function resolveInvoiceSource(databases: Databases, userId: string, body: Body) {
    if (!isAppwriteId(body.client_id)) throw new InvoiceWriteError("Not found", 404);
    const customer = await databases.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, body.client_id);
    if (customer.userId !== userId) throw new InvoiceWriteError("Not found", 404);
    const companies = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
        Query.equal("userId", userId),
        Query.limit(1),
    ]);
    const identifiers = snapshotIdentifiers(
        readEInvoiceData(customer.eInvoiceData),
        readEInvoiceData(companies.documents[0]?.eInvoiceData),
        body.e_invoice as EInvoiceData | undefined,
    );
    if (!Array.isArray(body.items)) throw new InvoiceWriteError("Invalid items");
    if ((body.items as InvoiceItemInput[]).some((item) => !isValidVatRate(item?.tax_rate_percent))) {
        throw new InvoiceWriteError(INVALID_VAT_RATE_MESSAGE);
    }
    const items = (body.items as InvoiceItemInput[]).map((item) => ({ ...item, gtin: parseGTIN(item.gtin) }));
    return { identifiers, companyDoc: companies.documents[0] ?? null, items };
}

/**
 * Invoice attributes derived from the payload (totals, service period, …).
 * `periodAttrs` holds the newer service-period attributes, which may not
 * exist in schemas that predate their migration.
 */
export function buildInvoiceContent(body: Body, items: InvoiceItemInput[], identifiers: EInvoiceData) {
    // Overall service period: explicit invoice range wins, then legacy single date.
    const deliveryDateStart = optionalDate(body.delivery_date_start);
    const deliveryDateEnd = optionalDate(body.delivery_date_end);
    const legacyDeliveryDate = optionalDate(body.delivery_date);
    const priceMode = normalizePriceMode(body.price_mode);

    const totals = calculateInvoiceTotals(
        items.map((item) => ({
            quantity: item.quantity,
            price: item.price,
            tax_rate_percent: item.tax_rate_percent,
            discount_percent: item.discount_percent || 0,
        })),
        priceMode,
    );

    const fields: Record<string, unknown> = {
        ...(Object.keys(identifiers).length ? { eInvoiceData: JSON.stringify(identifiers) } : {}),
        clientId: body.client_id,
        dueDate: body.due_date || null,
        subtotal: totals.netAfterDiscount,
        totalVat: totals.totalVAT,
        totalGross: totals.totalGross,
        notes: body.notes || null,
        purchaseOrderRef:
            typeof body.purchase_order_ref === "string" &&
            body.purchase_order_ref.trim()
                ? body.purchase_order_ref.trim()
                : null,
        deliveryDate: deliveryDateEnd ?? deliveryDateStart ?? legacyDeliveryDate ?? null,
        paymentTerms: body.payment_terms || null,
        // Gross mode needs the priceMode attribute (scripts/migrate-price-mode.mjs);
        // net is the default and is never written on create, so older schemas keep working.
        ...(priceMode === "gross" ? { priceMode } : {}),
    };
    return { fields, deliveryDateStart, deliveryDateEnd, priceMode };
}

/**
 * Skonto attributes of an invoice. A request that names neither field (an older
 * client, e.g. the mobile app) leaves the stored Skonto of a draft as it is; empty
 * values remove it. Without a Skonto nothing is written on create, so
 * installations without the attributes keep working.
 */
export function buildSkontoFields(
    body: Body,
    existing: Record<string, unknown> | null,
    issueDate: string,
): Record<string, unknown> {
    const given = "skonto_percent" in body || "skonto_days" in body;
    const { terms, problem } = checkSkonto({
        percent: given ? body.skonto_percent : existing?.skontoPercent,
        days: given ? body.skonto_days : existing?.skontoDays,
        issueDate,
        dueDate: optionalDate(body.due_date),
    });
    if (problem) throw new InvoiceWriteError(SKONTO_PROBLEM_MESSAGES[problem]);
    if (terms) return given ? { skontoPercent: terms.percent, skontoDays: terms.days } : {};
    return existing && existing.skontoPercent != null ? { skontoPercent: null, skontoDays: null } : {};
}

export const SKONTO_SCHEMA_MESSAGE =
    "Skonto ist auf dieser Installation noch nicht eingerichtet (Attribut skontoPercent fehlt). Bitte scripts/migrate-skonto.mjs ausführen oder die Rechnung ohne Skonto speichern.";

/** An agreed Skonto is never dropped silently when the schema lacks its attributes. */
function skontoSchemaError(error: unknown, skontoFields: Record<string, unknown>): unknown {
    const msg = (error as { message?: string })?.message || "";
    // Not a 409: the form reads that as "invoice number already taken".
    return Object.keys(skontoFields).length && msg.includes("Unknown attribute") && msg.includes("skonto")
        ? new InvoiceWriteError(SKONTO_SCHEMA_MESSAGE, 422)
        : error;
}

export const PRICE_MODE_SCHEMA_MESSAGE =
    "Bruttopreise sind auf dieser Installation noch nicht eingerichtet (Attribut priceMode fehlt). Bitte scripts/migrate-price-mode.mjs ausführen oder Nettopreise verwenden.";

/**
 * Maps a schema error caused by a missing priceMode attribute to a clear
 * message. Gross documents are never stored without their mode, because
 * their totals would then be reinterpreted as net on the next edit.
 */
export function priceModeSchemaError(error: unknown, priceMode: PriceMode): unknown {
    const msg = (error as { message?: string })?.message || "";
    if (priceMode === "gross" && msg.includes("Unknown attribute") && msg.includes("priceMode")) {
        return new InvoiceWriteError(PRICE_MODE_SCHEMA_MESSAGE, 409);
    }
    return error;
}

/** Item documents ready to store (service dates omitted when empty). */
export function buildItemDocuments(
    invoiceId: string,
    items: InvoiceItemInput[],
    priceMode: PriceMode = "net",
): Record<string, unknown>[] {
    return items.map((item) => {
        const calc = calculateLineItemTotals(item.quantity, item.price, item.tax_rate_percent, item.discount_percent || 0, priceMode);
        return {
            invoiceId,
            productId: item.product_id || null,
            description: item.description,
            ...(item.gtin ? { gtin: item.gtin } : {}),
            quantity: item.quantity,
            unitOfMeasure: invoiceItemUnit(item.unit_of_measure),
            price: item.price,
            taxRatePercent: item.tax_rate_percent,
            discountPercent: item.discount_percent || 0,
            ...(optionalDate(item.service_date_start) ? { serviceDateStart: item.service_date_start } : {}),
            ...(optionalDate(item.service_date_end) ? { serviceDateEnd: item.service_date_end } : {}),
            subtotal: calc.subtotal,
            taxAmount: calc.taxAmount,
            total: calc.total,
        };
    });
}

/**
 * Creates item documents; unknown attributes fall back for schemas that
 * predate the service-date migration. Ids of created documents are pushed
 * to `created` as they succeed, so callers can roll back after a failure.
 */
export async function createItemDocuments(
    databases: Databases,
    userId: string,
    documents: Record<string, unknown>[],
    created: string[] = [],
    /** Fixed id per line (Idempotency-Key): a line that already exists is skipped, so a repeat only adds what is missing. */
    idOf?: (index: number) => string,
): Promise<string[]> {
    for (const [index, itemData] of documents.entries()) {
        const id = idOf ? idOf(index) : ID.unique();
        try {
            await databases.createDocument(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, id, itemData, ownerPermissions(userId));
            created.push(id);
        } catch (itemError) {
            if (idOf && (itemError as { code?: number })?.code === 409) continue;
            const errMsg = (itemError as { message?: string })?.message || "";
            if (!errMsg.includes("Unknown attribute")) throw itemError;
            const { serviceDateStart: _dropStart, serviceDateEnd: _dropEnd, ...legacyItem } = itemData;
            void _dropStart;
            void _dropEnd;
            await databases.createDocument(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, id, legacyItem, ownerPermissions(userId));
            created.push(id);
        }
    }
    return created;
}

/** Effective pattern, prefix and counter of a company doc, with safe defaults. */
function resolveNumbering(company: unknown): { pattern: string; prefix: string; next: number } {
    const c = (company ?? {}) as Record<string, unknown>;
    const rawPattern = typeof c.invoiceNumberPattern === "string" ? c.invoiceNumberPattern : undefined;
    const pattern = rawPattern && validateNumberPattern(rawPattern) === null ? rawPattern : DEFAULT_NUMBER_PATTERN;
    const prefix =
        typeof c.invoiceNumberPrefix === "string" && c.invoiceNumberPrefix.trim()
            ? c.invoiceNumberPrefix.trim().slice(0, 32)
            : DEFAULT_NUMBER_PREFIX;
    const next =
        typeof c.nextInvoiceNumber === "number" && Number.isInteger(c.nextInvoiceNumber) && c.nextInvoiceNumber > 0
            ? c.nextInvoiceNumber
            : 1;
    return { pattern, prefix, next };
}

/** Invoice numbers of the user, optionally only those with a given start, and whether each is a correction. */
async function usedNumbers(
    databases: Databases,
    userId: string,
    start = "",
): Promise<Array<{ number: string; correction: boolean }>> {
    const documents = await allDocuments(
        (queries) => databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, queries),
        [Query.equal("userId", userId), ...(start ? [Query.startsWith("invoiceNumber", start)] : [])],
    );
    return documents.map((doc) => {
        const { invoiceNumber, correctionType } = doc as unknown as { invoiceNumber?: unknown; correctionType?: unknown };
        return { number: String(invoiceNumber ?? ""), correction: Boolean(correctionType) };
    });
}

/**
 * Next free invoice number, without reserving it. The single rule for new
 * invoices, invoices from quotes or recurring templates, and the preview:
 * the stored counter decides and taken numbers are skipped. A counter still
 * at 1 (never used, or restarted for a new year) first moves behind the
 * invoices that already exist in the owner's format for that period, e.g.
 * imported ones. Other series never count.
 */
export async function allocateInvoiceNumber(
    databases: Databases,
    userId: string,
    company: unknown,
    issueDate: string,
): Promise<{ number: string; seq: number }> {
    const { pattern, prefix, next } = resolveNumbering(company);
    // Only numbers with the same fixed start (e.g. "RE-2026-") can be taken or continued.
    const start = formatInvoiceNumber({ pattern: pattern.slice(0, pattern.indexOf("{NUM")), prefix, dateISO: issueDate, seq: 0 });
    const used = await usedNumbers(databases, userId, start);
    let seq = next;
    if (seq === 1) {
        for (const { number, correction } of used) {
            if (!correction) seq = Math.max(seq, (readSequence(number, { pattern, prefix, dateISO: issueDate }) ?? 0) + 1);
        }
    }
    const taken = new Set(used.map(({ number }) => number));
    for (let attempt = 0; attempt < 50; seq++) {
        const candidate = formatInvoiceNumber({ pattern, prefix, dateISO: issueDate, seq });
        if (taken.has(candidate)) continue;
        // The database has the last word: it may compare more loosely (upper/lower case).
        if (!(await numberExists(databases, userId, candidate))) return { number: candidate, seq };
        attempt += 1;
    }
    throw Object.assign(new Error("Keine freie Rechnungsnummer gefunden. Bitte Prefix oder Startnummer anpassen."), { code: 409 });
}

/**
 * Number the next invoice would get today, without reserving it. With
 * `suggest` the counter is derived from the whole history instead
 * (Einstellungen → "Aus Verlauf vorschlagen"), never below the stored one.
 */
export async function previewInvoiceNumber(
    databases: Databases,
    userId: string,
    options: { suggest?: boolean } = {},
): Promise<{ number: string; pattern: string; prefix: string; next: number }> {
    const companyDocs = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
        Query.equal("userId", userId),
        Query.limit(1),
    ]);
    const company = companyDocs.documents[0];
    const { pattern, prefix, next } = resolveNumbering(company);
    const today = berlinIsoDate();
    if (options.suggest) {
        const history = (await usedNumbers(databases, userId)).filter(({ correction }) => !correction).map(({ number }) => number);
        const seq = Math.max(next, suggestNextSequence(history, { pattern, prefix }));
        return { number: formatInvoiceNumber({ pattern, prefix, dateISO: today, seq }), pattern, prefix, next: seq };
    }
    const { number, seq } = await allocateInvoiceNumber(databases, userId, company, today);
    return { number, pattern, prefix, next: seq };
}

/**
 * Create a new draft invoice with its line items. Shared by
 * POST /api/invoices and the MCP create_invoice tool so numbering,
 * identifier snapshots, and schema fallbacks behave identically.
 * Drafts receive their sequential number at creation (same as the web UI).
 *
 * With `idempotencyKey` the invoice id follows from the key. Sending the same
 * request again returns the invoice of the first attempt, with its number, and
 * adds lines that are missing because that attempt stopped half way.
 */
export async function createInvoiceRecord(
    databases: Databases,
    userId: string,
    body: Record<string, unknown>,
    options: { idempotencyKey?: string | null } = {},
): Promise<{ id: string; invoiceNumber: string; repeated?: boolean }> {
    const { identifiers, companyDoc, items } = await resolveInvoiceSource(databases, userId, body);
    const key = options.idempotencyKey || null;
    const keyedId = key ? idempotentId(userId, "invoice", key) : null;
    const itemIdOf = key ? (index: number) => idempotentId(userId, "invoice-item", key, index) : undefined;
    const repeat = async (existing: { $createdAt?: string; $updatedAt?: string; status?: unknown; invoiceNumber?: unknown }) => {
        // Only an untouched draft is completed: after an edit on the web the lines are no longer the ones of this request.
        if ((existing.status || "draft") === "draft" && untouchedSinceCreation(existing)) {
            await createItemDocuments(
                databases, userId,
                buildItemDocuments(keyedId!, items, normalizePriceMode(body.price_mode)),
                [], itemIdOf,
            );
        }
        return { id: keyedId!, invoiceNumber: String(existing.invoiceNumber ?? ""), repeated: true };
    };
    if (keyedId) {
        const existing = await findOwnDocument(databases, COLLECTIONS.INVOICES, keyedId, userId);
        if (existing) return repeat(existing);
    }
    const issueDate: string =
        typeof body.issue_date === "string" && body.issue_date ? body.issue_date : berlinIsoDate();
    const skontoFields = buildSkontoFields(body, null, issueDate);

    let invoiceNumber: string = typeof body.invoice_number === "string" ? body.invoice_number.trim() : "";
    let allocatedSeq = 0;
    if (!invoiceNumber) {
        const allocated = await allocateInvoiceNumber(databases, userId, companyDoc, issueDate);
        invoiceNumber = allocated.number;
        allocatedSeq = allocated.seq;
    } else if (await numberExists(databases, userId, invoiceNumber)) {
        throw new InvoiceWriteError(NUMBER_TAKEN_MESSAGE, 409);
    }

    const { fields, deliveryDateStart, deliveryDateEnd, priceMode } = buildInvoiceContent(body, items, identifiers);
    const invoiceId = keyedId ?? ID.unique();
    const invoiceData: Record<string, unknown> = {
        userId,
        ...fields,
        ...skontoFields,
        invoiceNumber,
        issueDate,
        status: "draft",
    };
    const invoicePeriodAttrs: Record<string, unknown> = {
        ...(deliveryDateStart ? { deliveryDateStart } : {}),
        ...(deliveryDateEnd ? { deliveryDateEnd } : {}),
    };
    const optionalAttrs: Record<string, unknown> = { correctionType: null, correctsInvoiceId: null };
    const permissions = ownerPermissions(userId);

    try {
        await databases.createDocument(
            DATABASE_ID, COLLECTIONS.INVOICES, invoiceId,
            { ...invoiceData, ...invoicePeriodAttrs, ...optionalAttrs },
            permissions,
        );
    } catch (createError) {
        const errMsg = (createError as { message?: string })?.message || "";
        const errCode = (createError as { code?: number })?.code;
        if (errMsg.includes("Unknown attribute")) {
            try {
                await databases.createDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId, { ...invoiceData, ...optionalAttrs }, permissions);
            } catch (retryError) {
                const retryMsg = (retryError as { message?: string })?.message || "";
                if (!retryMsg.includes("Unknown attribute")) throw retryError;
                try {
                    await databases.createDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId, invoiceData, permissions);
                } catch (lastError) {
                    throw skontoSchemaError(priceModeSchemaError(lastError, priceMode), skontoFields);
                }
            }
        } else if (errCode === 409) {
            // Two requests with the same key at the same moment: the other one created the invoice.
            const existing = keyedId ? await findOwnDocument(databases, COLLECTIONS.INVOICES, keyedId, userId) : null;
            if (existing) return repeat(existing);
            return { id: invoiceId, invoiceNumber };
        } else {
            throw createError;
        }
    }

    await createItemDocuments(databases, userId, buildItemDocuments(invoiceId, items, priceMode), [], itemIdOf);

    if (allocatedSeq > 0) {
        try {
            const companyDocs = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
                Query.equal("userId", userId),
                Query.limit(1),
            ]);
            const current = companyDocs.documents[0];
            if (current && (typeof current.nextInvoiceNumber !== "number" || current.nextInvoiceNumber <= allocatedSeq)) {
                await databases.updateDocument(DATABASE_ID, COLLECTIONS.COMPANY_INFO, current.$id, {
                    nextInvoiceNumber: allocatedSeq + 1,
                });
            }
        } catch {
            // Best effort: the uniqueness check keeps numbering correct anyway.
        }
    }

    try {
        const sameNumber = await databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
            Query.equal("userId", userId),
            Query.equal("invoiceNumber", invoiceNumber),
            Query.limit(10),
        ]);
        const conflicts = sameNumber.documents.filter((d) => d.$id !== invoiceId);
        if (conflicts.length > 0) {
            const { number: repaired } = await allocateInvoiceNumber(databases, userId, companyDoc, issueDate);
            await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId, { invoiceNumber: repaired });
            invoiceNumber = repaired;
        }
    } catch {
        // Best effort; the number was unique at creation time.
    }

    return { id: invoiceId, invoiceNumber };
}

/** True when another invoice of the user already carries this number. */
export async function numberExists(
    databases: Databases,
    userId: string,
    invoiceNumber: string,
    excludeId?: string,
): Promise<boolean> {
    const existing = await databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
        Query.equal("userId", userId),
        Query.equal("invoiceNumber", invoiceNumber),
        Query.limit(10),
    ]);
    return existing.documents.some((d) => d.$id !== excludeId);
}

/**
 * Replaces the line items of a draft. New items are created first and the
 * invoice is updated (`applyInvoiceUpdate`); only then are the old items
 * deleted. If creating or updating fails, the newly created items are
 * removed again, so the draft keeps its previous positions.
 */
export async function replaceDraftItems(
    databases: Databases,
    userId: string,
    invoiceId: string,
    documents: Record<string, unknown>[],
    applyInvoiceUpdate: () => Promise<unknown>,
): Promise<void> {
    const oldItems = await allDocuments((queries) => databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, queries), [
        Query.equal("invoiceId", invoiceId),
    ]);
    const created: string[] = [];
    try {
        await createItemDocuments(databases, userId, documents, created);
        await applyInvoiceUpdate();
    } catch (error) {
        for (const id of created) {
            await databases.deleteDocument(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, id).catch(() => undefined);
        }
        throw error;
    }
    for (const item of oldItems) {
        await databases.deleteDocument(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, item.$id);
    }
}


/**
 * Replace a draft's content (items, dates, texts). Shared by the dashboard
 * edit route and the MCP update_invoice_draft tool so validation, totals
 * and GoBD rules are the same. Only drafts can change; issued invoices
 * are corrected with a credit note instead.
 */
export async function updateDraftInvoiceRecord(
    databases: Databases,
    userId: string,
    existing: Record<string, unknown> & { $id: string },
    body: Record<string, unknown>,
): Promise<{ id: string; invoiceNumber: string }> {
    const id = existing.$id;
    if (existing.userId !== userId) throw new InvoiceWriteError("Invoice not found", 404);
    if (existing.status !== "draft") {
        throw new InvoiceWriteError(
            "Nur Rechnungsentwürfe können bearbeitet werden. Für versendete Rechnungen bitte eine Korrektur oder Gutschrift erstellen.",
            409,
        );
    }
    const { isTimeInvoice } = await import("@/lib/workspace/work");
    if (await isTimeInvoice(databases, userId, id)) {
        throw new InvoiceWriteError(
            "Aus der Zeiterfassung erzeugte Entwürfe können nicht bearbeitet werden. Bitte den Entwurf löschen und die Zeiten neu abrechnen.",
            409,
        );
    }

    const { identifiers, items } = await resolveInvoiceSource(databases, userId, body);
    // A client that does not know e_invoice (older apps) must not lose the chosen reason for 0 %.
    if (body.e_invoice === undefined && body.client_id === existing.clientId) {
        const kept = readEInvoiceData(existing.eInvoiceData).zero_vat;
        if (kept) identifiers.zero_vat = kept;
    }
    const requestedNumber = typeof body.invoice_number === "string" ? body.invoice_number.trim() : "";
    const invoiceNumber = requestedNumber || String(existing.invoiceNumber ?? "");
    if (invoiceNumber !== existing.invoiceNumber && (await numberExists(databases, userId, invoiceNumber, id))) {
        throw new InvoiceWriteError(NUMBER_TAKEN_MESSAGE, 409);
    }
    const { fields, deliveryDateStart, deliveryDateEnd, priceMode } = buildInvoiceContent(body, items, identifiers);
    const issueDate = typeof body.issue_date === "string" && body.issue_date ? body.issue_date : existing.issueDate;
    const skontoFields = buildSkontoFields(body, existing, String(issueDate ?? ""));
    const update: Record<string, unknown> = {
        ...fields,
        ...skontoFields,
        invoiceNumber,
        issueDate,
        // A removed identifier snapshot must not survive the update.
        ...(!fields.eInvoiceData && existing.eInvoiceData ? { eInvoiceData: null } : {}),
    };
    // Newer service-period attrs: only touched when the schema has them.
    const periodAttrs: Record<string, unknown> = {
        ...("deliveryDateStart" in existing || deliveryDateStart ? { deliveryDateStart: deliveryDateStart ?? null } : {}),
        ...("deliveryDateEnd" in existing || deliveryDateEnd ? { deliveryDateEnd: deliveryDateEnd ?? null } : {}),
        // Switching a gross draft back to net clears the stored mode.
        ...(priceMode === "net" && "priceMode" in existing ? { priceMode: null } : {}),
    };

    await replaceDraftItems(databases, userId, id, buildItemDocuments(id, items, priceMode), async () => {
        try {
            await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, id, { ...update, ...periodAttrs });
        } catch (updateError) {
            const errMsg = (updateError as { message?: string })?.message || "";
            if (!errMsg.includes("Unknown attribute") || !Object.keys(periodAttrs).length) {
                throw skontoSchemaError(priceModeSchemaError(updateError, priceMode), skontoFields);
            }
            try {
                await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, id, update);
            } catch (retryError) {
                throw skontoSchemaError(priceModeSchemaError(retryError, priceMode), skontoFields);
            }
        }
    });
    return { id, invoiceNumber };
}

/**
 * Take the next number from the user's own invoice sequence (Einstellungen → Rechnungsnummern)
 * and move the sequence on. Used where an invoice is created outside the invoice form,
 * e.g. when an offer is turned into an invoice, so numbers stay sequential and unique.
 */
export async function takeNextInvoiceNumber(
    databases: Databases,
    userId: string,
    issueDate: string,
): Promise<string> {
    const companyDocs = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
        Query.equal("userId", userId),
        Query.limit(1),
    ]);
    const company = companyDocs.documents[0];
    const { number, seq } = await allocateInvoiceNumber(databases, userId, company, issueDate);
    if (company) {
        try {
            await databases.updateDocument(DATABASE_ID, COLLECTIONS.COMPANY_INFO, company.$id, {
                nextInvoiceNumber: seq + 1,
            });
        } catch {
            // Best effort: allocateInvoiceNumber skips numbers that are already taken.
        }
    }
    return number;
}

/**
 * Next number of a credit note or correction series: GS-2026-0001, GS-2026-0002, …
 * (one series per prefix and year, unique per user).
 */
export async function nextPrefixedNumber(
    databases: Databases,
    userId: string,
    prefix: "GS" | "KR",
    issueDate: string,
): Promise<string> {
    const base = `${prefix}-${issueDate.slice(0, 4)}-`;
    const existing = await allDocuments(
        (queries) => databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, queries),
        [Query.equal("userId", userId), Query.startsWith("invoiceNumber", base)],
    );
    let highest = 0;
    for (const doc of existing) {
        const rest = String((doc as unknown as { invoiceNumber?: unknown }).invoiceNumber ?? "").slice(base.length);
        if (/^\d+$/.test(rest)) highest = Math.max(highest, Number(rest));
    }
    for (let next = highest + 1; next < highest + 50; next++) {
        const candidate = `${base}${String(next).padStart(4, "0")}`;
        if (!(await numberExists(databases, userId, candidate))) return candidate;
    }
    throw Object.assign(new Error("Keine freie Nummer gefunden."), { code: 409 });
}

/**
 * Payment terms and due date for an invoice the server creates by itself
 * (from an offer or a recurring template). The document's own terms win;
 * otherwise the company default text is used. The days come from those terms,
 * then from the company's payment term setting, then 14 days.
 */
export async function defaultPaymentTerms(
    databases: Pick<Databases, "listDocuments">,
    userId: string,
    issueDate: string,
    ownTerms: unknown,
): Promise<{ paymentTerms: string | null; dueDate: string }> {
    const companyDocs = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
        Query.equal("userId", userId),
        Query.limit(1),
    ]);
    const company = companyDocs.documents[0] as Record<string, unknown> | undefined;
    const own = typeof ownTerms === "string" ? ownTerms.trim() : "";
    const companyTerms = typeof company?.paymentTermsDefault === "string" ? company.paymentTermsDefault.trim() : "";
    const days =
        (own ? paymentDaysFromTerms(own) : null) ??
        companyPaymentDays({ payment_days: company?.paymentDays as number | undefined, payment_terms_default: companyTerms });
    return { paymentTerms: own || companyTerms || null, dueDate: addIsoDays(issueDate, days) };
}
