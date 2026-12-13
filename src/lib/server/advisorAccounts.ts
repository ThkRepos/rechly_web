import { AppwriteException, ID, Query, type Users } from "node-appwrite";
import type { AdvisorAccount, AdvisorAccounts, AdvisorMailer } from "@/lib/server/advisorAccess";
import { resendSender } from "@/lib/termine/notify";

/**
 * AdvisorAccounts on top of Appwrite Users (server key). Not exercised by
 * the automated tests, which use an in-memory version; see
 * docs/STEUERBERATER.md for the manual check on a real instance.
 */

type AppwriteUser = Awaited<ReturnType<Users["get"]>>;

const PREF_ADVISOR_ONLY = "advisorOnly";

function toAccount(user: AppwriteUser): AdvisorAccount {
    const prefs = (user.prefs ?? {}) as Record<string, unknown>;
    return {
        id: user.$id,
        email: user.email ?? "",
        name: user.name ?? "",
        // Appwrite records passwordUpdate when a password is set; the hash only comes with server reads.
        hasPassword: Boolean(user.passwordUpdate) || Boolean(user.password),
        advisorOnly: prefs[PREF_ADVISOR_ONLY] === true,
    };
}

const missing = (error: unknown) => error instanceof AppwriteException && error.code === 404;

export function appwriteAdvisorAccounts(users: Users): AdvisorAccounts {
    return {
        async findByEmail(email) {
            const result = await users.list([Query.equal("email", email), Query.limit(1)]);
            const user = result.users[0];
            return user && user.email.toLowerCase() === email ? toAccount(user) : null;
        },
        async get(userId) {
            try {
                return toAccount(await users.get(userId));
            } catch (error) {
                if (missing(error)) return null;
                throw error;
            }
        },
        async create(email, password, name) {
            const user = await users.create(ID.unique(), email, undefined, password ?? undefined, name || undefined);
            try {
                // The invitation link went to this address, which proves it.
                await users.updateEmailVerification(user.$id, true);
                await users.updatePrefs(user.$id, { [PREF_ADVISOR_ONLY]: true });
            } catch (error) {
                await users.delete(user.$id).catch(() => undefined);
                throw error;
            }
            return { id: user.$id, email: user.email, name: user.name ?? "", hasPassword: password !== null, advisorOnly: true };
        },
        async setPassword(userId, password) {
            await users.updatePassword(userId, password);
        },
        async setAdvisorOnly(userId, advisorOnly) {
            // Merge: prefs also hold other settings (for example the encrypted AI key).
            const user = await users.get(userId);
            await users.updatePrefs(userId, { ...((user.prefs ?? {}) as Record<string, unknown>), [PREF_ADVISOR_ONLY]: advisorOnly });
        },
        async remove(userId) {
            try {
                await users.delete(userId);
            } catch (error) {
                if (!missing(error)) throw error;
            }
        },
    };
}

/** Adviser e-mails through Resend, like the booking e-mails. Without RESEND_API_KEY sending fails. */
export function resendAdvisorMailer(): AdvisorMailer {
    const sender = resendSender(
        process.env.RESEND_API_KEY,
        process.env.ADVISOR_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || "Rechly <no-reply@rechly.de>",
    );
    return { send: (message) => sender.send(message) };
}
