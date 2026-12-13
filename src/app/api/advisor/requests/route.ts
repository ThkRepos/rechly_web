import { handleAdvisorRequest } from "@/lib/server/advisorHandlers";
import { advisorFlowContext } from "@/lib/server/advisorHttp";
import { clientIp } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/advisor/requests { email, firmName? } — ask a Rechly user for read access. Same answer whether the address has an account or not. */
export async function POST(request: Request) {
    const deps = await advisorFlowContext();
    if (deps instanceof Response) return deps;
    return handleAdvisorRequest(await request.json().catch(() => null), clientIp(request), deps);
}
