import { NextRequest, NextResponse } from "next/server";
import {
    createSessionClient,
    createAdminClient,
} from "@/lib/appwrite-server";
import { isCollectionNotFound } from "@/lib/appwrite-errors";
import { computeUstva, computeEuer, periodFor } from "@/lib/taxReports";
import { loadTaxReport, parseTaxReportPart } from "@/lib/server/taxReportData";

/**
 * UStVA + EÜR figures for the authenticated user.
 * Query params: year (default current), part (1–12 or Q1–Q4, default
 * current quarter).
 */
export async function GET(request: NextRequest) {
    try {
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        const { databases } = await createAdminClient();
        const user = await account.get();

        const params = request.nextUrl.searchParams;
        const year =
            Number(params.get("year")) || new Date().getFullYear();
        const part = parseTaxReportPart(
            params.get("part"),
            `Q${Math.floor(new Date().getMonth() / 3) + 1}`
        );

        return NextResponse.json(
            await loadTaxReport(databases, user.$id, year, part)
        );
    } catch (error) {
        console.error("Error computing tax reports:", error);
        if (isCollectionNotFound(error)) {
            const year = new Date().getFullYear();
            const rawPart = `Q${Math.floor(new Date().getMonth() / 3) + 1}` as "Q1" | "Q2" | "Q3" | "Q4";
            return NextResponse.json({
                ustva: computeUstva([], [], periodFor(year, rawPart)),
                euer: computeEuer([], [], year),
            });
        }
        return NextResponse.json(
            { error: "Failed to compute tax reports" },
            { status: 500 }
        );
    }
}
