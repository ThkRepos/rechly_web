import dayjs from "dayjs";
import { ID, Permission, Query, Role, type Databases, type Models } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { calculateInvoiceTotals, calculateLineItemTotals } from "@/lib/currencyUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { findOwnDocument, idempotentId, untouchedSinceCreation } from "@/lib/server/idempotency";
import { invoiceIdentifierDefaults } from "@/lib/server/invoiceIdentifiers";
import { defaultPaymentTerms, takeNextInvoiceNumber } from "@/lib/server/invoiceWrite";
import { invoiceItemUnit } from "@/lib/units";

/**
 * Creating a recurring invoice and making an invoice from it.
 *
 * Both take an optional `Idempotency-Key` (see idempotency.ts): the ids of the
 * new documents follow from the key, so a client that lost the answer can send
 * the same request again and gets the result of the first attempt, completed
 * where that attempt stopped half way, instead of a second recurring invoice
 * or a second invoice with its own number. Without a key nothing changes.
 */

const ownerPermissions = (userId: string) => [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
];

const isConflict = (error: unknown): boolean => (error as { code?: number })?.code === 409;
const isNotFound = (error: unknown): boolean => (error as { code?: number })?.code === 404;

/** Creates documents with fixed ids; with a key, one that already exists is skipped. */
async function createAll(
    databases: Databases,
    collection: string,
    userId: string,
    documents: Record<string, unknown>[],
    idOf: ((index: number) => string) | null,
): Promise<void> {
    for (const [index, data] of documents.entries()) {
        try {
            await databases.createDocument(DATABASE_ID, collection, idOf ? idOf(index) : ID.unique(), data, ownerPermissions(userId));
        } catch (error) {
            if (idOf && isConflict(error)) continue;
            throw error;
        }
    }
}

/** The next date of a recurring invoice. A month later keeps the day, or the month's last day. */
export function nextRecurringDate(currentDate: string, interval: string): string {
    const d = dayjs(currentDate);
    switch (interval) {
        case "weekly":
            return d.add(1, "week").format("YYYY-MM-DD");
        case "quarterly":
            return d.add(3, "month").format("YYYY-MM-DD");
        case "annually":
            return d.add(1, "year").format("YYYY-MM-DD");
        default:
            return d.add(1, "month").format("YYYY-MM-DD");
    }
}

interface RecurringItemInput {
    product_id?: string | null;
    description: string;
    quantity: number;
    unit_of_measure?: string;
    price: number;
    tax_rate_percent: number;
    discount_percent?: number;
}

export interface RecurringBody {
    template_name: string;
    client_id: string;
    interval?: string;
    next_due_date: string;
    end_date?: string | null;
    notes?: string | null;
    payment_terms?: string | null;
    items: RecurringItemInput[];
}

/** Creates a recurring invoice with its lines. Validation stays with the caller. */
export async function createRecurringRecord(
    databases: Databases,
    userId: string,
    body: RecurringBody,
    options: { idempotencyKey?: string | null } = {},
): Promise<{ id: string; repeated?: boolean }> {
    const key = options.idempotencyKey || null;
    const templateId = key ? idempotentId(userId, "recurring", key) : ID.unique();
    const itemIdOf = key ? (index: number) => idempotentId(userId, "recurring-item", key, index) : null;
    const items = body.items.map((item) => {
        const sums = calculateLineItemTotals(item.quantity, item.price, item.tax_rate_percent, item.discount_percent || 0);
        return {
            recurringInvoiceId: templateId,
            productId: item.product_id || null,
            description: item.description,
            quantity: item.quantity,
            unitOfMeasure: invoiceItemUnit(item.unit_of_measure),
            price: item.price,
            taxRatePercent: item.tax_rate_percent,
            discountPercent: item.discount_percent || 0,
            subtotal: sums.subtotal,
            taxAmount: sums.taxAmount,
            total: sums.total,
        };
    });
    const repeat = async (existing: Models.DefaultDocument) => {
        // Only an untouched one is completed: after an edit the lines are no longer the ones of this request.
        if (untouchedSinceCreation(existing)) await createAll(databases, COLLECTIONS.RECURRING_INVOICE_ITEMS, userId, items, itemIdOf);
        return { id: templateId, repeated: true };
    };
    if (key) {
        const existing = await findOwnDocument(databases, COLLECTIONS.RECURRING_INVOICES, templateId, userId);
        if (existing) return repeat(existing);
    }

    const totals = calculateInvoiceTotals(body.items.map((item) => ({
        quantity: item.quantity,
        price: item.price,
        tax_rate_percent: item.tax_rate_percent,
        discount_percent: item.discount_percent || 0,
    })));
    try {
        await databases.createDocument(DATABASE_ID, COLLECTIONS.RECURRING_INVOICES, templateId, {
            userId,
            templateName: body.template_name,
            clientId: body.client_id,
            interval: body.interval || "monthly",
            nextDueDate: body.next_due_date,
            endDate: body.end_date || null,
            isActive: true,
            lastCreatedInvoiceId: null,
            notes: body.notes || null,
            paymentTerms: body.payment_terms || null,
            subtotal: totals.netAfterDiscount,
            totalVat: totals.totalVAT,
            totalGross: totals.totalGross,
        }, ownerPermissions(userId));
    } catch (error) {
        if (!key || !isConflict(error)) throw error;
        // Two requests with the same key at the same moment: the other one created it.
        const existing = await findOwnDocument(databases, COLLECTIONS.RECURRING_INVOICES, templateId, userId);
        if (!existing) throw error;
        return repeat(existing);
    }
    await createAll(databases, COLLECTIONS.RECURRING_INVOICE_ITEMS, userId, items, itemIdOf);
    return { id: templateId };
}

/**
 * Makes the next invoice of a recurring one as a draft dated today and moves
 * the next date on. `null` when the recurring invoice is not the user's.
 */
export async function generateFromRecurring(
    databases: Databases,
    userId: string,
    recurringId: string,
    options: { idempotencyKey?: string | null } = {},
): Promise<{ invoiceId: string; repeated?: boolean } | null> {
    let template: Models.DefaultDocument;
    try {
        template = await databases.getDocument<Models.DefaultDocument>(DATABASE_ID, COLLECTIONS.RECURRING_INVOICES, recurringId);
    } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
    }
    if (template.userId !== userId) return null;

    const key = options.idempotencyKey || null;
    // The recurring invoice is part of the scope, so one key never makes invoices of two of them.
    const invoiceId = key ? idempotentId(userId, `recurring-invoice:${recurringId}`, key) : ID.unique();
    const itemIdOf = key ? (index: number) => idempotentId(userId, `recurring-invoice-item:${recurringId}`, key, index) : null;

    const itemsRes = await databases.listDocuments(DATABASE_ID, COLLECTIONS.RECURRING_INVOICE_ITEMS, [
        Query.equal("recurringInvoiceId", recurringId),
        Query.limit(200),
    ]);
    const source = itemsRes.documents;
    const lines = source.map((item) => {
        const sums = calculateLineItemTotals(item.quantity, item.price, item.taxRatePercent ?? 19, item.discountPercent ?? 0);
        return {
            invoiceId,
            productId: item.productId || null,
            description: item.description,
            quantity: item.quantity,
            unitOfMeasure: invoiceItemUnit(item.unitOfMeasure),
            price: item.price,
            taxRatePercent: item.taxRatePercent ?? 19,
            discountPercent: item.discountPercent ?? 0,
            subtotal: sums.subtotal,
            taxAmount: sums.taxAmount,
            total: sums.total,
        };
    });
    const moveOn = () => databases.updateDocument(DATABASE_ID, COLLECTIONS.RECURRING_INVOICES, recurringId, {
        lastCreatedInvoiceId: invoiceId,
        nextDueDate: nextRecurringDate(template.nextDueDate, template.interval),
    });
    const repeat = async (existing: Models.DefaultDocument) => {
        if ((existing.status || "draft") === "draft" && untouchedSinceCreation(existing)) {
            await createAll(databases, COLLECTIONS.INVOICE_ITEMS, userId, lines, itemIdOf);
        }
        // The first attempt may have stopped before the next date moved on. Moved on already, or
        // changed since the invoice was made (another invoice, an edit): left as it is.
        const changedSince = Date.parse(template.$updatedAt) > Date.parse(existing.$createdAt);
        if (template.lastCreatedInvoiceId !== invoiceId && !changedSince) await moveOn();
        return { invoiceId, repeated: true };
    };
    if (key) {
        const existing = await findOwnDocument(databases, COLLECTIONS.INVOICES, invoiceId, userId);
        if (existing) return repeat(existing);
    }

    const identifiers = await invoiceIdentifierDefaults(databases, userId, template.clientId);
    if (!identifiers) return null;
    const totals = calculateInvoiceTotals(source.map((item) => ({
        quantity: item.quantity,
        price: item.price,
        tax_rate_percent: item.taxRatePercent ?? 19,
        discount_percent: item.discountPercent ?? 0,
    })));
    const today = berlinIsoDate();
    // Same sequence as invoices written by hand, so numbers stay sequential and unique.
    const invoiceNumber = await takeNextInvoiceNumber(databases, userId, today);
    const { paymentTerms, dueDate } = await defaultPaymentTerms(databases, userId, today, template.paymentTerms);
    try {
        await databases.createDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId, {
            ...identifiers,
            userId,
            clientId: template.clientId,
            invoiceNumber,
            issueDate: today,
            dueDate,
            status: "draft",
            notes: template.notes || null,
            paymentTerms,
            subtotal: totals.netAfterDiscount,
            totalVat: totals.totalVAT,
            totalGross: totals.totalGross,
            correctionType: null,
            correctsInvoiceId: null,
        }, ownerPermissions(userId));
    } catch (error) {
        if (!key || !isConflict(error)) throw error;
        const existing = await findOwnDocument(databases, COLLECTIONS.INVOICES, invoiceId, userId);
        if (!existing) throw error;
        return repeat(existing);
    }
    await createAll(databases, COLLECTIONS.INVOICE_ITEMS, userId, lines, itemIdOf);
    await moveOn();
    return { invoiceId };
}
