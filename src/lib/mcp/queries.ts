import { readEInvoiceData } from "@/lib/eRechnung/identifiers";
import { Query, type Databases, type Models } from "node-appwrite";
import { grossUnitPrice, roundCurrency } from "@/lib/currencyUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { invoiceSkonto, receivedAmount, skontoFromDoc } from "@/lib/skonto";
import { isAppwriteId } from "@/lib/server/appwriteId";

// Local copies (must match src/lib/appwrite-server.ts) so this module stays
// importable without Appwrite env configured — e.g. in unit tests.
const DATABASE_ID = "rechly-db";
const COLLECTIONS = {
    CLIENTS: "clients",
    PRODUCTS: "products",
    INVOICES: "invoices",
    INVOICE_ITEMS: "invoice_items",
    OFFERS: "offers",
    OFFER_ITEMS: "offer_items",
    EXPENSES: "expenses",
} as const;

/**
 * Read-only data layer for MCP tools. Every function takes the token's
 * userId and scopes each query to it — the same ownership rule the HTTP
 * API routes enforce. Fetch-by-id additionally verifies ownership and
 * returns null (not an error) for other users' documents, so tool callers
 * cannot probe which IDs exist.
 */

export type McpQueryDatabase = Pick<Databases, "listDocuments" | "getDocument">;
type Doc = Models.Document & Record<string, unknown>;

const clampLimit = (limit: number | undefined, fallback = 20, max = 100) =>
    Math.min(Math.max(Math.floor(limit ?? fallback) || fallback, 1), max);

/**
 * Optional period and a higher row cap, for the read-only adviser view.
 * The MCP tools do not set these, so their limit stays at 100 rows.
 */
export interface PeriodOptions {
    /** Inclusive, YYYY-MM-DD. */
    from?: string;
    /** Inclusive, YYYY-MM-DD. */
    to?: string;
    maxLimit?: number;
}

const periodQueries = (attribute: string, opts: PeriodOptions) => [
    ...(opts.from ? [Query.greaterThanEqual(attribute, opts.from)] : []),
    ...(opts.to ? [Query.lessThanEqual(attribute, opts.to)] : []),
];

async function clientNames(db: McpQueryDatabase, userId: string): Promise<Map<string, string>> {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, [
        Query.equal("userId", userId),
        Query.limit(1000),
    ]);
    return new Map(res.documents.map((c) => [c.$id, String((c as Doc).name ?? "")]));
}

/** Plain calendar date (YYYY-MM-DD) from a stored date or timestamp; null when unset. */
export function isoDay(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const match = /^\d{4}-\d{2}-\d{2}/.exec(value.trim());
    return match ? match[0] : null;
}

const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
const trailingNumber = (value: string) => {
    const match = /(\d+)\D*$/.exec(value);
    return match ? Number(match[1]) : null;
};

/**
 * Free-text match for list_invoices: part of the invoice number ("0042",
 * "re-2026-42", "42") or part of the client name, case-insensitive.
 */
export function matchesInvoiceQuery(invoiceNumber: string, clientName: string, query: string): boolean {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    if (clientName.toLowerCase().includes(q)) return true;
    const number = compact(invoiceNumber);
    const cq = compact(q);
    if (cq && number.includes(cq)) return true;
    if (/^\d+$/.test(cq)) return trailingNumber(invoiceNumber) === Number(cq);
    // "re-2026-42" vs "RE-2026-0042": same letters/year prefix and same sequence number.
    const n = trailingNumber(q);
    if (n === null) return false;
    const prefix = (s: string) => compact(s.replace(/\d+\D*$/, ""));
    return trailingNumber(invoiceNumber) === n && prefix(invoiceNumber) === prefix(q);
}

type InvoiceListOptions = {
    status?: string;
    limit?: number;
    offset?: number;
    clientId?: string;
    overdue?: boolean;
    today?: string;
    /** Part of the invoice number or the client name. */
    query?: string;
} & PeriodOptions;

/** Invoices newest first, one page at a time, with the total number of matches. */
export async function listInvoicesPage(db: McpQueryDatabase, userId: string, opts: InvoiceListOptions = {}) {
    const limit = clampLimit(opts.limit, 20, opts.maxLimit);
    const offset = Math.max(0, Math.floor(opts.offset ?? 0) || 0);
    const search = opts.query?.trim() ?? "";
    const filters = [Query.equal("userId", userId), ...periodQueries("issueDate", opts)];
    if (opts.status) filters.push(Query.equal("status", opts.status));
    if (opts.clientId) filters.push(Query.equal("clientId", opts.clientId));
    // Overdue: sent (open) and the due date has passed.
    if (opts.overdue) {
        if (!opts.status) filters.push(Query.equal("status", "sent"));
        filters.push(Query.lessThan("dueDate", opts.today ?? berlinIsoDate()));
    }
    const names = await clientNames(db, userId);
    let docs: Doc[];
    let total: number;
    if (search) {
        // Number and client name are matched here, not in the database, so
        // "0042" finds "RE-2026-0042" and "bäckerei" finds the client.
        const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
            ...filters, Query.orderDesc("$createdAt"), Query.limit(5000),
        ]);
        const matches = (res.documents as Doc[]).filter((doc) =>
            matchesInvoiceQuery(String(doc.invoiceNumber ?? ""), names.get(String(doc.clientId)) ?? "", search));
        total = matches.length;
        docs = matches.slice(offset, offset + limit);
    } else {
        const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
            ...filters, Query.orderDesc("$createdAt"), Query.limit(limit), ...(offset ? [Query.offset(offset)] : []),
        ]);
        total = res.total;
        docs = res.documents as Doc[];
    }
    const invoices = docs.map((doc) => ({
        id: doc.$id,
        invoice_number: doc.invoiceNumber,
        status: doc.status || "draft",
        client: names.get(String(doc.clientId)) ?? null,
        client_id: doc.clientId,
        issue_date: isoDay(doc.issueDate),
        due_date: isoDay(doc.dueDate),
        total_gross: doc.totalGross ?? 0,
        total_vat: doc.totalVat ?? 0,
    }));
    const nextOffset = offset + invoices.length;
    return {
        invoices,
        total,
        offset,
        limit,
        has_more: nextOffset < total,
        next_offset: nextOffset < total ? nextOffset : null,
    };
}

/** One page of invoices without the paging info (adviser view). */
export async function listInvoices(db: McpQueryDatabase, userId: string, opts: InvoiceListOptions = {}) {
    return (await listInvoicesPage(db, userId, opts)).invoices;
}

/**
 * Helpful "not found" text: the closest existing invoice numbers and the
 * highest number with the same prefix, so the assistant can ask the user
 * instead of listing everything.
 */
export async function invoiceNotFoundMessage(db: McpQueryDatabase, userId: string, ref: string): Promise<string> {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
        Query.equal("userId", userId),
        Query.limit(5000),
    ]);
    const numbers = (res.documents as Doc[]).map((doc) => String(doc.invoiceNumber ?? "")).filter(Boolean);
    const shown = ref.trim().slice(0, 64);
    const base = `Rechnung nicht gefunden (invoice not found): „${shown}“.`;
    if (numbers.length === 0) return `${base} Es gibt noch keine Rechnungen in diesem Konto.`;
    const wanted = trailingNumber(shown);
    const letters = (s: string) => (/^[A-Za-z]+/.exec(s)?.[0] ?? "").toUpperCase();
    const prefix = letters(shown) || "RE";
    const samePrefix = numbers.filter((n) => letters(n) === prefix);
    const pool = samePrefix.length > 0 ? samePrefix : numbers;
    const nearest = wanted === null
        ? pool.filter((n) => compact(n).includes(compact(shown))).slice(0, 5)
        : [...pool]
            .map((n) => ({ n, d: Math.abs((trailingNumber(n) ?? Number.MAX_SAFE_INTEGER) - wanted) }))
            .sort((a, b) => a.d - b.d || b.n.localeCompare(a.n))
            .slice(0, 5)
            .map((x) => x.n);
    const highest = [...pool].sort((a, b) => b.localeCompare(a, "de", { numeric: true }))[0];
    const parts = [base];
    if (nearest.length > 0) parts.push(`Ähnliche Nummern: ${nearest.join(", ")}.`);
    parts.push(`Höchste Nummer: ${highest} (${numbers.length} Rechnungen insgesamt).`);
    parts.push("Mit list_invoices und query lässt sich nach Nummer oder Kunde suchen.");
    return parts.join(" ");
}

/** The Skonto an invoice grants and, once paid, the amount the customer deducted. */
export function skontoFields(doc: Record<string, unknown>) {
    const stored = skontoFromDoc(doc);
    const skonto = invoiceSkonto({
        issue_date: isoDay(doc.issueDate),
        total_gross: Number(doc.totalGross ?? 0),
        correction_type: typeof doc.correctionType === "string" ? doc.correctionType : null,
        ...stored,
    });
    return skonto && {
        percent: skonto.percent,
        days: skonto.days,
        until: skonto.until,
        amount: skonto.amount,
        payable: skonto.payable,
        ...(stored.skonto_taken ? { deducted: stored.skonto_taken } : {}),
    };
}

/**
 * The user's invoice by id or by invoice number. Chat assistants often pass
 * the number the user mentioned ("RE-2026-0001") instead of the internal id.
 */
export async function findInvoiceDoc(db: McpQueryDatabase, userId: string, ref: string): Promise<Doc | null> {
    const value = ref.trim();
    if (!value) return null;
    // Only a well-formed id is looked up as one; anything else can only be an invoice number.
    if (isAppwriteId(value)) {
        try {
            const doc = (await db.getDocument(DATABASE_ID, COLLECTIONS.INVOICES, value)) as Doc;
            if (doc.userId === userId) return doc;
        } catch {
            // Not an id; try the invoice number below.
        }
    }
    const byNumber = await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
        Query.equal("userId", userId),
        Query.equal("invoiceNumber", value),
        Query.limit(2),
    ]);
    // An ambiguous number (two invoices with it) is not guessed.
    return byNumber.documents.length === 1 ? (byNumber.documents[0] as Doc) : null;
}

/** The user's offer by id or by offer number (AN-…). */
export async function findOfferDoc(db: McpQueryDatabase, userId: string, ref: string): Promise<Doc | null> {
    const value = ref.trim();
    if (!value) return null;
    if (isAppwriteId(value)) {
        try {
            const doc = (await db.getDocument(DATABASE_ID, COLLECTIONS.OFFERS, value)) as Doc;
            if (doc.userId === userId) return doc;
        } catch {
            // Not an id; try the offer number below.
        }
    }
    const byNumber = await db.listDocuments(DATABASE_ID, COLLECTIONS.OFFERS, [
        Query.equal("userId", userId),
        Query.equal("offerNumber", value),
        Query.limit(2),
    ]);
    return byNumber.documents.length === 1 ? (byNumber.documents[0] as Doc) : null;
}

/**
 * The net unit price as an assistant should read it. A net price derived
 * from a gross one (9,99 € at 7 %) has endless decimals; four are enough to
 * read and to calculate with. Entered net prices are returned as they are.
 */
export function shownNetPrice(price: unknown, gross: boolean): number {
    const value = Number(price) || 0;
    return gross ? Math.round(value * 10_000) / 10_000 : value;
}

export async function getInvoice(db: McpQueryDatabase, userId: string, invoiceRef: string) {
    const doc = await findInvoiceDoc(db, userId, invoiceRef);
    if (!doc) return null;
    const invoiceId = doc.$id;
    const [itemsRes, names] = await Promise.all([
        db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, [
            Query.equal("invoiceId", invoiceId),
            Query.limit(500),
        ]),
        clientNames(db, userId),
    ]);
    const gross = doc.priceMode === "gross";
    const skonto = skontoFields(doc);
    const zeroVat = readEInvoiceData(doc.eInvoiceData).zero_vat;
    return {
        id: doc.$id,
        invoice_number: doc.invoiceNumber,
        status: doc.status || "draft",
        client: names.get(String(doc.clientId)) ?? null,
        client_id: doc.clientId,
        issue_date: isoDay(doc.issueDate),
        due_date: isoDay(doc.dueDate),
        subtotal: doc.subtotal ?? 0,
        total_vat: doc.totalVat ?? 0,
        total_gross: doc.totalGross ?? 0,
        notes: doc.notes ?? null,
        ...(skonto ? { skonto } : {}),
        ...(zeroVat ? { zero_vat_reason: zeroVat.reason, ...(zeroVat.note ? { zero_vat_note: zeroVat.note } : {}) } : {}),
        // Only on documents written with gross prices. `price` stays the net
        // unit price everywhere; `price_gross` is what the user entered.
        ...(gross ? { price_mode: "gross" as const } : {}),
        // Line numbers are what update_invoice_draft refers to. Same order
        // as the PDF: the database's list order (creation order).
        items: (itemsRes.documents as Doc[]).map((item, index) => ({
            line: index + 1,
            description: item.description,
            quantity: item.quantity,
            unit: item.unitOfMeasure,
            price: shownNetPrice(item.price, gross),
            ...(gross ? { price_gross: grossUnitPrice(Number(item.price) || 0, Number(item.taxRatePercent) || 0) } : {}),
            tax_rate_percent: item.taxRatePercent,
            discount_percent: item.discountPercent ?? 0,
            total: item.total,
        })),
    };
}

export async function listClients(
    db: McpQueryDatabase,
    userId: string,
    opts: { search?: string; limit?: number; maxLimit?: number } = {},
) {
    const queries = [Query.equal("userId", userId), Query.orderAsc("name"), Query.limit(1000)];
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, queries);
    const search = opts.search?.trim().toLowerCase();
    return (res.documents as Doc[])
        .filter((doc) => !search || String(doc.name ?? "").toLowerCase().includes(search))
        .slice(0, clampLimit(opts.limit, 50, opts.maxLimit))
        .map((doc) => ({
            id: doc.$id,
            name: doc.name,
            address_line1: doc.addressLine1 ?? null,
            address_line2: doc.addressLine2 ?? null,
            postal_code: doc.postalCode ?? null,
            city: doc.city ?? null,
            country: doc.country ?? null,
            contact_person: doc.contactPerson ?? null,
            email: doc.email ?? null,
            phone: doc.phone ?? null,
            vat_id: doc.vatId ?? null,
        }));
}

export async function listProducts(db: McpQueryDatabase, userId: string, opts: { limit?: number; search?: string } = {}) {
    const search = opts.search?.trim().toLowerCase();
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.PRODUCTS, [
        Query.equal("userId", userId),
        Query.orderAsc("name"),
        Query.limit(search ? 1000 : clampLimit(opts.limit, 50)),
    ]);
    return (res.documents as Doc[])
        .filter((doc) => !search || `${String(doc.name ?? "")} ${String(doc.description ?? "")}`.toLowerCase().includes(search))
        .slice(0, clampLimit(opts.limit, 50))
        .map((doc) => ({
            id: doc.$id,
            name: doc.name,
            description: doc.description ?? null,
            unit: doc.unitOfMeasure ?? null,
            price: doc.price ?? 0,
            tax_rate_percent: doc.taxRatePercent ?? 0,
        }));
}

export async function listOffers(
    db: McpQueryDatabase,
    userId: string,
    opts: { limit?: number; query?: string; status?: string } & PeriodOptions = {},
) {
    const query = opts.query?.trim();
    const filtered = Boolean(query || opts.status);
    const [res, names] = await Promise.all([
        db.listDocuments(DATABASE_ID, COLLECTIONS.OFFERS, [
            Query.equal("userId", userId),
            ...periodQueries("issueDate", opts),
            Query.orderDesc("$createdAt"),
            Query.limit(filtered ? 1000 : clampLimit(opts.limit, 20, opts.maxLimit)),
        ]),
        clientNames(db, userId),
    ]);
    return (res.documents as Doc[])
        .filter((doc) => !opts.status || String(doc.status ?? "draft") === opts.status)
        .filter((doc) => !query || matchesInvoiceQuery(String(doc.offerNumber ?? ""), names.get(String(doc.clientId)) ?? "", query))
        .slice(0, clampLimit(opts.limit, 20, opts.maxLimit))
        .map((doc) => ({
            id: doc.$id,
            offer_number: doc.offerNumber,
            status: doc.status ?? null,
            client: names.get(String(doc.clientId)) ?? null,
            issue_date: isoDay(doc.issueDate),
            valid_until: isoDay(doc.validUntil),
            total_gross: doc.totalGross ?? 0,
        }));
}

/** One quote with its line items, by id or offer number. */
/**
 * The invoice a quote was turned into. A draft can be deleted afterwards;
 * then the quote still carries its id, which must not be handed on as if
 * the invoice existed.
 */
export async function convertedInvoice(db: McpQueryDatabase, userId: string, offer: Doc): Promise<{ invoice: Doc | null; deleted: boolean }> {
    const id = typeof offer.convertedInvoiceId === "string" ? offer.convertedInvoiceId : "";
    if (!id) return { invoice: null, deleted: false };
    try {
        const invoice = (await db.getDocument(DATABASE_ID, COLLECTIONS.INVOICES, id)) as Doc;
        return invoice.userId === userId ? { invoice, deleted: false } : { invoice: null, deleted: true };
    } catch (error) {
        if ((error as { code?: number })?.code === 404) return { invoice: null, deleted: true };
        throw error;
    }
}

export async function getOffer(db: McpQueryDatabase, userId: string, offerRef: string) {
    const doc = await findOfferDoc(db, userId, offerRef);
    if (!doc) return null;
    const [itemsRes, names] = await Promise.all([
        db.listDocuments(DATABASE_ID, COLLECTIONS.OFFER_ITEMS, [Query.equal("offerId", doc.$id), Query.limit(500)]),
        clientNames(db, userId),
    ]);
    const gross = doc.priceMode === "gross";
    const converted = await convertedInvoice(db, userId, doc);
    return {
        id: doc.$id,
        offer_number: doc.offerNumber,
        status: doc.status || "draft",
        client: names.get(String(doc.clientId)) ?? null,
        client_id: doc.clientId,
        issue_date: isoDay(doc.issueDate),
        valid_until: isoDay(doc.validUntil),
        subtotal: doc.subtotal ?? 0,
        total_vat: doc.totalVat ?? 0,
        total_gross: doc.totalGross ?? 0,
        notes: doc.notes ?? null,
        payment_terms: doc.paymentTerms ?? null,
        converted_invoice_id: converted.invoice?.$id ?? null,
        ...(converted.invoice ? { converted_invoice_number: converted.invoice.invoiceNumber ?? null } : {}),
        // The draft made from this quote was deleted; the quote itself stays "converted".
        ...(converted.deleted ? { converted_invoice_deleted: true } : {}),
        // As on invoices: `price` is the net unit price, `price_gross` what the user entered.
        ...(gross ? { price_mode: "gross" as const } : {}),
        items: (itemsRes.documents as Doc[]).map((item, index) => ({
            line: index + 1,
            description: item.description,
            quantity: item.quantity,
            unit: item.unitOfMeasure,
            price: shownNetPrice(item.price, gross),
            ...(gross ? { price_gross: grossUnitPrice(Number(item.price) || 0, Number(item.taxRatePercent) || 0) } : {}),
            tax_rate_percent: item.taxRatePercent,
            discount_percent: item.discountPercent ?? 0,
            total: item.total,
        })),
    };
}

/** Says which quotes exist when a number is not found, like invoiceNotFoundMessage. */
export async function offerNotFoundMessage(db: McpQueryDatabase, userId: string, ref: string): Promise<string> {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.OFFERS, [
        Query.equal("userId", userId),
        Query.orderDesc("$createdAt"),
        Query.limit(5),
    ]);
    const numbers = (res.documents as Doc[]).map((doc) => String(doc.offerNumber ?? "")).filter(Boolean);
    const base = `Angebot nicht gefunden (offer not found): „${ref.trim().slice(0, 64)}“.`;
    if (numbers.length === 0) return `${base} Es gibt noch keine Angebote in diesem Konto.`;
    return `${base} Neueste Angebote: ${numbers.join(", ")}. Mit list_offers und query lässt sich nach Nummer oder Kunde suchen.`;
}

/** Names the user's clients that come closest when a client id is not found. */
export async function clientNotFoundMessage(db: McpQueryDatabase, userId: string, ref: string): Promise<string> {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, [
        Query.equal("userId", userId),
        Query.orderAsc("name"),
        Query.limit(1000),
    ]);
    const clients = res.documents as Doc[];
    const base = "Kunde nicht gefunden (client not found).";
    if (clients.length === 0) return `${base} Es ist noch kein Kunde angelegt; create_client legt einen an.`;
    const wanted = ref.trim().toLowerCase();
    const close = clients.filter((doc) => String(doc.name ?? "").toLowerCase().includes(wanted));
    const pool = close.length > 0 ? close : clients;
    const shown = pool.slice(0, 5).map((doc) => `${String(doc.name ?? "")} (client_id ${doc.$id})`);
    const more = pool.length > shown.length ? ` und ${pool.length - shown.length} weitere (and ${pool.length - shown.length} more)` : "";
    return `${base} ${close.length > 0 ? "Passende Kunden" : "Vorhandene Kunden"}: ${shown.join("; ")}${more}. Mit list_clients und search lässt sich nach dem Namen suchen.`;
}

export async function listExpenses(
    db: McpQueryDatabase,
    userId: string,
    opts: { limit?: number; search?: string } & PeriodOptions = {},
) {
    const search = opts.search?.trim().toLowerCase();
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.EXPENSES, [
        Query.equal("userId", userId),
        ...periodQueries("date", opts),
        Query.orderDesc("$createdAt"),
        Query.limit(search ? 1000 : clampLimit(opts.limit, 20, opts.maxLimit)),
    ]);
    return (res.documents as Doc[])
        .filter((doc) => !search || `${String(doc.vendorName ?? "")} ${String(doc.description ?? "")} ${String(doc.category ?? "")}`.toLowerCase().includes(search))
        .slice(0, clampLimit(opts.limit, 20, opts.maxLimit))
        .map((doc) => ({
        id: doc.$id,
        date: isoDay(doc.date),
        vendor: doc.vendorName ?? null,
        description: doc.description ?? null,
        amount_gross: doc.amountGross ?? 0,
        amount_net: doc.amountNet ?? 0,
        category: doc.category ?? null,
        status: doc.status ?? null,
        has_receipt: Boolean(doc.receiptFileId),
    }));
}

/**
 * Same aggregation as GET /api/invoices/stats, optionally for invoices
 * issued in a period. Also sums net and VAT of issued invoices (sent or
 * paid) so "revenue this quarter" and "VAT this quarter" can be answered.
 */
export async function getStats(db: McpQueryDatabase, userId: string, opts: PeriodOptions & { today?: string } = {}) {
    const today = opts.today ?? berlinIsoDate();
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
        Query.equal("userId", userId),
        ...periodQueries("issueDate", opts),
        Query.limit(5000),
    ]);
    const stats = {
        total: 0,
        draft: 0,
        sent: 0,
        paid: 0,
        cancelled: 0,
        paid_amount: 0,
        // Open means issued and not paid. Drafts are not owed yet and are counted apart.
        unpaid_amount: 0,
        overdue: 0,
        overdue_amount: 0,
        draft_amount: 0,
        issued_net: 0,
        issued_vat: 0,
        issued_gross: 0,
        period: opts.from || opts.to ? { from: opts.from ?? null, to: opts.to ?? null } : null,
    };
    for (const doc of res.documents as Doc[]) {
        stats.total += 1;
        const gross = Number(doc.totalGross ?? 0);
        if (doc.status === "draft") { stats.draft += 1; stats.draft_amount += gross; }
        else if (doc.status === "sent") {
            stats.sent += 1;
            stats.unpaid_amount += gross;
            const due = isoDay(doc.dueDate);
            if (due && due < today && !doc.correctionType) { stats.overdue += 1; stats.overdue_amount += gross; }
        }
        else if (doc.status === "paid") { stats.paid += 1; stats.paid_amount += receivedAmount({ total_gross: gross, ...skontoFromDoc(doc) }); }
        else if (doc.status === "cancelled") { stats.cancelled += 1; }
        if (doc.status === "sent" || doc.status === "paid") {
            stats.issued_net += Number(doc.subtotal ?? 0);
            stats.issued_vat += Number(doc.totalVat ?? 0);
            stats.issued_gross += gross;
        }
    }
    stats.issued_net = roundCurrency(stats.issued_net);
    stats.issued_vat = roundCurrency(stats.issued_vat);
    stats.issued_gross = roundCurrency(stats.issued_gross);
    stats.paid_amount = roundCurrency(stats.paid_amount);
    stats.unpaid_amount = roundCurrency(stats.unpaid_amount);
    stats.overdue_amount = roundCurrency(stats.overdue_amount);
    stats.draft_amount = roundCurrency(stats.draft_amount);
    return stats;
}
