import { createAdminClient, createSessionClient, setSessionCookie } from "@/lib/appwrite-server";
import { getSiteUrl } from "@/lib/env";
import { isAdvisorEnabled, isInboxEnabled } from "@/lib/features";
import { gtbSignInOnly } from "@/lib/gtb/sites";
import { ADVISOR_ONE_VISIT_HOURS, type AdvisorDeps } from "@/lib/server/advisorAccess";
import { appwriteAdvisorAccounts, resendAdvisorMailer } from "@/lib/server/advisorAccounts";
import { advisorJson, type AdvisorFlowDeps, type AdvisorReadDeps } from "@/lib/server/advisorHandlers";

/**
 * Builds what the adviser handlers need from the request: the identity
 * always comes from the session, never from the URL or the body.
 */

export interface SignedInUser {
    id: string;
    email: string;
    name: string;
}

async function signedInUser(): Promise<SignedInUser | null> {
    try {
        const { account } = await createSessionClient();
        const user = await account.get();
        return { id: user.$id, email: user.email ?? "", name: user.name ?? "" };
    } catch {
        return null;
    }
}

/** Advisers sign in with a link or a password, so there is no way in for them next to the GTB phone. */
const available = () => isAdvisorEnabled() && !gtbSignInOnly();
const notFound = () => advisorJson({ error: "not_found" }, 404);
const notSetUp = () =>
    advisorJson({ error: "not_set_up", message: "Der Steuerberater-Zugriff ist auf diesem Server noch nicht eingerichtet." }, 503);
const unauthenticated = () => advisorJson({ error: "Not authenticated", message: "Bitte melde dich an. Deine Anmeldung ist abgelaufen oder der Zugriff wurde beendet." }, 401);

/** Server key, Appwrite Users, Resend. Null in the desktop app or without a server key. */
async function serverDeps(): Promise<(AdvisorDeps & { admin: Awaited<ReturnType<typeof createAdminClient>> }) | null> {
    if (process.env.RECHLY_DESKTOP === "1" || !process.env.APPWRITE_API_KEY) return null;
    try {
        const admin = await createAdminClient();
        return {
            admin,
            databases: admin.databases,
            accounts: appwriteAdvisorAccounts(admin.users),
            mailer: resendAdvisorMailer(),
            siteUrl: getSiteUrl().replace(/\/+$/, ""),
        };
    } catch {
        return null;
    }
}

/**
 * Start a session for `userId` with the server key and set the cookie.
 * With `oneVisit` the cookie lasts ADVISOR_ONE_VISIT_HOURS: an account
 * without a password is meant for this visit only.
 */
function signInWith(admin: Awaited<ReturnType<typeof createAdminClient>>) {
    return async (userId: string, oneVisit: boolean) => {
        const token = await admin.users.createToken(userId);
        const session = await admin.account.createSession(userId, token.secret);
        const sessionEnd = Date.parse(session.expire);
        const visitEnd = Date.now() + ADVISOR_ONE_VISIT_HOURS * 60 * 60 * 1000;
        const end = oneVisit && (!Number.isFinite(sessionEnd) || visitEnd < sessionEnd) ? new Date(visitEnd).toISOString() : session.expire;
        await setSessionCookie(session.secret, end);
    };
}

/** Owner routes: manage the own advisers. */
export async function advisorOwnerContext(): Promise<{ user: SignedInUser; deps: AdvisorDeps } | Response> {
    if (!available()) return notFound();
    const user = await signedInUser();
    if (!user) return unauthenticated();
    const deps = await serverDeps();
    if (!deps) return notSetUp();
    return { user, deps };
}

/** Adviser routes: read another account. The handlers check the access. */
export async function advisorReadContext(): Promise<AdvisorReadDeps | Response> {
    if (!available()) return notFound();
    const user = await signedInUser();
    if (!user) return unauthenticated();
    const deps = await serverDeps();
    if (!deps) return notSetUp();
    return {
        advisorUserId: user.id,
        databases: deps.databases,
        storage: deps.admin.storage,
        accounts: deps.accounts,
        now: new Date(),
        inboxEnabled: isInboxEnabled(),
    };
}

/** Invitation, accept and request routes: a session is optional here (the handlers decide). */
export async function advisorFlowContext(): Promise<AdvisorFlowDeps | Response> {
    if (!available()) return notFound();
    const deps = await serverDeps();
    if (!deps) return notSetUp();
    return { ...deps, now: new Date(), signedIn: await signedInUser(), signIn: signInWith(deps.admin) };
}

export { signedInUser };
