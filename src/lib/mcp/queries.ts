import { Query, type Databases, type Models } from "node-appwrite";
import { roundCurrency } from "@/lib/currencyUtils";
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

export async function listInvoices(
    db: McpQueryDatabase,
    userId: string,
    opts: { status?: string; limit?: number; clientId?: string; overdue?: boolean; today?: string } & PeriodOptions = {},
) {
    const queries = [
        Query.equal("userId", userId),
        ...periodQueries("issueDate", opts),
        Query.orderDesc("$createdAt"),
        Query.limit(clampLimit(opts.limit, 20, opts.maxLimit)),
    ];
    if (opts.status) queries.push(Query.equal("status", opts.status));
    if (opts.clientId) queries.push(Query.equal("clientId", opts.clientId));
    // Overdue: sent (open) and the due date has passed.
    if (opts.overdue) {
        if (!opts.status) queries.push(Query.equal("status", "sent"));
        queries.push(Query.lessThan("dueDate", opts.today ?? new Date().toISOString().slice(0, 10)));
    }
    const [res, names] = await Promise.all([
        db.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, queries),
        clientNames(db, userId),
    ]);
    return (res.documents as Doc[]).map((doc) => ({
        id: doc.$id,
        invoice_number: doc.invoiceNumber,
        status: doc.status || "draft",
        client: names.get(String(doc.clientId)) ?? null,
        client_id: doc.clientId,
        issue_date: doc.issueDate,
        due_date: doc.dueDate ?? null,
        total_gross: doc.totalGross ?? 0,
        total_vat: doc.totalVat ?? 0,
    }));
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
    return {
        id: doc.$id,
        invoice_number: doc.invoiceNumber,
        status: doc.status || "draft",
        client: names.get(String(doc.clientId)) ?? null,
        client_id: doc.clientId,
        issue_date: doc.issueDate,
        due_date: doc.dueDate ?? null,
        subtotal: doc.subtotal ?? 0,
        total_vat: doc.totalVat ?? 0,
        total_gross: doc.totalGross ?? 0,
        notes: doc.notes ?? null,
        // Line numbers are what update_invoice_draft refers to. Same order
        // as the PDF: the database's list order (creation order).
        items: (itemsRes.documents as Doc[]).map((item, index) => ({
            line: index + 1,
            description: item.description,
            quantity: item.quantity,
            unit: item.unitOfMeasure,
            price: item.price,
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
            email: doc.email ?? null,
            vat_id: doc.vatId ?? null,
        }));
}

export async function listProducts(db: McpQueryDatabase, userId: string, opts: { limit?: number } = {}) {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.PRODUCTS, [
        Query.equal("userId", userId),
        Query.orderAsc("name"),
        Query.limit(clampLimit(opts.limit, 50)),
    ]);
    return (res.documents as Doc[]).map((doc) => ({
        id: doc.$id,
        name: doc.name,
        description: doc.description ?? null,
        unit: doc.unitOfMeasure ?? null,
        price: doc.price ?? 0,
        tax_rate_percent: doc.taxRatePercent ?? 0,
    }));
}

export async function listOffers(db: McpQueryDatabase, userId: string, opts: { limit?: number } & PeriodOptions = {}) {
    const [res, names] = await Promise.all([
        db.listDocuments(DATABASE_ID, COLLECTIONS.OFFERS, [
            Query.equal("userId", userId),
            ...periodQueries("issueDate", opts),
            Query.orderDesc("$createdAt"),
            Query.limit(clampLimit(opts.limit, 20, opts.maxLimit)),
        ]),
        clientNames(db, userId),
    ]);
    return (res.documents as Doc[]).map((doc) => ({
        id: doc.$id,
        offer_number: doc.offerNumber,
        status: doc.status ?? null,
        client: names.get(String(doc.clientId)) ?? null,
        issue_date: doc.issueDate ?? null,
        valid_until: doc.validUntil ?? null,
        total_gross: doc.totalGross ?? 0,
    }));
}

export async function listExpenses(db: McpQueryDatabase, userId: string, opts: { limit?: number } & PeriodOptions = {}) {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.EXPENSES, [
        Query.equal("userId", userId),
        ...periodQueries("date", opts),
        Query.orderDesc("$createdAt"),
        Query.limit(clampLimit(opts.limit, 20, opts.maxLimit)),
    ]);
    return (res.documents as Doc[]).map((doc) => ({
        id: doc.$id,
        date: doc.date ?? null,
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
export async function getStats(db: McpQueryDatabase, userId: string, opts: PeriodOptions = {}) {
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
        unpaid_amount: 0,
        issued_net: 0,
        issued_vat: 0,
        issued_gross: 0,
        period: opts.from || opts.to ? { from: opts.from ?? null, to: opts.to ?? null } : null,
    };
    for (const doc of res.documents as Doc[]) {
        stats.total += 1;
        const gross = Number(doc.totalGross ?? 0);
        if (doc.status === "draft") { stats.draft += 1; stats.unpaid_amount += gross; }
        else if (doc.status === "sent") { stats.sent += 1; stats.unpaid_amount += gross; }
        else if (doc.status === "paid") { stats.paid += 1; stats.paid_amount += gross; }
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
    return stats;
}
