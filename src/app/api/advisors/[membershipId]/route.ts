import { revokeAdvisor } from "@/lib/server/advisorAccess";
import { advisorErrorResponse, advisorJson } from "@/lib/server/advisorHandlers";
import { advisorOwnerContext } from "@/lib/server/advisorHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** DELETE /api/advisors/[membershipId] — end an adviser's access or withdraw an invitation. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ membershipId: string }> }) {
    const context = await advisorOwnerContext();
    if (context instanceof Response) return context;
    try {
        await revokeAdvisor(context.deps, context.user.id, (await params).membershipId);
        return advisorJson({ ok: true });
    } catch (error) {
        return advisorErrorResponse(error);
    }
}
