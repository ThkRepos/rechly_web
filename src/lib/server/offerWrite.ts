import { ID, Permission, Query, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import {
    calculateInvoiceTotals,
    calculateLineItemTotals,
    normalizePriceMode,
} from "@/lib/currencyUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { invoiceIdentifierDefaults } from "@/lib/server/invoiceIdentifiers";
import { defaultPaymentTerms, InvoiceWriteError, priceModeSchemaError, takeNextInvoiceNumber } from "@/lib/server/invoiceWrite";

/**
 * Offer (Angebot) writes shared by the HTTP routes and the MCP tools, so
 * both create and convert offers the same way.
 */
export class OfferWriteError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
        this.name = "OfferWriteError";
    }
}

export interface OfferItemInput {
    description: string;
    quantity: number;
    price: number;
    tax_rate_percent: number;
    unit_of_measure?: string;
    discount_percent?: number;
    product_id?: string | null;
}

export interface OfferInput {
    client_id: string;
    items: OfferItemInput[];
    offer_number: string;
    issue_date: string;
    valid_until?: string | null;
    notes?: string | null;
    purchase_order_ref?: string | null;
    payment_terms?: string | null;
    price_mode?: unknown;
}

const ownerPermissions = (userId: string) => [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
];

/** Offer number like the offer form suggests (AN-YYYYMM-NNN), unused by this user. */
export async function suggestOfferNumber(databases: Databases, userId: string, issueDate: string): Promise<string> {
    const yyyyMM = issueDate.slice(0, 4) + issueDate.slice(5, 7);
    for (let attempt = 0; attempt < 20; attempt++) {
        const candidate = `AN-${yyyyMM}-${Math.floor(Math.random() * 900 + 100)}`;
        const taken = await databases.listDocuments(DATABASE_ID, COLLECTIONS.OFFERS, [
            Query.equal("userId", userId),
            Query.equal("offerNumber", candidate),
            Query.limit(1),
        ]);
        if (taken.documents.length === 0) return candidate;
    }
    throw new OfferWriteError("Keine freie Angebotsnummer gefunden.", 409);
}

/** Creates a draft offer with its items; returns the new id and totals. */
export async function createOfferRecord(databases: Databases, userId: string, body: OfferInput) {
    const offerId = ID.unique();
    const priceMode = normalizePriceMode(body.price_mode);
    const totals = calculateInvoiceTotals(
        body.items.map((item) => ({
            quantity: item.quantity,
            price: item.price,
            tax_rate_percent: item.tax_rate_percent,
            discount_percent: item.discount_percent || 0,
        })),
        priceMode,
    );
    const permissions = ownerPermissions(userId);

    try {
        await databases.createDocument(
            DATABASE_ID,
            COLLECTIONS.OFFERS,
            offerId,
            {
                userId,
                clientId: body.client_id,
                offerNumber: body.offer_number,
                issueDate: body.issue_date,
                validUntil: body.valid_until || null,
                subtotal: totals.netAfterDiscount,
                totalVat: totals.totalVAT,
                totalGross: totals.totalGross,
                status: "draft",
                notes: body.notes || null,
                purchaseOrderRef: body.purchase_order_ref || null,
                paymentTerms: body.payment_terms || null,
                convertedInvoiceId: null,
                // Only gross is written, so schemas without priceMode keep working for net offers.
                ...(priceMode === "gross" ? { priceMode } : {}),
            },
            permissions,
        );
    } catch (createError) {
        const mapped = priceModeSchemaError(createError, priceMode);
        if (mapped instanceof InvoiceWriteError) throw new OfferWriteError(mapped.message, mapped.status);
        throw createError;
    }

    for (const item of body.items) {
        const itemCalc = calculateLineItemTotals(
            item.quantity,
            item.price,
            item.tax_rate_percent,
            item.discount_percent || 0,
            priceMode,
        );
        await databases.createDocument(
            DATABASE_ID,
            COLLECTIONS.OFFER_ITEMS,
            ID.unique(),
            {
                offerId,
                productId: item.product_id || null,
                description: item.description,
                quantity: item.quantity,
                unitOfMeasure: item.unit_of_measure || "Stück",
                price: item.price,
                taxRatePercent: item.tax_rate_percent,
                discountPercent: item.discount_percent || 0,
                subtotal: itemCalc.subtotal,
                taxAmount: itemCalc.taxAmount,
                total: itemCalc.total,
            },
            permissions,
        );
    }

    return {
        id: offerId,
        offerNumber: body.offer_number,
        subtotal: totals.netAfterDiscount,
        totalVat: totals.totalVAT,
        totalGross: totals.totalGross,
    };
}

/**
 * Turns an offer into a draft invoice with the next invoice number. A
 * converted offer returns its existing invoice instead of a second one.
 */
export async function convertOfferToInvoice(
    databases: Databases,
    userId: string,
    offerId: string,
): Promise<{ invoiceId: string; invoiceNumber: string | null; alreadyConverted: boolean }> {
    // Fetch the offer
    const offerDoc = await databases.getDocument(
        DATABASE_ID,
        COLLECTIONS.OFFERS,
        offerId,
    );
    if (offerDoc.userId !== userId) throw new OfferWriteError("Angebot nicht gefunden (offer not found).", 404);

    // Prevent double conversion
    if (offerDoc.status === "converted" && offerDoc.convertedInvoiceId) {
        return { invoiceId: String(offerDoc.convertedInvoiceId), invoiceNumber: null, alreadyConverted: true };
    }

    const identifiers = await invoiceIdentifierDefaults(databases, userId, offerDoc.clientId);
    if (!identifiers) throw new OfferWriteError("Kunde des Angebots nicht gefunden (client not found).", 404);

    // Fetch offer items
    const itemsRes = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.OFFER_ITEMS,
        [Query.equal("offerId", offerId), Query.limit(200)],
    );

    const invoiceId = ID.unique();
    const permissions = [
        Permission.read(Role.user(userId)),
        Permission.update(Role.user(userId)),
        Permission.delete(Role.user(userId)),
    ];

    // The invoice takes the next number of the user's invoice sequence, like any new invoice.
    const issueDate = berlinIsoDate();
    const invoiceNumber = await takeNextInvoiceNumber(databases, userId, issueDate);

    // Payment terms: the offer's own, else the company default (like a new
    // invoice in the wizard). The due date follows the days named there.
    const { paymentTerms, dueDate } = await defaultPaymentTerms(databases, userId, issueDate, offerDoc.paymentTerms);

    // Create invoice document
    const invoiceData: Record<string, unknown> = {
        ...identifiers,
        userId: userId,
        clientId: offerDoc.clientId,
        invoiceNumber,
        issueDate,
        dueDate,
        subtotal: offerDoc.subtotal,
        totalVat: offerDoc.totalVat,
        totalGross: offerDoc.totalGross,
        status: "draft",
        notes: offerDoc.notes || null,
        purchaseOrderRef: offerDoc.purchaseOrderRef || null,
        deliveryDate: null,
        paymentTerms,
        // Gross offers stay gross invoices (item prices are stored net in both).
        ...(offerDoc.priceMode === "gross" ? { priceMode: "gross" } : {}),
    };

    try {
        await databases.createDocument(
            DATABASE_ID,
            COLLECTIONS.INVOICES,
            invoiceId,
            { ...invoiceData, correctionType: null, correctsInvoiceId: null },
            permissions,
        );
    } catch (firstErr) {
        const msg = (firstErr as { message?: string })?.message || "";
        if (msg.includes("Unknown attribute")) {
            await databases.createDocument(
                DATABASE_ID,
                COLLECTIONS.INVOICES,
                invoiceId,
                invoiceData,
                permissions,
            );
        } else {
            throw firstErr;
        }
    }

    // Copy offer items to invoice items
    for (const item of itemsRes.documents) {
        await databases.createDocument(
            DATABASE_ID,
            COLLECTIONS.INVOICE_ITEMS,
            ID.unique(),
            {
                invoiceId,
                productId: item.productId || null,
                description: item.description,
                quantity: item.quantity,
                unitOfMeasure: item.unitOfMeasure || "Stück",
                price: item.price,
                taxRatePercent: item.taxRatePercent,
                discountPercent: item.discountPercent || 0,
                subtotal: item.subtotal,
                taxAmount: item.taxAmount,
                total: item.total,
            },
            permissions,
        );
    }

    // Mark offer as converted
    await databases.updateDocument(DATABASE_ID, COLLECTIONS.OFFERS, offerId, {
        status: "converted",
        convertedInvoiceId: invoiceId,
    });

    return { invoiceId, invoiceNumber, alreadyConverted: false };
}
