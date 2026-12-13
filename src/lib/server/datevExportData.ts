import { Query, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { generateDATEVCSV } from "@/lib/datevExport";

export interface DatevExportRequest {
    startDate: string;
    endDate: string;
    statuses?: string[];
    chartOfAccounts?: "SKR03" | "SKR04";
}

/**
 * Loads one user's invoices for a period and hands them to the DATEV EXTF
 * generator. Shared by POST /api/invoices/datev-export and the
 * Steuerberater-Paket, so both produce the same file for the same input.
 */
export async function loadDatevExport(
    databases: Pick<Databases, "listDocuments">,
    userId: string,
    { startDate, endDate, statuses, chartOfAccounts }: DatevExportRequest,
): Promise<{ csv: string; invoiceCount: number }> {
    const filters: string[] = [
        Query.equal("userId", userId),
        Query.greaterThanEqual("issueDate", startDate),
        Query.lessThanEqual("issueDate", endDate),
        Query.limit(1000),
    ];

    if (statuses && statuses.length > 0) {
        filters.push(Query.equal("status", statuses));
    }

    const [invoicesRes, clientsRes, companyRes] = await Promise.all([
        databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, filters),
        databases.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, [
            Query.equal("userId", userId),
            Query.limit(1000),
        ]),
        databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
            Query.equal("userId", userId),
            Query.limit(1),
        ]),
    ]);

    const clientsMap = new Map(
        clientsRes.documents.map((c) => [
            c.$id,
            {
                id: c.$id,
                name: c.name,
                address_line1: c.addressLine1 || "",
                address_line2: c.addressLine2 ?? undefined,
                postal_code: c.postalCode || "",
                city: c.city || "",
                country: c.country || "DE",
                email: c.email ?? undefined,
                phone: c.phone ?? undefined,
                vat_id: c.vatId ?? undefined,
                tax_number: c.taxNumber ?? undefined,
                leitweg_id: c.leitwegId ?? undefined,
                created_at: 0,
                updated_at: 0,
            },
        ]),
    );

    const companyDoc = companyRes.documents[0];

    const invoices = invoicesRes.documents.map((doc) => ({
        id: doc.$id,
        client_id: doc.clientId,
        invoice_number: doc.invoiceNumber,
        issue_date: doc.issueDate,
        due_date: doc.dueDate ?? undefined,
        subtotal: doc.subtotal ?? 0,
        total_vat: doc.totalVat ?? 0,
        total_gross: doc.totalGross ?? 0,
        status: doc.status || "draft",
        notes: doc.notes ?? undefined,
        purchase_order_ref: doc.purchaseOrderRef ?? undefined,
        delivery_date: doc.deliveryDate ?? undefined,
        payment_terms: doc.paymentTerms ?? undefined,
        correction_type: doc.correctionType ?? null,
        corrects_invoice_id: doc.correctsInvoiceId ?? null,
        created_at: 0,
        updated_at: 0,
        client: clientsMap.get(doc.clientId),
    }));

    const csv = generateDATEVCSV(invoices, {
        chartOfAccounts:
            chartOfAccounts || companyDoc?.datevChartOfAccounts || "SKR03",
        consultantNumber: companyDoc?.datevConsultantNumber || undefined,
        clientNumber: companyDoc?.datevClientNumber || undefined,
        startDate,
        endDate,
    });

    return { csv, invoiceCount: invoices.length };
}
