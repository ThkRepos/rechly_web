import { normalizePriceMode } from "@/lib/currencyUtils";
import { Query, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { readEInvoiceData } from "@/lib/eRechnung/identifiers";
import { generateXRechnungXML, validateXRechnung } from "@/lib/eRechnung/xrechnung";
import { generateZUGFeRDPDF } from "@/lib/eRechnung/zugferd";
import { documentSettingsFromDoc } from "@/lib/documentStyle";
import { skontoFromDoc } from "@/lib/skonto";

/**
 * Assembles and renders the ZUGFeRD PDF for one owned invoice. Shared by
 * the session-authenticated /api/invoices/[id]/zugferd route and the MCP
 * signed-download endpoint so both produce byte-identical documents.
 */

export class InvoicePdfError extends Error {
    constructor(
        message: string,
        readonly status = 500,
        readonly errors?: unknown,
    ) {
        super(message);
        this.name = "InvoicePdfError";
    }
}

type InvoiceDatabases = Pick<Databases, "getDocument" | "listDocuments">;

/** One owned invoice with its items, client and company, in the shape the generators take. */
async function loadInvoiceForExport(databases: InvoiceDatabases, userId: string, invoiceId: string) {
    if (!isAppwriteId(invoiceId)) throw new InvoicePdfError("Not found", 404);
    let doc;
    try {
        doc = await databases.getDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId);
    } catch {
        throw new InvoicePdfError("Not found", 404);
    }
    if (doc.userId !== userId) throw new InvoicePdfError("Not found", 404);

    const [itemsRes, clientDoc, companyRes] = await Promise.all([
        databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICE_ITEMS, [
            Query.equal("invoiceId", invoiceId),
            Query.limit(200),
        ]),
        isAppwriteId(doc.clientId)
            ? databases.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, doc.clientId).catch(() => null)
            : Promise.resolve(null),
        databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
            Query.equal("userId", userId),
            Query.limit(1),
        ]),
    ]);

    if (clientDoc && clientDoc.userId !== userId) throw new InvoicePdfError("Not found", 404);
    const companyDoc = companyRes.documents[0];
    if (!companyDoc) throw new InvoicePdfError("Company info not configured", 422);

    const company = {
        id: companyDoc.$id,
        user_id: companyDoc.userId || "",
        e_invoice: readEInvoiceData(companyDoc.eInvoiceData),
        name: companyDoc.name || "",
        address_line1: companyDoc.addressLine1 || companyDoc.address || "",
        address_line2: companyDoc.addressLine2 ?? undefined,
        postal_code: companyDoc.postalCode || "",
        city: companyDoc.city || "",
        country: companyDoc.country || "DE",
        email: companyDoc.email || undefined,
        phone: companyDoc.phone ?? undefined,
        managing_directors: companyDoc.managingDirectors ?? undefined,
        is_small_business: companyDoc.isSmallBusiness ?? false,
        is_flat_rate_farming: companyDoc.isFlatRateFarming ?? false,
        website: companyDoc.website ?? undefined,
        vat_id: companyDoc.vatId || undefined,
        tax_number: companyDoc.taxNumber || undefined,
        bank_iban: companyDoc.bankIban || undefined,
        bank_bic: companyDoc.bankBic ?? undefined,
        bank_name: companyDoc.bankName ?? undefined,
        logo_base64: companyDoc.logoBase64 ?? undefined,
        payment_terms_default: companyDoc.paymentTermsDefault ?? 14,
        ...documentSettingsFromDoc(companyDoc),
        invoice_number_prefix: companyDoc.invoiceNumberPrefix ?? "RE",
        next_invoice_number: companyDoc.nextInvoiceNumber ?? 1,
        datev_chart_of_accounts: companyDoc.datevChartOfAccounts ?? undefined,
        datev_consultant_number: companyDoc.datevConsultantNumber ?? undefined,
        datev_client_number: companyDoc.datevClientNumber ?? undefined,
        created_at: new Date(companyDoc.$createdAt).getTime(),
        updated_at: new Date(companyDoc.$updatedAt).getTime(),
    };

    const client = clientDoc
        ? {
              id: clientDoc.$id,
              name: clientDoc.name,
              address_line1: clientDoc.addressLine1,
              address_line2: clientDoc.addressLine2 ?? undefined,
              postal_code: clientDoc.postalCode,
              city: clientDoc.city,
              country: clientDoc.country || "DE",
              email: clientDoc.email ?? undefined,
              vat_id: clientDoc.vatId ?? undefined,
              leitweg_id: clientDoc.leitwegId ?? undefined,
              created_at: 0,
              updated_at: 0,
          }
        : undefined;

    const items = itemsRes.documents.map((item) => ({
        id: item.$id,
        invoice_id: invoiceId,
        description: item.description,
        gtin: item.gtin || undefined,
        quantity: item.quantity,
        unit_of_measure: item.unitOfMeasure || "C62",
        price: item.price,
        tax_rate_percent: item.taxRatePercent ?? 19,
        discount_percent: item.discountPercent ?? 0,
        service_date_start: item.serviceDateStart ?? undefined,
        service_date_end: item.serviceDateEnd ?? undefined,
        subtotal: item.subtotal ?? 0,
        tax_amount: item.taxAmount ?? 0,
        total: item.total ?? 0,
    }));

    const invoice = {
        id: doc.$id,
        e_invoice: readEInvoiceData(doc.eInvoiceData),
        client_id: doc.clientId,
        invoice_number: doc.invoiceNumber,
        issue_date: doc.issueDate,
        due_date: doc.dueDate ?? undefined,
        subtotal: doc.subtotal ?? 0,
        total_vat: doc.totalVat ?? 0,
        total_gross: doc.totalGross ?? 0,
        status: doc.status || "draft",
        correction_type: doc.correctionType ?? null,
        corrects_invoice_id: doc.correctsInvoiceId ?? null,
        price_mode: normalizePriceMode(doc.priceMode),
        notes: doc.notes ?? undefined,
        payment_terms: doc.paymentTerms ?? undefined,
        ...skontoFromDoc(doc),
        purchase_order_ref: doc.purchaseOrderRef ?? undefined,
        delivery_date: doc.deliveryDate ?? undefined,
        delivery_date_start: doc.deliveryDateStart ?? undefined,
        delivery_date_end: doc.deliveryDateEnd ?? undefined,
        created_at: 0,
        updated_at: 0,
        client,
        items,
    };

    return { invoice, company, invoiceNumber: String(doc.invoiceNumber ?? invoiceId) };
}

export async function generateInvoicePdf(
    databases: InvoiceDatabases,
    userId: string,
    invoiceId: string,
): Promise<{ buffer: Buffer; invoiceNumber: string }> {
    const { invoice, company, invoiceNumber } = await loadInvoiceForExport(databases, userId, invoiceId);

    const errors = validateXRechnung(invoice, company, "en16931");
    if (errors.length > 0) throw new InvoicePdfError("Validation failed", 422, errors);

    const buffer = await generateZUGFeRDPDF(invoice, company);
    return { buffer, invoiceNumber };
}

/**
 * The ZUGFeRD PDF and, as a separate file, the same EN 16931 XML that is
 * embedded in it. Used by the Steuerberater-Paket.
 */
export async function generateInvoicePdfAndXml(
    databases: InvoiceDatabases,
    userId: string,
    invoiceId: string,
): Promise<{ pdf: Buffer; xml: string; invoiceNumber: string }> {
    const { invoice, company, invoiceNumber } = await loadInvoiceForExport(databases, userId, invoiceId);

    const errors = validateXRechnung(invoice, company, "en16931");
    if (errors.length > 0) throw new InvoicePdfError("Validation failed", 422, errors);

    return {
        pdf: await generateZUGFeRDPDF(invoice, company),
        xml: generateXRechnungXML(invoice, company, "en16931"),
        invoiceNumber,
    };
}
