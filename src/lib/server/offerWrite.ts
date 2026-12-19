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
import { findOwnDocument, idempotentId, untouchedSinceCreation } from "@/lib/server/idempotency";
import { invoiceItemUnit } from "@/lib/units";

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

/**
 * Creates a draft offer with its items; returns the new id and totals.
 * With `idempotencyKey` a repeated request returns the offer of the first
 * attempt and adds lines that are missing because that attempt stopped half way.
 */
export async function createOfferRecord(
    databases: Databases,
    userId: string,
    body: OfferInput,
    options: { idempotencyKey?: string | null } = {},
) {
    const key = options.idempotencyKey || null;
    const offerId = key ? idempotentId(userId, "offer", key) : ID.unique();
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
    const result = {
        id: offerId,
        offerNumber: body.offer_number,
        subtotal: totals.netAfterDiscount,
        totalVat: totals.totalVAT,
        totalGross: totals.totalGross,
    };
    const createItems = async () => {
        for (const [index, item] of body.items.entries()) {
            const itemCalc = calculateLineItemTotals(
                item.quantity,
                item.price,
                item.tax_rate_percent,
                item.discount_percent || 0,
                priceMode,
            );
            try {
                await databases.createDocument(
                    DATABASE_ID,
                    COLLECTIONS.OFFER_ITEMS,
                    key ? idempotentId(userId, "offer-item", key, index) : ID.unique(),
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
            } catch (itemError) {
                // a line of the first attempt
                if (!(key && (itemError as { code?: number })?.code === 409)) throw itemError;
            }
        }
    };
    const repeat = async (existing: { $createdAt?: string; $updatedAt?: string; status?: unknown; offerNumber?: unknown }) => {
        if ((existing.status || "draft") === "draft" && untouchedSinceCreation(existing)) await createItems();
        return { ...result, offerNumber: String(existing.offerNumber ?? body.offer_number), repeated: true };
    };
    if (key) {
        const existing = await findOwnDocument(databases, COLLECTIONS.OFFERS, offerId, userId);
        if (existing) return repeat(existing);
    }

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
        if (key && (createError as { code?: number })?.code === 409) {
            // Two requests with the same key at the same moment: the other one created the offer.
            const existing = await findOwnDocument(databases, COLLECTIONS.OFFERS, offerId, userId);
            if (existing) return repeat(existing);
        }
        const mapped = priceModeSchemaError(createError, priceMode);
        if (mapped instanceof InvoiceWriteError) throw new OfferWriteError(mapped.message, mapped.status);
        throw createError;
    }

    await createItems();

    return result;
}

/**
 * Turns an offer into a draft invoice with the next invoice number. A
 * converted offer returns its existing invoice instead of a second one.
 *
 * The invoice id follows from the offer id. A conversion that stopped half
 * way (invoice created, offer not marked yet) is therefore finished by the
 * next attempt instead of producing a second invoice.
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

    const invoiceId = idempotentId(userId, "offer-invoice", offerId);
    const permissions = [
        Permission.read(Role.user(userId)),
        Permission.update(Role.user(userId)),
        Permission.delete(Role.user(userId)),
    ];
    const copyItems = async () => {
        for (const [index, item] of itemsRes.documents.entries()) {
            try {
                await databases.createDocument(
                    DATABASE_ID,
                    COLLECTIONS.INVOICE_ITEMS,
                    idempotentId(userId, "offer-invoice-item", offerId, index),
                    {
                        invoiceId,
                        productId: item.productId || null,
                        description: item.description,
                        quantity: item.quantity,
                        unitOfMeasure: invoiceItemUnit(item.unitOfMeasure),
                        price: item.price,
                        taxRatePercent: item.taxRatePercent,
                        discountPercent: item.discountPercent || 0,
                        subtotal: item.subtotal,
                        taxAmount: item.taxAmount,
                        total: item.total,
                    },
                    permissions,
                );
            } catch (itemError) {
                // a line of an earlier attempt
                if ((itemError as { code?: number })?.code !== 409) throw itemError;
            }
        }
    };
    const markConverted = () =>
        databases.updateDocument(DATABASE_ID, COLLECTIONS.OFFERS, offerId, {
            status: "converted",
            convertedInvoiceId: invoiceId,
        });

    // An earlier attempt created the invoice and stopped before the offer was marked: finish it.
    const started = await findOwnDocument(databases, COLLECTIONS.INVOICES, invoiceId, userId);
    if (started) {
        if ((started.status || "draft") === "draft" && untouchedSinceCreation(started)) await copyItems();
        await markConverted();
        return { invoiceId, invoiceNumber: started.invoiceNumber ? String(started.invoiceNumber) : null, alreadyConverted: true };
    }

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
    await copyItems();

    // Mark offer as converted
    await markConverted();

    return { invoiceId, invoiceNumber, alreadyConverted: false };
}
