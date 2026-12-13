import { advisorJson, handleAdvisorAccount } from "@/lib/server/advisorHandlers";
import { advisorFlowContext } from "@/lib/server/advisorHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/advisor/account { password } | { advisorOnly: false } — keep the access with a password, or use Rechly for the own bookkeeping too. */
export async function POST(request: Request) {
    const deps = await advisorFlowContext();
    if (deps instanceof Response) return deps;
    if (!deps.signedIn) return advisorJson({ error: "Not authenticated", message: "Bitte melde dich an." }, 401);
    return handleAdvisorAccount(await request.json().catch(() => null), { accounts: deps.accounts, userId: deps.signedIn.id, signIn: deps.signIn });
}
