import { createAdminClient, createSessionClient, createTeamsClients } from "@/lib/appwrite-server";
import { isAdvisorEnabled, isInboxEnabled } from "@/lib/features";
import { type AdvisorDeps } from "@/lib/server/advisorAccess";
import { createAppwriteDirectory } from "@/lib/server/advisorDirectory";
import { advisorJson, type AdvisorReadDeps } from "@/lib/server/advisorHandlers";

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

const notFound = () => advisorJson({ error: "not_found" }, 404);
const notSetUp = () =>
    advisorJson({ error: "not_set_up", message: "Der Steuerberater-Zugriff ist auf diesem Server noch nicht eingerichtet." }, 503);

/** Appwrite Teams behind the adviser role; null where they are not available (no server key). */
async function directory() {
    try {
        return createAppwriteDirectory(await createTeamsClients());
    } catch {
        return null;
    }
}
const unauthenticated = () => advisorJson({ error: "Not authenticated" }, 401);

/** Owner routes: manage the own advisers. */
export async function advisorOwnerContext(): Promise<{ user: SignedInUser; deps: AdvisorDeps } | Response> {
    if (!isAdvisorEnabled()) return notFound();
    const user = await signedInUser();
    if (!user) return unauthenticated();
    const teams = await directory();
    if (!teams) return notSetUp();
    const { databases } = await createAdminClient();
    return { user, deps: { databases, directory: teams } };
}

/** Adviser routes: read another account. The handlers check the access. */
export async function advisorReadContext(): Promise<AdvisorReadDeps | Response> {
    if (!isAdvisorEnabled()) return notFound();
    const user = await signedInUser();
    if (!user) return unauthenticated();
    const teams = await directory();
    if (!teams) return notSetUp();
    const { databases, storage } = await createAdminClient();
    return {
        advisorUserId: user.id,
        databases,
        storage,
        directory: teams,
        now: new Date(),
        inboxEnabled: isInboxEnabled(),
    };
}

export { signedInUser };
