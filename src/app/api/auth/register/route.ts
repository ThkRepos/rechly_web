import { NextRequest, NextResponse } from "next/server";
import { companySite } from "@/lib/gtb/sites";
import { createAdminClient } from "@/lib/appwrite-server";
import { setSessionCookieOn, startSessionWithVerification } from "@/lib/server/sessionStart";
import { AUTH_LIMITS, clientIp, rateLimit } from "@/lib/server/security";
import { accountSignupBlocked, SIGNUPS_PAUSED_MESSAGE } from "@/lib/server/signupPause";
import { ID } from "node-appwrite";

export async function POST(request: NextRequest) {
    try {
        // The address of a company opens only its own account.
        if (companySite(request)) return NextResponse.json({ error: "Not available at this address" }, { status: 403 });
        const ip = clientIp(request);
        const limit = rateLimit(
            `auth:register:${ip}`,
            AUTH_LIMITS.register.max,
            AUTH_LIMITS.register.windowMs
        );
        if (!limit.ok) {
            return NextResponse.json(
                { error: "Too many attempts. Please wait a minute and try again." },
                { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 60) } }
            );
        }

        const { email, password, name } = await request.json();

        if (!email || !password || !name) {
            return NextResponse.json(
                { error: "Email, password, and name are required" },
                { status: 400 }
            );
        }

        if (accountSignupBlocked(email)) {
            return NextResponse.json(
                { error: SIGNUPS_PAUSED_MESSAGE, code: "signups_paused" },
                { status: 503, headers: { "Retry-After": "3600" } }
            );
        }

        const { account } = await createAdminClient();

        // Create user account
        await account.create(ID.unique(), email, password, name);

        // Create session for the new user
        const { secret, maxAge } = await startSessionWithVerification(email, password);

        const response = NextResponse.json({ success: true });
        setSessionCookieOn(response, secret, maxAge);

        return response;
    } catch (error) {
        console.error("Registration error:", error);
        // Map only well-known, safe cases; never echo raw backend messages.
        const code = (error as { code?: number })?.code;
        const type = (error as { type?: string })?.type;
        if (code === 409 || type === "user_already_exists" || type === "email_already_exists") {
            return NextResponse.json(
                { error: "An account with this email already exists." },
                { status: 409 }
            );
        }
        if (type?.includes("password")) {
            return NextResponse.json(
                { error: "Password does not meet the requirements. Use at least 8 characters." },
                { status: 400 }
            );
        }
        return NextResponse.json(
            { error: "Registration failed. Please check your details and try again." },
            { status: 400 }
        );
    }
}
