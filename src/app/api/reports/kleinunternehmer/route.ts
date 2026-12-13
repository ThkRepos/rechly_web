import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createSessionClient } from "@/lib/appwrite-server";
import { loadSmallBusinessReport } from "@/lib/server/smallBusinessMonitor";

/**
 * GET /api/reports/kleinunternehmer[?invoiceId=…]
 * § 19 UStG monitor for the signed-in user: previous-year and current-year
 * turnover against the 25.000 € / 100.000 € limits, and (with invoiceId)
 * whether finalising that draft would cross the 100.000 € cap.
 */
export async function GET(request: NextRequest) {
    let userId: string;
    try {
        const { account } = await createSessionClient();
        userId = (await account.get()).$id;
    } catch {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    try {
        const { databases } = await createAdminClient();
        const invoiceId = request.nextUrl.searchParams.get("invoiceId")?.slice(0, 64) || undefined;
        return NextResponse.json(await loadSmallBusinessReport(databases, userId, { invoiceId }), {
            headers: { "Cache-Control": "private, no-store" },
        });
    } catch (error) {
        console.error("Kleinunternehmer monitor error:", error);
        return NextResponse.json({ error: "Der Kleinunternehmer-Monitor konnte nicht geladen werden." }, { status: 500 });
    }
}
