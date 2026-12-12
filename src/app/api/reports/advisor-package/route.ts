import { createAdminClient, createSessionClient } from "@/lib/appwrite-server";
import { isInboxEnabled } from "@/lib/features";
import { advisorJson, handleOwnerPackage } from "@/lib/server/advisorHandlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/reports/advisor-package?from=YYYY-MM-DD&to=YYYY-MM-DD
 * The signed-in user's own Steuerberater-Paket (ZIP) for the period.
 */
export async function GET(request: Request) {
    let userId: string;
    try {
        const { account } = await createSessionClient();
        userId = (await account.get()).$id;
    } catch {
        return advisorJson({ error: "Not authenticated" }, 401);
    }
    const { databases, storage } = await createAdminClient();
    return handleOwnerPackage(request.url, { userId, databases, storage, now: new Date(), inboxEnabled: isInboxEnabled() });
}
