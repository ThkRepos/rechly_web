import { handleAdvisorData } from "@/lib/server/advisorHandlers";
import { advisorReadContext } from "@/lib/server/advisorHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/advisor/[ownerId]/data?type=overview|invoices|offers|expenses|inbox|clients|reports — read-only view of one client account. */
export async function GET(request: Request, { params }: { params: Promise<{ ownerId: string }> }) {
    const deps = await advisorReadContext();
    if (deps instanceof Response) return deps;
    return handleAdvisorData(request.url, (await params).ownerId, deps);
}
