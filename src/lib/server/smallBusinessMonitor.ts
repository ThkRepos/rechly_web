import { Query, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { allDocuments } from "@/lib/server/pagination";
import {
    checkCrossing,
    evaluateSmallBusiness,
    turnoverByYear,
    type CrossingCheck,
    type SmallBusinessMonitor,
    type TurnoverInvoice,
} from "@/lib/kleinunternehmer";

type Db = Pick<Databases, "listDocuments" | "getDocument">;

/** Today's date in Germany (the limits follow German calendar years). */
export function berlinToday(now: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);
}

export interface SmallBusinessReport {
    /** False when the company does not use § 19 UStG: no monitor is shown. */
    enabled: boolean;
    monitor?: SmallBusinessMonitor;
    /** Set when `invoiceId` names a draft: would issuing it cross the cap? */
    crossing?: CrossingCheck & { year: number };
}

async function loadTurnoverInvoices(databases: Db, userId: string): Promise<Array<TurnoverInvoice & { id: string }>> {
    const docs = await allDocuments(
        (queries) => databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, queries),
        [Query.equal("userId", userId)],
    );
    return docs.map((doc) => {
        const row = doc as unknown as Record<string, unknown>;
        return {
            id: doc.$id,
            status: typeof row.status === "string" ? row.status : "draft",
            issue_date: String(row.issueDate ?? ""),
            net: Number(row.subtotal ?? 0),
        };
    });
}

/**
 * § 19 monitor for one user, from their own invoices only. With `invoiceId`
 * it also answers whether finalising that draft would cross the 100.000 €
 * cap in the invoice's own year (the draft itself is not counted twice).
 */
export async function loadSmallBusinessReport(
    databases: Db,
    userId: string,
    options: { today?: string; invoiceId?: string } = {},
): Promise<SmallBusinessReport> {
    const companies = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
        Query.equal("userId", userId),
        Query.limit(1),
    ]);
    const company = companies.documents[0] as unknown as Record<string, unknown> | undefined;
    if (!company || company.isSmallBusiness !== true) return { enabled: false };

    const today = options.today ?? berlinToday();
    const invoices = await loadTurnoverInvoices(databases, userId);
    const year = Number(today.slice(0, 4));
    const sums = turnoverByYear(invoices, year);
    const report: SmallBusinessReport = {
        enabled: true,
        monitor: evaluateSmallBusiness(sums.prior, sums.current, today),
    };

    if (options.invoiceId) {
        const invoice = invoices.find((candidate) => candidate.id === options.invoiceId);
        // Another user's invoice is simply not in the list.
        if (invoice && invoice.status === "draft") {
            const invoiceYear = Number(invoice.issue_date.slice(0, 4)) || year;
            const others = invoices.filter((candidate) => candidate.id !== invoice.id);
            const before = turnoverByYear(others, invoiceYear).current;
            report.crossing = { ...checkCrossing(before, invoice.net), year: invoiceYear };
        }
    }
    return report;
}
