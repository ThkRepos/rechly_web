import { ID, Permission, Query, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { calculateLineItemTotals, normalizePriceMode, roundCurrency } from "@/lib/currencyUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { nextPrefixedNumber } from "@/lib/server/invoiceWrite";

/** Credit note (Gutschrift/Storno, GS-…) or correction (KR-…) of an invoice; shared by route and MCP. */
export class CorrectionError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
        this.name = "CorrectionError";
    }
}

export type CorrectionType = "credit_note" | "correction";

/**
 * Creates a draft credit note (all quantities negated) or a correction
 * copy of the invoice, numbered GS-/KR-YYYY-NNNN, linked to the original.
 */
export async function createCorrectionRecord(
    databases: Databases,
    userId: string,
    invoiceId: string,
    type: CorrectionType,
): Promise<{ invoiceId: string; invoiceNumber: string; subtotal: number; totalVat: number; totalGross: number }> {
    // Load original invoice
    const original = await databases.getDocument(
        DATABASE_ID,
        COLLECTIONS.INVOICES,
        invoiceId,
    );
    if (original.userId !== userId) throw new CorrectionError("Rechnung nicht gefunden (invoice not found).", 404);

    const itemsRes = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.INVOICE_ITEMS,
        [Query.equal("invoiceId", invoiceId), Query.limit(200)],
    );

    const prefix = type === "credit_note" ? "GS" : "KR";
    const newNumber = await nextPrefixedNumber(databases, userId, prefix, berlinIsoDate());
    const newId = ID.unique();

    const permissions = [
        Permission.read(Role.user(userId)),
        Permission.update(Role.user(userId)),
        Permission.delete(Role.user(userId)),
    ];

    const today = berlinIsoDate();

    // For credit_note: negate all item quantities. For correction: copy as-is (draft).
    const quantityMultiplier = type === "credit_note" ? -1 : 1;

    // Recalculate totals with negated quantities (same rounding and
    // price mode as the original, so a credit note mirrors it exactly).
    const priceMode = normalizePriceMode(original.priceMode);
    let subtotal = 0;
    let totalVat = 0;
    let totalGross = 0;

    const clonedItems = itemsRes.documents.map((item) => {
        const qty = item.quantity * quantityMultiplier;
        const taxRate = item.taxRatePercent ?? 19;
        const calc = calculateLineItemTotals(qty, item.price, taxRate, item.discountPercent ?? 0, priceMode);
        subtotal += calc.netAfterDiscount;
        totalVat += calc.taxAmount;
        totalGross += calc.total;
        return {
            productId: item.productId || null,
            description: item.description,
            ...(item.gtin ? { gtin: item.gtin } : {}),
            quantity: qty,
            unitOfMeasure: item.unitOfMeasure || "Stück",
            price: item.price,
            taxRatePercent: taxRate,
            discountPercent: item.discountPercent ?? 0,
            subtotal: calc.subtotal,
            taxAmount: calc.taxAmount,
            total: calc.total,
        };
    });
    subtotal = roundCurrency(subtotal);
    totalVat = roundCurrency(totalVat);
    totalGross = roundCurrency(totalGross);

    await databases.createDocument(
        DATABASE_ID,
        COLLECTIONS.INVOICES,
        newId,
        {
            userId: userId,
            clientId: original.clientId,
            ...(original.eInvoiceData ? { eInvoiceData: original.eInvoiceData } : {}),
            invoiceNumber: newNumber,
            issueDate: today,
            dueDate: original.dueDate || null,
            subtotal,
            totalVat,
            totalGross,
            status: "draft",
            notes: original.notes || null,
            purchaseOrderRef: original.purchaseOrderRef || null,
            deliveryDate: original.deliveryDate || null,
            paymentTerms: original.paymentTerms || null,
            correctionType: type,
            correctsInvoiceId: invoiceId,
            ...(priceMode === "gross" ? { priceMode } : {}),
        },
        permissions,
    );

    for (const item of clonedItems) {
        await databases.createDocument(
            DATABASE_ID,
            COLLECTIONS.INVOICE_ITEMS,
            ID.unique(),
            {
                invoiceId: newId,
                ...item,
            },
            permissions,
        );
    }

    return { invoiceId: newId, invoiceNumber: newNumber, subtotal, totalVat, totalGross };
}
