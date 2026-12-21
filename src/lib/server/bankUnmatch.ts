import { Query, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { isoDayOrNull } from "@/lib/invoiceStatus";
import { findOwnDocument } from "@/lib/server/idempotency";
import { writeInvoiceStatus } from "@/lib/server/invoiceStatusWrite";

/**
 * Takes back the assignment of a bank line to an invoice: the line is open
 * again, and the invoice goes back to "sent" when this assignment is what
 * marked it as paid (paid on the line's booking day, and no other line is
 * assigned to it). An invoice paid another way stays paid.
 *
 * Safe to repeat: a line that is already open answers "done" again.
 */
export async function unmatchTransaction(
    databases: Databases,
    userId: string,
    id: string,
): Promise<"done" | "notFound" | "notMatched"> {
    const tx = await findOwnDocument(databases, COLLECTIONS.BANK_TRANSACTIONS, id, userId);
    if (!tx) return "notFound";
    if (tx.status === "unmatched") return "done";
    if (tx.status !== "matched") return "notMatched";

    const invoiceId = typeof tx.matchedInvoiceId === "string" ? tx.matchedInvoiceId : null;
    const invoice = invoiceId ? await findOwnDocument(databases, COLLECTIONS.INVOICES, invoiceId, userId) : null;
    if (invoice && invoice.status === "paid") {
        const bookedOn = isoDayOrNull(tx.bookingDate ?? tx.transactionDate);
        const paidOn = isoDayOrNull(invoice.paidAt);
        const others = await databases.listDocuments(DATABASE_ID, COLLECTIONS.BANK_TRANSACTIONS, [
            Query.equal("userId", userId),
            Query.equal("matchedInvoiceId", invoice.$id),
            Query.limit(10),
        ]);
        const otherLine = others.documents.some((d) => d.$id !== id && d.status === "matched");
        // Before the line, so a repeat after a lost connection still finds the line assigned.
        if (!otherLine && (paidOn === null || paidOn === bookedOn)) {
            await writeInvoiceStatus(databases, invoice, "sent");
        }
    }
    await databases.updateDocument(DATABASE_ID, COLLECTIONS.BANK_TRANSACTIONS, id, {
        status: "unmatched",
        matchedInvoiceId: null,
    });
    return "done";
}
