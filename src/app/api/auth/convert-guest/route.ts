import { NextRequest, NextResponse } from "next/server";
import { otherSignInClosed } from "@/lib/server/gtbSignIn";
import { createAdminClient, getLoggedInUser } from "@/lib/appwrite-server";
import { getFileSigningSecret } from "@/lib/mcp/fileLinks";
import { verifyAccountLink } from "@/lib/mcp/accountLinks";
import { convertGuest, CONVERT_ERRORS, type GuestUsersApi } from "@/lib/server/guestAccounts";
import { accountSignupBlocked, SIGNUPS_PAUSED_MESSAGE } from "@/lib/server/signupPause";
import { AUTH_LIMITS, clientIp, rateLimit } from "@/lib/server/security";
import { setSessionCookieOn, startSessionWithVerification } from "@/lib/server/sessionStart";

/**
 * POST /api/auth/convert-guest
 * Turns a guest (trial) account into a normal free account, keeping the
 * same user id and so all its data and AI connections. The guest is
 * identified either by a signed link from the get_signup_link MCP tool
 * (`token`) or by the guest session in this browser.
 */
export async function POST(request: NextRequest) {
    const closed = otherSignInClosed();
    if (closed) return closed;
    const limit = rateLimit(`auth:convert:${clientIp(request)}`, AUTH_LIMITS.register.max, AUTH_LIMITS.register.windowMs);
    if (!limit.ok) {
        return NextResponse.json(
            { error: "Zu viele Versuche. Bitte eine Minute warten." },
            { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 60) } },
        );
    }

    let body: Record<string, unknown>;
    try {
        body = (await request.json()) as Record<string, unknown>;
    } catch {
        return NextResponse.json({ error: CONVERT_ERRORS.invalid }, { status: 400 });
    }

    // Turning a guest into a permanent account is a new registration.
    if (accountSignupBlocked(body.email)) {
        return NextResponse.json(
            { error: SIGNUPS_PAUSED_MESSAGE, code: "signups_paused" },
            { status: 503, headers: { "Retry-After": "3600" } },
        );
    }

    let userId: string | null = null;
    if (typeof body.token === "string" && body.token) {
        const secret = getFileSigningSecret();
        userId = secret ? verifyAccountLink(secret, body.token)?.userId ?? null : null;
        if (!userId) {
            return NextResponse.json(
                { error: "Dieser Link ist abgelaufen oder ungültig. Bitte im Chat einen neuen Link anfordern." },
                { status: 400 },
            );
        }
    } else {
        const current = await getLoggedInUser();
        if (!current || current.email) {
            return NextResponse.json({ error: CONVERT_ERRORS.notGuest }, { status: 409 });
        }
        userId = current.$id;
    }

    try {
        const { users } = await createAdminClient();
        const result = await convertGuest(users as unknown as GuestUsersApi, userId, body);
        if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

        const { secret, maxAge } = await startSessionWithVerification(result.email, String(body.password));
        const response = NextResponse.json({ success: true });
        setSessionCookieOn(response, secret, maxAge);
        return response;
    } catch (error) {
        console.error("Guest conversion failed:", error instanceof Error ? error.message : "unknown");
        return NextResponse.json({ error: CONVERT_ERRORS.failed }, { status: 500 });
    }
}
