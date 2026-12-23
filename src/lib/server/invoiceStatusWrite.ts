import type { Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { resolvePaidDate } from "@/lib/invoiceStatus";
import { addIsoDays, berlinIsoDate } from "@/lib/localDate";
import { invoiceSkonto, skontoFromDoc } from "@/lib/skonto";
import type { InvoiceStatus } from "@/types";

/** The Skonto a stored invoice grants, or null. */
export function docSkonto(doc: Record<string, unknown>) {
    return invoiceSkonto({
        issue_date: typeof doc.issueDate === "string" ? doc.issueDate : null,
        total_gross: Number(doc.totalGross ?? 0),
        correction_type: typeof doc.correctionType === "string" ? doc.correctionType : null,
        ...skontoFromDoc(doc),
    });
}

export const NO_SKONTO_MESSAGE = "Diese Rechnung gewährt kein Skonto.";

/**
 * Sets the status of an invoice together with its paid date (`paidAt`).
 * Every place that marks an invoice as paid goes through here, so the date
 * is kept the same way: the invoice page, bank matching and the AI tools.
 *
 * Returns the stored paid date, or `undefined` when the submitted date was
 * refused (nothing is written then).
 *
 * `withSkonto` records whether the customer deducted the Skonto the invoice
 * grants: true stores the deducted amount (`skontoTaken`), false removes it, and
 * leaving it out keeps what a paid invoice already has. The amount always comes
 * from the invoice, never from the request. Check `docSkonto` before asking
 * for true: an invoice without Skonto stores nothing.
 *
 * Installations without the `paidAt` attribute (scripts/migrate-paid-date.mjs
 * not run yet) keep working: the status is saved without the date.
 */
export async function writeInvoiceStatus(
    databases: Pick<Databases, "updateDocument">,
    invoice: { $id: string; status?: unknown; paidAt?: unknown } & Record<string, unknown>,
    status: InvoiceStatus,
    requestedPaidDate?: unknown,
    withSkonto?: boolean,
): Promise<string | null | undefined> {
    const today = berlinIsoDate();
    const paidAt = resolvePaidDate({
        status,
        requested: requestedPaidDate,
        current: { status: invoice.status, paidAt: invoice.paidAt },
        today,
        latest: addIsoDays(today, 1),
    });
    if (paidAt === undefined) return undefined;
    const stored = typeof invoice.skontoTaken === "number" ? invoice.skontoTaken : null;
    const taken =
        status !== "paid" ? null
        : withSkonto === undefined ? (invoice.status === "paid" ? stored : null)
        : withSkonto ? (docSkonto(invoice)?.amount ?? null)
        : null;
    // Only written when it changes, so installations without the attribute keep working.
    const skonto = taken === stored ? {} : { skontoTaken: taken };
    try {
        await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoice.$id, { status, paidAt, ...skonto });
    } catch (error) {
        const message = (error as { message?: string })?.message || "";
        if (!message.includes("Unknown attribute")) throw error;
        await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoice.$id, { status, ...skonto });
        return null;
    }
    return paidAt;
}
