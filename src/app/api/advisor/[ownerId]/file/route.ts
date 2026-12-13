import { handleAdvisorFile } from "@/lib/server/advisorHandlers";
import { advisorReadContext } from "@/lib/server/advisorHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/advisor/[ownerId]/file?kind=invoice|inbox|receipt&id=… — one document of a client account as a download. */
export async function GET(request: Request, { params }: { params: Promise<{ ownerId: string }> }) {
    const deps = await advisorReadContext();
    if (deps instanceof Response) return deps;
    return handleAdvisorFile(request.url, (await params).ownerId, deps);
}
