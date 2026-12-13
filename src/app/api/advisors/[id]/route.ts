import { approveRequest, revokeAdvisor, setAccessUntil } from "@/lib/server/advisorAccess";
import { advisorErrorResponse, advisorJson } from "@/lib/server/advisorHandlers";
import { advisorOwnerContext } from "@/lib/server/advisorHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** DELETE /api/advisors/[id] — end an access, withdraw an invitation or decline a request. */
export async function DELETE(_request: Request, { params }: Params) {
    const context = await advisorOwnerContext();
    if (context instanceof Response) return context;
    try {
        await revokeAdvisor(context.deps, context.user.id, (await params).id);
        return advisorJson({ ok: true });
    } catch (error) {
        return advisorErrorResponse(error);
    }
}

/** PATCH /api/advisors/[id] { approve: true, accessUntil? } | { accessUntil } — approve a request or change the end date. */
export async function PATCH(request: Request, { params }: Params) {
    const context = await advisorOwnerContext();
    if (context instanceof Response) return context;
    try {
        const body = ((await request.json().catch(() => null)) ?? {}) as { approve?: unknown; accessUntil?: unknown };
        const id = (await params).id;
        const adviser =
            body.approve === true
                ? await approveRequest(context.deps, context.user.id, id, body.accessUntil, new Date())
                : await setAccessUntil(context.deps, context.user.id, id, body.accessUntil, new Date());
        return advisorJson({ adviser });
    } catch (error) {
        return advisorErrorResponse(error);
    }
}
