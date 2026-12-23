import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { EmailMessage } from "@/lib/termine/notify";

/**
 * "Tell me when sign-ups are open again" list for the sign-up pause.
 * Double opt-in: the address is stored only after the link in the
 * confirmation e-mail was opened. The links are signed (HMAC), so no
 * pending rows are kept for unconfirmed addresses.
 */
export const WAITLIST_COLLECTION = "signup_waitlist";

export type WaitlistPurpose = "confirm" | "unsubscribe";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CONFIRM_TTL_MS = 48 * 60 * 60_000;
export const UNSUBSCRIBE_TTL_MS = 2 * 365 * 24 * 60 * 60_000;

export function normalizeWaitlistEmail(raw: unknown): string | null {
    if (typeof raw !== "string") return null;
    const email = raw.trim().toLowerCase();
    return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

/** Stable document id: one row per address, no unique index needed. */
export function waitlistDocumentId(email: string): string {
    return createHash("sha256").update(email).digest("hex").slice(0, 32);
}

function sign(secret: string, body: string): string {
    return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signWaitlistToken(secret: string, purpose: WaitlistPurpose, email: string, expiresAtMs: number): string {
    const body = Buffer.from(JSON.stringify({ p: purpose, e: email, x: expiresAtMs })).toString("base64url");
    return `${body}.${sign(secret, body)}`;
}

/** Returns the e-mail address when the token is genuine, for this purpose and not expired. */
export function verifyWaitlistToken(secret: string, purpose: WaitlistPurpose, token: unknown, now = Date.now()): string | null {
    if (typeof token !== "string" || token.length > 600) return null;
    const [body, mac, extra] = token.split(".");
    if (!body || !mac || extra !== undefined) return null;
    const expected = Buffer.from(sign(secret, body));
    const given = Buffer.from(mac);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
        const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { p?: unknown; e?: unknown; x?: unknown };
        if (data.p !== purpose || typeof data.x !== "number" || data.x < now) return null;
        return normalizeWaitlistEmail(data.e);
    } catch {
        return null;
    }
}

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function waitlistConfirmationEmail(to: string, confirmUrl: string): EmailMessage {
    const text = [
        "Hallo,",
        "",
        "du hast dich auf rechly.de dafür angemeldet, per E-Mail informiert zu werden, sobald neue Registrierungen wieder möglich sind.",
        "Bitte bestätige deine E-Mail-Adresse mit diesem Link:",
        confirmUrl,
        "",
        "Der Link ist 48 Stunden gültig. Wenn du dich nicht angemeldet hast, ignoriere diese E-Mail einfach; dann wird nichts gespeichert.",
        "",
        "Bis dahin kannst du Rechly Desktop nutzen: https://rechly.de/desktop",
        "",
        "Rechly",
    ].join("\n");
    return {
        to,
        subject: "Bitte bestätige deine E-Mail-Adresse",
        text,
        html: `<p>Hallo,</p><p>du hast dich auf rechly.de dafür angemeldet, per E-Mail informiert zu werden, sobald neue Registrierungen wieder möglich sind. Bitte bestätige deine E-Mail-Adresse:</p><p><a href="${esc(confirmUrl)}">E-Mail-Adresse bestätigen</a></p><p>Der Link ist 48 Stunden gültig. Wenn du dich nicht angemeldet hast, ignoriere diese E-Mail einfach; dann wird nichts gespeichert.</p><p>Bis dahin kannst du <a href="https://rechly.de/desktop">Rechly Desktop</a> nutzen.</p><p>Rechly</p>`,
    };
}

/** The single message sent when sign-ups are open again (sent by the operator script). */
export function waitlistOpenEmail(to: string, unsubscribeUrl: string): EmailMessage {
    const text = [
        "Hallo,",
        "",
        "neue Registrierungen auf rechly.de sind wieder möglich: https://rechly.de/register",
        "",
        "Das war die einmalige Benachrichtigung, um die du gebeten hast. Du bekommst dazu keine weiteren E-Mails.",
        `Falls du nichts mehr von uns lesen möchtest, kannst du deine Adresse hier löschen: ${unsubscribeUrl}`,
        "",
        "Rechly",
    ].join("\n");
    return {
        to,
        subject: "Registrierungen bei Rechly sind wieder möglich",
        text,
        html: `<p>Hallo,</p><p>neue Registrierungen auf rechly.de sind wieder möglich: <a href="https://rechly.de/register">rechly.de/register</a></p><p>Das war die einmalige Benachrichtigung, um die du gebeten hast. Du bekommst dazu keine weiteren E-Mails.</p><p>Falls du nichts mehr von uns lesen möchtest, kannst du <a href="${esc(unsubscribeUrl)}">deine Adresse löschen</a>.</p><p>Rechly</p>`,
    };
}
