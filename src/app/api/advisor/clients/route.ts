import { handleAdvisorClients } from "@/lib/server/advisorHandlers";
import { advisorReadContext } from "@/lib/server/advisorHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/advisor/clients — the accounts the signed-in user may read as a tax adviser. */
export async function GET() {
    const deps = await advisorReadContext();
    if (deps instanceof Response) return deps;
    return handleAdvisorClients(deps);
}
