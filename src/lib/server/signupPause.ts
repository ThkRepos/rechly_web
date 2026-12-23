/**
 * Operator switch to pause new sign-ups (for example during maintenance). Existing users keep logging in; nothing is deleted.
 *
 * SIGNUPS_PAUSED   unset / "0"      sign-ups open (default)
 *                  "1" / "true"     no new e-mail or Google accounts, no guest -> account conversion
 *                  "all"            additionally no new guest (anonymous) trials
 * SIGNUPS_ALLOWED_EMAILS  comma-separated e-mail addresses that may still register
 *                  while paused (store / connector reviewers, test accounts).
 */
export type SignupPause = "off" | "accounts" | "all";

type Env = Record<string, string | undefined>;

export const SIGNUPS_PAUSED_MESSAGE =
    "Neue Registrierungen sind vorübergehend pausiert. Bitte versuche es in Kürze erneut oder nutze Rechly Desktop (rechly.de/desktop), das deine Daten lokal auf deinem Computer speichert.";

export function signupPauseMode(env: Env = process.env): SignupPause {
    const value = (env.SIGNUPS_PAUSED ?? "").trim().toLowerCase();
    if (value === "all") return "all";
    if (value === "1" || value === "true" || value === "accounts") return "accounts";
    return "off";
}

export function emailMayRegisterWhilePaused(email: unknown, env: Env = process.env): boolean {
    if (typeof email !== "string") return false;
    const wanted = email.trim().toLowerCase();
    if (!wanted) return false;
    return (env.SIGNUPS_ALLOWED_EMAILS ?? "")
        .split(",")
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean)
        .includes(wanted);
}

/** True when a new permanent account for this e-mail must be refused right now. */
export function accountSignupBlocked(email: unknown, env: Env = process.env): boolean {
    return signupPauseMode(env) !== "off" && !emailMayRegisterWhilePaused(email, env);
}

/** True when a new guest (anonymous) trial must be refused right now. */
export function guestSignupBlocked(env: Env = process.env): boolean {
    return signupPauseMode(env) === "all";
}

/** An OAuth user created this recently counts as a new sign-up (existing users have an older registration date). */
export const NEW_OAUTH_USER_WINDOW_MS = 3 * 60_000;

export function isFreshRegistration(registration: string | undefined, now = Date.now()): boolean {
    const at = registration ? Date.parse(registration) : NaN;
    return Number.isFinite(at) && now - at < NEW_OAUTH_USER_WINDOW_MS;
}
