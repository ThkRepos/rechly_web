import type { Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { resolvePaidDate } from "@/lib/invoiceStatus";
import { addIsoDays, berlinIsoDate } from "@/lib/localDate";
import type { InvoiceStatus } from "@/types";

/**
 * Sets the status of an invoice together with its paid date (`paidAt`).
 * Every place that marks an invoice as paid goes through here, so the date
 * is kept the same way: the invoice page, bank matching and the AI tools.
 *
 * Returns the stored paid date, or `undefined` when the submitted date was
 * refused (nothing is written then).
 *
 * Installations without the `paidAt` attribute (scripts/migrate-paid-date.mjs
 * not run yet) keep working: the status is saved without the date.
 */
export async function writeInvoiceStatus(
    databases: Pick<Databases, "updateDocument">,
    invoice: { $id: string; status?: unknown; paidAt?: unknown },
    status: InvoiceStatus,
    requestedPaidDate?: unknown,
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
    try {
        await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoice.$id, { status, paidAt });
    } catch (error) {
        const message = (error as { message?: string })?.message || "";
        if (!message.includes("Unknown attribute")) throw error;
        await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoice.$id, { status });
        return null;
    }
    return paidAt;
}
