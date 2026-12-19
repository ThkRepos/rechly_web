import { NextRequest, NextResponse } from "next/server";
import { createSessionClient, createAdminClient } from "@/lib/appwrite-server";
import { previewInvoiceNumber } from "@/lib/server/invoiceWrite";

/**
 * GET /api/invoices/next-number[?suggest=1]
 * Returns the number the next invoice will get, WITHOUT reserving it.
 * With ?suggest=1, derives the counter from existing invoice numbers
 * (useful when first configuring numbering for existing history).
 */
export async function GET(request: NextRequest) {
    try {
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
        }

        const { databases } = await createAdminClient();
        const user = await account.get();
        if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

        const suggest = request.nextUrl.searchParams.get("suggest") === "1";
        return NextResponse.json(await previewInvoiceNumber(databases, user.$id, { suggest }));
    } catch (error) {
        console.error("Error computing next invoice number:", error);
        return NextResponse.json({ error: "Failed to compute invoice number" }, { status: 500 });
    }
}
