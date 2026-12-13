import { handleAdvisorAccept } from "@/lib/server/advisorHandlers";
import { advisorFlowContext } from "@/lib/server/advisorHttp";
import { clientIp } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/advisor/accept { token, acceptTerms?, password?, firmName? }
 * Accepts an invitation from the e-mail link: as the signed-in user (same
 * e-mail address), or by creating an account for the invited address with
 * the consent to the terms. A new account is signed in here.
 */
export async function POST(request: Request) {
    const deps = await advisorFlowContext();
    if (deps instanceof Response) return deps;
    return handleAdvisorAccept(await request.json().catch(() => null), clientIp(request), deps);
}
