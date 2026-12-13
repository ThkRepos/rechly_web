import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/appwrite-server";
import { getOptionalEnv } from "@/lib/env";
import { isAdvisorEnabled } from "@/lib/features";
import { sweepAdvisorAccess } from "@/lib/server/advisorAccess";
import { appwriteAdvisorAccounts } from "@/lib/server/advisorAccounts";
import { hasOperatorSecret } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/cron/advisor-cleanup (operator secret, once a day): deletes
 * lapsed invitations and requests and expired accesses, and accounts that
 * an invitation created and that were never given a password.
 */
export async function POST(request: NextRequest) {
    if (!hasOperatorSecret(request, getOptionalEnv("CLEANUP_API_SECRET"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdvisorEnabled()) return NextResponse.json({ removed: 0, accountsDeleted: 0, enabled: false });
    const { databases, users } = await createAdminClient();
    const result = await sweepAdvisorAccess({ databases, accounts: appwriteAdvisorAccounts(users) }, new Date());
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
