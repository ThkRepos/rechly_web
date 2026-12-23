import { ID, Permission, Query, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { calculateLineItemTotals, documentRounding, normalizePriceMode, roundCurrency } from "@/lib/currencyUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { nextPrefixedNumber } from "@/lib/server/invoiceWrite";
import { findOwnDocument, idempotentId, untouchedSinceCreation } from "@/lib/server/idempotency";

/** Credit note (Gutschrift/Storno, GS-…) or correction (KR-…) of an invoice; shared by route and MCP. */
export class CorrectionError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
        this.name = "CorrectionError";
    }
}

export type CorrectionType = "credit_note" | "correction";

export interface CorrectionOptions {
    /**
     * Partial credit note (Teilgutschrift): only these lines (1-based, in
     * invoice order), each optionally with a smaller quantity. Credit notes only.
     */
    lines?: Array<{ line: number; quantity?: number }>;
    /** Refuse when this and earlier credit notes would credit more than the invoice total. */
    preventOverCredit?: boolean;
    /**
     * `Idempotency-Key` of the request. The same request sent again returns
     * the document of the first attempt instead of a second credit note.
     */
    idempotencyKey?: string | null;
}

/**
 * Creates a draft credit note (all quantities negated) or a correction
 * copy of the invoice, numbered GS-/KR-YYYY-NNNN, linked to the original.
 */
export async function createCorrectionRecord(
    databases: Databases,
    userId: string,
    invoiceId: string,
    type: CorrectionType,
    options: CorrectionOptions = {},
): Promise<{ invoiceId: string; invoiceNumber: string; subtotal: number; totalVat: number; totalGross: number; partial: boolean }> {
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

    const selection = options.lines && options.lines.length > 0 ? options.lines : null;
    if (selection && type !== "credit_note") {
        throw new CorrectionError("Einzelne Positionen gibt es nur bei Gutschriften (type credit_note).");
    }
    // Source lines: all, or the chosen ones with the chosen quantity.
    const sourceItems: typeof itemsRes.documents = selection
        ? selection.map((pick) => {
            const item = itemsRes.documents[pick.line - 1];
            if (!Number.isInteger(pick.line) || !item) {
                throw new CorrectionError(`Position ${pick.line} gibt es auf der Rechnung nicht (1 bis ${itemsRes.documents.length}).`);
            }
            const available = Math.abs(Number(item.quantity));
            const quantity = pick.quantity ?? available;
            if (!(quantity > 0) || quantity > available + 1e-9) {
                throw new CorrectionError(`Menge für Position ${pick.line} muss größer als 0 und höchstens ${available} sein.`);
            }
            return { ...item, quantity: Math.sign(Number(item.quantity) || 1) * quantity } as typeof item;
        })
        : itemsRes.documents;
    if (selection && new Set(selection.map((pick) => pick.line)).size !== selection.length) {
        throw new CorrectionError("Jede Position nur einmal angeben.");
    }

    const key = options.idempotencyKey || null;
    const newId = key ? idempotentId(userId, `correction:${invoiceId}`, key) : ID.unique();
    const createItems = async (items: Record<string, unknown>[]) => {
        for (const [index, item] of items.entries()) {
            try {
                await databases.createDocument(
                    DATABASE_ID,
                    COLLECTIONS.INVOICE_ITEMS,
                    key ? idempotentId(userId, `correction-item:${invoiceId}`, key, index) : ID.unique(),
                    { invoiceId: newId, ...item },
                    [
                        Permission.read(Role.user(userId)),
                        Permission.update(Role.user(userId)),
                        Permission.delete(Role.user(userId)),
                    ],
                );
            } catch (itemError) {
                // a line of the first attempt
                if (!(key && (itemError as { code?: number })?.code === 409)) throw itemError;
            }
        }
    };
    const earlierAttempt = key ? await findOwnDocument(databases, COLLECTIONS.INVOICES, newId, userId) : null;

    const prefix = type === "credit_note" ? "GS" : "KR";
    const newNumber = earlierAttempt
        ? String(earlierAttempt.invoiceNumber ?? "")
        : await nextPrefixedNumber(databases, userId, prefix, berlinIsoDate());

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
    // An invoice saved before the rounding fix keeps its old cents: its credit note must cancel exactly those.
    const rounding = documentRounding(
        itemsRes.documents.map((item) => ({
            quantity: item.quantity,
            price: item.price,
            tax_rate_percent: item.taxRatePercent ?? 19,
            discount_percent: item.discountPercent ?? 0,
        })),
        { subtotal: original.subtotal, total_vat: original.totalVat, total_gross: original.totalGross },
        priceMode,
    );
    let subtotal = 0;
    let totalVat = 0;
    let totalGross = 0;

    const clonedItems = sourceItems.map((item) => {
        const qty = item.quantity * quantityMultiplier;
        const taxRate = item.taxRatePercent ?? 19;
        // The original line's amounts times ±1: the old rule did not round
        // negative half cents like positive ones, so negate after rounding.
        const line = calculateLineItemTotals(item.quantity, item.price, taxRate, item.discountPercent ?? 0, priceMode, rounding);
        const calc = {
            subtotal: line.subtotal * quantityMultiplier,
            netAfterDiscount: line.netAfterDiscount * quantityMultiplier,
            taxAmount: line.taxAmount * quantityMultiplier,
            total: line.total * quantityMultiplier,
        };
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

    if (earlierAttempt) {
        // Missing lines are only added while the draft is untouched since creation.
        if ((earlierAttempt.status || "draft") === "draft" && untouchedSinceCreation(earlierAttempt)) await createItems(clonedItems);
        return {
            invoiceId: newId,
            invoiceNumber: newNumber,
            subtotal: Number(earlierAttempt.subtotal ?? subtotal),
            totalVat: Number(earlierAttempt.totalVat ?? totalVat),
            totalGross: Number(earlierAttempt.totalGross ?? totalGross),
            partial: selection !== null,
        };
    }

    if (type === "credit_note" && options.preventOverCredit) {
        const earlier = await databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, [
            Query.equal("userId", userId),
            Query.equal("correctsInvoiceId", invoiceId),
            Query.limit(500),
        ]);
        const credited = earlier.documents
            .filter((doc) => doc.correctionType === "credit_note" && doc.status !== "cancelled")
            .reduce((sum, doc) => sum + Math.abs(Number(doc.totalGross ?? 0)), 0);
        const invoiceGross = Math.abs(Number(original.totalGross ?? 0));
        if (credited + Math.abs(totalGross) > invoiceGross + 0.005) {
            const left = roundCurrency(Math.max(0, invoiceGross - credited));
            throw new CorrectionError(
                `Diese Gutschrift würde mehr gutschreiben als die Rechnung beträgt. Bereits gutgeschrieben: ${roundCurrency(credited).toFixed(2)} €, offen für Gutschriften: ${left.toFixed(2)} €.`,
                409,
            );
        }
    }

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
            // A corrected invoice grants the same Skonto; a credit note never does.
            ...(type === "correction" && original.skontoPercent != null
                ? { skontoPercent: original.skontoPercent, skontoDays: original.skontoDays }
                : {}),
            ...(priceMode === "gross" ? { priceMode } : {}),
        },
        permissions,
    );

    await createItems(clonedItems);

    return { invoiceId: newId, invoiceNumber: newNumber, subtotal, totalVat, totalGross, partial: selection !== null };
}
