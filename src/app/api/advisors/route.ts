import { Query } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID, createAdminClient } from "@/lib/appwrite-server";
import { ADVISOR_INVITE_TTL_DAYS, ADVISOR_MAX_PER_OWNER, ADVISOR_REQUEST_TTL_DAYS, inviteAdvisor, listAdvisors } from "@/lib/server/advisorAccess";
import { advisorErrorResponse, advisorJson } from "@/lib/server/advisorHandlers";
import { advisorOwnerContext } from "@/lib/server/advisorHttp";
import { rateLimit } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/advisors — accesses, open invitations and incoming requests of the signed-in user. */
export async function GET() {
    const context = await advisorOwnerContext();
    if (context instanceof Response) return context;
    try {
        return advisorJson({
            advisers: await listAdvisors(context.deps, context.user.id, new Date()),
            inviteTtlDays: ADVISOR_INVITE_TTL_DAYS,
            requestTtlDays: ADVISOR_REQUEST_TTL_DAYS,
            max: ADVISOR_MAX_PER_OWNER,
        });
    } catch (error) {
        return advisorErrorResponse(error);
    }
}

/** POST /api/advisors { email, accessUntil? } — invite a tax adviser with read-only access. No account is created here. */
export async function POST(request: Request) {
    const context = await advisorOwnerContext();
    if (context instanceof Response) return context;
    // Each invitation sends an e-mail.
    const limit = rateLimit(`advisor-invite:${context.user.id}`, 10, 60 * 60_000);
    if (!limit.ok) {
        return advisorJson({ error: "rate_limited", message: "Zu viele Einladungen in kurzer Zeit. Bitte später erneut versuchen." }, 429, {
            "Retry-After": String(limit.retryAfterSec ?? 60),
        });
    }
    try {
        const body = (await request.json().catch(() => null)) as { email?: unknown; accessUntil?: unknown } | null;
        const { databases } = await createAdminClient();
        const company = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [Query.equal("userId", context.user.id), Query.limit(1)]);
        const companyName = typeof company.documents[0]?.name === "string" ? company.documents[0].name.trim() : "";
        const adviser = await inviteAdvisor(
            context.deps,
            { id: context.user.id, email: context.user.email, label: companyName || context.user.name || "Ein Rechly-Konto" },
            { email: body?.email, accessUntil: body?.accessUntil },
            new Date(),
        );
        return advisorJson({ adviser }, 201);
    } catch (error) {
        return advisorErrorResponse(error);
    }
}
