import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Confirmation codes for changes that need the user's yes (invoice status,
 * company data). The preview call returns a code bound to the user, the
 * exact change and a short lifetime; the change is only applied when that
 * code comes back. An assistant that skips the preview has no code, so the
 * rule no longer depends on the assistant following its instructions.
 *
 * Stateless: the code is an HMAC, nothing is stored.
 */

export const CONFIRMATION_TTL_MINUTES = 15;

const key = (secret: string): Buffer => createHash("sha256").update(`rechly-mcp-confirm:${secret}`).digest();

const signature = (secret: string, parts: ReadonlyArray<string>, expiresAt: number): string =>
    createHmac("sha256", key(secret)).update([...parts, String(expiresAt)].join("\n")).digest("base64url").slice(0, 22);

export function confirmationCode(secret: string, parts: ReadonlyArray<string>, now = Date.now()): string {
    const expiresAt = now + CONFIRMATION_TTL_MINUTES * 60_000;
    return `${expiresAt.toString(36)}.${signature(secret, parts, expiresAt)}`;
}

export function verifyConfirmationCode(secret: string, parts: ReadonlyArray<string>, code: unknown, now = Date.now()): boolean {
    if (typeof code !== "string") return false;
    const [expiry, given, ...rest] = code.trim().split(".");
    if (!expiry || !given || rest.length > 0) return false;
    const expiresAt = Number.parseInt(expiry, 36);
    if (!Number.isSafeInteger(expiresAt) || expiresAt < now) return false;
    const expected = Buffer.from(signature(secret, parts, expiresAt));
    const actual = Buffer.from(given);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
}
