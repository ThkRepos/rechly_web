import { NextResponse } from "next/server";
import { Query, type Account, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { normalizePriceMode } from "@/lib/currencyUtils";
import { buildAttachmentDisposition } from "@/lib/eRechnung/disposition";
import { readEInvoiceData } from "@/lib/eRechnung/identifiers";
import { generateOfferPDF } from "@/lib/eRechnung/zugferd";
import { documentSettingsFromDoc } from "@/lib/documentStyle";
import type { OfferWithDetails, UserCompany } from "@/types";
import { isAppwriteId } from "@/lib/server/appwriteId";

/**
 * Offer PDF ("Angebot") on the invoice letterhead. Same ownership rules as
 * the invoice PDF (generateInvoicePdf): another user's offer reads as not
 * found.
 */

export class OfferPdfError extends Error {
    constructor(
        message: string,
        readonly status = 500,
    ) {
        super(message);
        this.name = "OfferPdfError";
    }
}

type Doc = Record<string, unknown> & { $id: string; $createdAt: string; $updatedAt: string };

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

export function companyFromDoc(companyDoc: Doc): UserCompany {
    return {
        id: companyDoc.$id,
        e_invoice: readEInvoiceData(companyDoc.eInvoiceData),
        name: String(companyDoc.name ?? ""),
        address_line1: String(companyDoc.addressLine1 || companyDoc.address || ""),
        address_line2: text(companyDoc.addressLine2),
        postal_code: String(companyDoc.postalCode ?? ""),
        city: String(companyDoc.city ?? ""),
        country: String(companyDoc.country || "DE"),
        email: String(companyDoc.email ?? ""),
        phone: text(companyDoc.phone),
        managing_directors: text(companyDoc.managingDirectors),
        is_small_business: companyDoc.isSmallBusiness === true,
        is_flat_rate_farming: companyDoc.isFlatRateFarming === true,
        website: text(companyDoc.website),
        vat_id: text(companyDoc.vatId),
        tax_number: text(companyDoc.taxNumber),
        bank_iban: String(companyDoc.bankIban ?? ""),
        bank_bic: text(companyDoc.bankBic),
        bank_name: text(companyDoc.bankName),
        logo_base64: text(companyDoc.logoBase64),
        // Offers never print the default payment terms.
        payment_terms_default: "",
        ...documentSettingsFromDoc(companyDoc),
        invoice_number_prefix: String(companyDoc.invoiceNumberPrefix ?? "RE"),
        next_invoice_number: typeof companyDoc.nextInvoiceNumber === "number" ? companyDoc.nextInvoiceNumber : 1,
        created_at: new Date(companyDoc.$createdAt).getTime(),
        updated_at: new Date(companyDoc.$updatedAt).getTime(),
    };
}

export async function generateOfferPdf(
    databases: Pick<Databases, "getDocument" | "listDocuments">,
    userId: string,
    offerId: string,
): Promise<{ buffer: Buffer; offerNumber: string }> {
    if (!isAppwriteId(offerId)) throw new OfferPdfError("Not found", 404);
    let doc: Doc;
    try {
        doc = (await databases.getDocument(DATABASE_ID, COLLECTIONS.OFFERS, offerId)) as unknown as Doc;
    } catch {
        throw new OfferPdfError("Not found", 404);
    }
    if (doc.userId !== userId) throw new OfferPdfError("Not found", 404);

    const [itemsRes, clientDoc, companyRes] = await Promise.all([
        databases.listDocuments(DATABASE_ID, COLLECTIONS.OFFER_ITEMS, [Query.equal("offerId", offerId), Query.limit(200)]),
        isAppwriteId(doc.clientId)
            ? (databases.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, doc.clientId).catch(() => null) as Promise<Doc | null>)
            : Promise.resolve(null),
        databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [Query.equal("userId", userId), Query.limit(1)]),
    ]);

    const companyDoc = companyRes.documents[0] as unknown as Doc | undefined;
    if (!companyDoc) throw new OfferPdfError("Bitte zuerst die Firmendaten in den Einstellungen ausfüllen.", 422);
    if (!clientDoc || clientDoc.userId !== userId) {
        throw new OfferPdfError("Der Kunde dieses Angebots wurde nicht gefunden.", 422);
    }

    const offer: OfferWithDetails = {
        id: doc.$id,
        client_id: String(doc.clientId),
        offer_number: String(doc.offerNumber ?? ""),
        issue_date: String(doc.issueDate ?? ""),
        valid_until: text(doc.validUntil),
        subtotal: Number(doc.subtotal ?? 0),
        total_vat: Number(doc.totalVat ?? 0),
        total_gross: Number(doc.totalGross ?? 0),
        status: (doc.status as OfferWithDetails["status"]) || "draft",
        notes: text(doc.notes),
        purchase_order_ref: text(doc.purchaseOrderRef),
        payment_terms: text(doc.paymentTerms),
        price_mode: normalizePriceMode(doc.priceMode),
        created_at: 0,
        updated_at: 0,
        client: {
            id: clientDoc.$id,
            name: String(clientDoc.name ?? ""),
            address_line1: String(clientDoc.addressLine1 ?? ""),
            address_line2: text(clientDoc.addressLine2),
            postal_code: String(clientDoc.postalCode ?? ""),
            city: String(clientDoc.city ?? ""),
            country: String(clientDoc.country || "DE"),
            email: text(clientDoc.email),
            vat_id: text(clientDoc.vatId),
            created_at: 0,
            updated_at: 0,
        },
        items: (itemsRes.documents as unknown as Doc[]).map((item) => ({
            id: item.$id,
            offer_id: offerId,
            description: String(item.description ?? ""),
            quantity: Number(item.quantity ?? 0),
            unit_of_measure: String(item.unitOfMeasure || "Stück"),
            price: Number(item.price ?? 0),
            tax_rate_percent: typeof item.taxRatePercent === "number" ? item.taxRatePercent : 19,
            discount_percent: Number(item.discountPercent ?? 0),
            subtotal: Number(item.subtotal ?? 0),
            tax_amount: Number(item.taxAmount ?? 0),
            total: Number(item.total ?? 0),
        })),
    };

    const buffer = await generateOfferPDF(offer, companyFromDoc(companyDoc));
    return { buffer, offerNumber: offer.offer_number || offerId };
}

export interface OfferPdfDeps {
    createSessionClient: () => Promise<{ account: Pick<Account, "get"> }>;
    createAdminClient: () => Promise<{ databases: Pick<Databases, "getDocument" | "listDocuments"> }>;
}

/** GET /api/offers/[id]/pdf. `?inline=1` shows the PDF in the browser (preview). */
export async function handleOfferPdfRequest(url: string, offerId: string, deps: OfferPdfDeps): Promise<Response> {
    if (!isAppwriteId(offerId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    let userId: string;
    try {
        const { account } = await deps.createSessionClient();
        userId = (await account.get()).$id;
    } catch {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    try {
        const { databases } = await deps.createAdminClient();
        const { buffer, offerNumber } = await generateOfferPdf(databases, userId, offerId);
        const inline = new URL(url).searchParams.get("inline") === "1";
        const disposition = buildAttachmentDisposition("Angebot", offerNumber, "pdf");
        return new Response(new Uint8Array(buffer), {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": inline ? disposition.replace(/^attachment/, "inline") : disposition,
                "Cache-Control": "private, no-store",
            },
        });
    } catch (error) {
        if (error instanceof OfferPdfError) {
            return NextResponse.json({ error: error.message }, { status: error.status });
        }
        console.error("Offer PDF error:", error);
        return NextResponse.json({ error: "Das Angebots-PDF konnte nicht erstellt werden." }, { status: 500 });
    }
}
