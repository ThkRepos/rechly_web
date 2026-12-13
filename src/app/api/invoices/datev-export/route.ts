import { NextRequest, NextResponse } from "next/server";
import {
    createSessionClient,
    createAdminClient,
} from "@/lib/appwrite-server";
import { loadDatevExport } from "@/lib/server/datevExportData";

export async function POST(request: NextRequest) {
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

        const { startDate, endDate, statuses, chartOfAccounts } = body;

        if (!startDate || !endDate) {
            return NextResponse.json(
                { error: "startDate and endDate required" },
                { status: 400 },
            );
        }

        const { csv } = await loadDatevExport(databases, user.$id, {
            startDate,
            endDate,
            statuses,
            chartOfAccounts,
        });

        const filename = `datev-buchungsstapel-${startDate}-${endDate}.csv`;

        return new Response(csv, {
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="${filename}"`,
            },
        });
    } catch (error) {
        console.error("DATEV export error:", error);
        return NextResponse.json(
            { error: "Failed to generate DATEV export" },
            { status: 500 },
        );
    }
}
