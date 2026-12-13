import { handleInvitationInfo } from "@/lib/server/advisorHandlers";
import { advisorFlowContext } from "@/lib/server/advisorHttp";
import { clientIp } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/advisor/invitation?token= — who invites, for which address, and what the page should offer. */
export async function GET(request: Request) {
    const deps = await advisorFlowContext();
    if (deps instanceof Response) return deps;
    return handleInvitationInfo(request.url, clientIp(request), deps);
}
