import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { isoDayOrNull } from "@/lib/invoiceStatus";
import { writeInvoiceStatus } from "@/lib/server/invoiceStatusWrite";
import { paysWithSkonto } from "@/lib/bank/autoMatch";
import { skontoFromDoc } from "@/lib/skonto";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    if (!isAppwriteId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    try {
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 },
            );
        }

        const { databases } = await createAdminClient();
        const user = await account.get();
        const body = await request.json();
        const { invoiceId } = body;

        if (!invoiceId) {
            return NextResponse.json(
                { error: "invoiceId required" },
                { status: 400 },
            );
        }
        if (!isAppwriteId(invoiceId)) {
            return NextResponse.json(
                { error: "Invoice not found" },
                { status: 404 },
            );
        }

        const tx = await databases.getDocument(
            DATABASE_ID,
            COLLECTIONS.BANK_TRANSACTIONS,
            id,
        );
        if (tx.userId !== user.$id) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }

        // Verify invoice belongs to user
        const invoice = await databases.getDocument(
            DATABASE_ID,
            COLLECTIONS.INVOICES,
            invoiceId,
        );
        if (invoice.userId !== user.$id) {
            return NextResponse.json(
                { error: "Invoice not found" },
                { status: 404 },
            );
        }

        // Update transaction as matched
        await databases.updateDocument(
            DATABASE_ID,
            COLLECTIONS.BANK_TRANSACTIONS,
            id,
            {
                status: "matched",
                matchedInvoiceId: invoiceId,
            },
        );

        // Mark invoice as paid, on the day the bank booked the money
        const bookedOn = isoDayOrNull(tx.bookingDate ?? tx.transactionDate);
        // The bank amount tells whether the customer deducted the Skonto. An invoice
        // that is already paid keeps what was recorded with its payment.
        const withSkonto = invoice.status === "paid" ? undefined : paysWithSkonto(
            { amount: Number(tx.amount) },
            {
                status: invoice.status,
                total_gross: Number(invoice.totalGross ?? 0),
                issue_date: invoice.issueDate,
                correction_type: invoice.correctionType,
                ...skontoFromDoc(invoice),
            },
        );
        if ((await writeInvoiceStatus(databases, invoice, "paid", bookedOn, withSkonto)) === undefined) {
            // a booking day the paid date does not accept (in the future): today
            await writeInvoiceStatus(databases, { ...invoice, paidAt: null }, "paid", undefined, withSkonto);
        }

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Match error:", error);
        return NextResponse.json(
            { error: "Failed to match transaction" },
            { status: 500 },
        );
    }
}
