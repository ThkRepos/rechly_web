/**
 * Guest (trial) accounts created from the AI connect page, and turning
 * them into normal free accounts without losing data: the Appwrite user
 * keeps its id, it only gains name, email and password.
 */

export interface GuestUsersApi {
    get(userId: string): Promise<{ $id: string; email: string; prefs: Record<string, unknown> }>;
    updateEmail(userId: string, email: string): Promise<unknown>;
    updatePassword(userId: string, password: string): Promise<unknown>;
    updateName(userId: string, name: string): Promise<unknown>;
    updatePrefs(userId: string, prefs: Record<string, unknown>): Promise<unknown>;
}

export type ConvertResult =
    | { ok: true; email: string }
    | { ok: false; status: number; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CONVERT_ERRORS = {
    invalid: "Bitte Name, eine gültige E-Mail-Adresse und ein Passwort mit mindestens 8 Zeichen angeben.",
    notGuest: "Dieses Konto ist bereits gesichert. Bitte mit E-Mail und Passwort anmelden.",
    emailTaken: "Für diese E-Mail-Adresse gibt es schon ein Rechly-Konto. Bitte dort anmelden; die Testdaten werden nicht zusammengeführt.",
    password: "Das Passwort erfüllt die Anforderungen nicht. Bitte mindestens 8 Zeichen verwenden.",
    failed: "Das Konto konnte nicht gesichert werden. Bitte erneut versuchen.",
} as const;

/** Remember when a guest first connected an AI app (retention counts from here). */
export async function markMcpGuest(users: GuestUsersApi, userId: string, now = new Date()): Promise<void> {
    const user = await users.get(userId);
    if (user.email) return;
    if (typeof user.prefs?.mcpGuestSince === "string") return;
    await users.updatePrefs(userId, { ...(user.prefs ?? {}), mcpGuestSince: now.toISOString() });
}

export async function convertGuest(
    users: GuestUsersApi,
    userId: string,
    input: { name?: unknown; email?: unknown; password?: unknown },
): Promise<ConvertResult> {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    if (!name || name.length > 128 || !EMAIL_RE.test(email) || email.length > 254 || password.length < 8 || password.length > 256) {
        return { ok: false, status: 400, error: CONVERT_ERRORS.invalid };
    }

    let user;
    try {
        user = await users.get(userId);
    } catch {
        return { ok: false, status: 404, error: CONVERT_ERRORS.notGuest };
    }
    if (user.email) return { ok: false, status: 409, error: CONVERT_ERRORS.notGuest };

    // Email first: if it is taken nothing has changed yet.
    try {
        await users.updateEmail(userId, email);
    } catch (error) {
        const code = (error as { code?: number })?.code;
        if (code === 409) return { ok: false, status: 409, error: CONVERT_ERRORS.emailTaken };
        return { ok: false, status: 400, error: CONVERT_ERRORS.failed };
    }
    try {
        await users.updatePassword(userId, password);
    } catch (error) {
        const type = (error as { type?: string })?.type ?? "";
        return { ok: false, status: 400, error: type.includes("password") ? CONVERT_ERRORS.password : CONVERT_ERRORS.failed };
    }
    await users.updateName(userId, name).catch(() => undefined);
    const prefs = { ...(user.prefs ?? {}) };
    delete prefs.mcpGuestSince;
    await users.updatePrefs(userId, prefs).catch(() => undefined);
    return { ok: true, email };
}
