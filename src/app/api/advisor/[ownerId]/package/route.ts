import { handleAdvisorPackage } from "@/lib/server/advisorHandlers";
import { advisorReadContext } from "@/lib/server/advisorHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/advisor/[ownerId]/package?from=&to= — the Steuerberater-Paket of a client account. */
export async function GET(request: Request, { params }: { params: Promise<{ ownerId: string }> }) {
    const deps = await advisorReadContext();
    if (deps instanceof Response) return deps;
    return handleAdvisorPackage(request.url, (await params).ownerId, deps);
}
