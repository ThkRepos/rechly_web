/**
 * Where to send the browser after a Google sign-in that started on the
 * AI connect page. Only the OAuth consent page is allowed, so this can
 * never become an open redirect.
 */
export const AUTH_NEXT_COOKIE = "rechly_auth_next";
export const AUTH_NEXT_MAX_AGE_SECONDS = 10 * 60;

const ALLOWED_PREFIX = "/oauth/authorize?";

export function safeAuthNext(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") return null;
    const value = raw;
    if (!value || value.length > 2048) return null;
    if (!value.startsWith(ALLOWED_PREFIX)) return null;
    if (value.includes("\\") || value.includes("//") || /[\u0000-\u001f]/.test(value)) return null;
    return value;
}
