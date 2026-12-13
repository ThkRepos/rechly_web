import { buildAttachmentDisposition } from "@/lib/eRechnung/disposition";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { NextRequest, NextResponse } from "next/server";
import { createSessionClient, createAdminClient } from "@/lib/appwrite-server";
import { generateInvoicePdf, InvoicePdfError } from "@/lib/server/invoicePdf";

export async function GET(
    _request: NextRequest,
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

        const { buffer, invoiceNumber } = await generateInvoicePdf(databases, user.$id, id);

        return new Response(new Uint8Array(buffer), {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": buildAttachmentDisposition(
                    "zugferd",
                    invoiceNumber,
                    "pdf",
                ),
            },
        });
    } catch (error) {
        if (error instanceof InvoicePdfError) {
            return NextResponse.json(
                error.errors ? { error: error.message, errors: error.errors } : { error: error.message },
                { status: error.status },
            );
        }
        console.error("ZUGFeRD error:", error);
        const msg =
            error instanceof Error
                ? error.message
                : "Failed to generate ZUGFeRD PDF";
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
