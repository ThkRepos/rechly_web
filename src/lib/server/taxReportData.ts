import { Query, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import {
    computeUstva,
    computeEuer,
    periodFor,
    type RevenueLineInput,
    type ExpenseInput,
} from "@/lib/taxReports";
import { skontoFromDoc, splitSkonto } from "@/lib/skonto";
import { isoDayOrNull } from "@/lib/invoiceStatus";

export type TaxReportPart = number | "Q1" | "Q2" | "Q3" | "Q4";

/** "Q1".."Q4" or a month 1–12; anything else falls back to the given default. */
export function parseTaxReportPart(raw: string | null | undefined, fallback: string): TaxReportPart {
    const value = raw || fallback;
    return /^Q[1-4]$/.test(value)
        ? (value as "Q1" | "Q2" | "Q3" | "Q4")
        : Math.min(12, Math.max(1, Number(value) || 1));
}

/**
 * UStVA + EÜR figures of one user. Shared by GET /api/reports/tax and the
 * read-only adviser view.
 */
export async function loadTaxReport(
    databases: Pick<Databases, "listDocuments">,
    userId: string,
    year: number,
    part: TaxReportPart,
) {
    // Invoices of this user → id lookup for their items
    const invoicesRes = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.INVOICES,
        [Query.equal("userId", userId), Query.limit(1000)]
    );
    const invoiceMeta = new Map(
        invoicesRes.documents.map((doc) => [
            doc.$id,
            {
                issue_date: doc.issueDate,
                status: doc.status,
                paid_at: isoDayOrNull(doc.paidAt),
                skonto_taken: skontoFromDoc(doc).skonto_taken,
            },
        ])
    );

    // Items fetched in invoice-id chunks (Query.equal supports arrays)
    const lines: RevenueLineInput[] = [];
    const discounted = new Map<string, RevenueLineInput[]>();
    const ids = [...invoiceMeta.keys()];
    for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const itemsRes = await databases.listDocuments(
            DATABASE_ID,
            COLLECTIONS.INVOICE_ITEMS,
            [Query.equal("invoiceId", chunk), Query.limit(5000)]
        );
        for (const item of itemsRes.documents) {
            const meta = invoiceMeta.get(item.invoiceId);
            if (!meta) continue;
            const line: RevenueLineInput = {
                issue_date: meta.issue_date,
                status: meta.status,
                tax_rate_percent: item.taxRatePercent ?? 19,
                net: item.subtotal ?? 0,
                tax: item.taxAmount ?? 0,
            };
            lines.push(line);
            if (meta.skonto_taken) discounted.set(item.invoiceId, [...(discounted.get(item.invoiceId) ?? []), line]);
        }
    }

    for (const [invoiceId, invoiceLines] of discounted) {
        const meta = invoiceMeta.get(invoiceId)!;
        for (const part of splitSkonto(invoiceLines, meta.skonto_taken!)) {
            lines.push({
                issue_date: meta.issue_date,
                status: meta.status,
                tax_rate_percent: part.tax_rate_percent,
                net: -part.net,
                tax: -part.tax,
                ...(meta.paid_at ? { changed_on: meta.paid_at } : {}),
            });
        }
    }

    const expensesRes = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.EXPENSES,
        [Query.equal("userId", userId), Query.limit(2000)]
    );
    const expenses: ExpenseInput[] = expensesRes.documents.map((doc) => ({
        date: doc.date,
        vat_rate_percent: doc.vatRatePercent ?? 0,
        amount_net: doc.amountNet ?? 0,
        vat_amount: doc.vatAmount ?? 0,
        amount_gross: doc.amountGross ?? 0,
        category: doc.category || "other",
    }));

    return {
        ustva: computeUstva(lines, expenses, periodFor(year, part)),
        euer: computeEuer(lines, expenses, year),
    };
}
