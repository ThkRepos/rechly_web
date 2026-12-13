import { createAdminClient, createTeamsClients, setSessionCookie } from "@/lib/appwrite-server";
import { isAdvisorEnabled } from "@/lib/features";
import { createAppwriteDirectory } from "@/lib/server/advisorDirectory";
import { advisorJson, handleAdvisorAccept } from "@/lib/server/advisorHandlers";
import { signedInUser } from "@/lib/server/advisorHttp";
import { clientIp } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/advisor/accept { teamId, membershipId, userId, secret }
 * Accepts the invitation from the e-mail link. No session needed: the
 * secret from the e-mail is the proof. After Appwrite has verified it, the
 * invited person is signed in here, as Appwrite itself does on its own
 * domain when an invitation is accepted.
 */
export async function POST(request: Request) {
    if (!isAdvisorEnabled()) return advisorJson({ error: "not_found" }, 404);
    const body = await request.json().catch(() => null);
    let clients: Awaited<ReturnType<typeof createTeamsClients>>;
    try {
        clients = await createTeamsClients();
    } catch {
        return advisorJson({ error: "not_set_up", message: "Der Steuerberater-Zugriff ist auf diesem Server noch nicht eingerichtet." }, 503);
    }
    const { databases } = await createAdminClient();
    return handleAdvisorAccept(body, clientIp(request), {
        databases,
        directory: createAppwriteDirectory(clients),
        now: new Date(),
        currentUserId: (await signedInUser())?.id ?? null,
        signIn: async (userId) => {
            const token = await clients.admin.users.createToken(userId);
            const session = await clients.admin.account.createSession(userId, token.secret);
            await setSessionCookie(session.secret, session.expire);
        },
    });
}
