import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed links that let a guest (trial) user keep their data by turning
 * the trial into a normal account. A link carries the userId and an
 * expiry (30 minutes). It needs no storage to be single-use: once the
 * user has an email, the convert endpoint refuses it.
 */

export const ACCOUNT_LINK_TTL_MS = 30 * 60_000;

interface AccountLinkPayload {
    u: string; // userId
    e: number; // expiry epoch ms
}

function signingKey(secret: string): Buffer {
    return createHash("sha256").update(`rechly-account-link:${secret}`).digest();
}

export function signAccountLink(secret: string, userId: string, now = Date.now()): string {
    const payload: AccountLinkPayload = { u: userId, e: now + ACCOUNT_LINK_TTL_MS };
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = createHmac("sha256", signingKey(secret)).update(encoded).digest("base64url");
    return `${encoded}.${signature}`;
}

export function verifyAccountLink(secret: string, token: string, now = Date.now()): { userId: string } | null {
    if (typeof token !== "string" || token.length > 512) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, signature] = parts;
    const expected = createHmac("sha256", signingKey(secret)).update(encoded).digest("base64url");
    const given = Buffer.from(signature);
    const wanted = Buffer.from(expected);
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
    try {
        const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as AccountLinkPayload;
        if (typeof payload.u !== "string" || !payload.u || !Number.isFinite(payload.e) || payload.e < now) return null;
        return { userId: payload.u };
    } catch {
        return null;
    }
}

export function accountLinkUrl(issuer: string, token: string): string {
    return `${issuer}/konto-sichern?t=${encodeURIComponent(token)}`;
}
