import { Account, Client } from "node-appwrite";
import type { NextResponse } from "next/server";
import { createAdminClient, SESSION_COOKIE_NAME } from "@/lib/appwrite-server";
import { getAppwriteEndpoint, getAppwriteProjectId, getSiteUrl } from "@/lib/env";
import { isDesktopRuntime } from "@/lib/runtime";

const THIRTY_DAYS = 60 * 60 * 24 * 30;

/**
 * Email+password session for a freshly registered (or just converted)
 * account, plus the verification email. Shared by /api/auth/register and
 * /api/auth/convert-guest so both behave the same.
 */
export async function startSessionWithVerification(email: string, password: string): Promise<{ secret: string; maxAge: number }> {
    const { account } = await createAdminClient();
    const session = await account.createEmailPasswordSession(email, password);

    if (!isDesktopRuntime) {
        try {
            const verifyClient = new Client()
                .setEndpoint(getAppwriteEndpoint())
                .setProject(getAppwriteProjectId())
                .setSession(session.secret);
            await new Account(verifyClient).createEmailVerification({ url: `${getSiteUrl()}/verify` });
        } catch (verifyError) {
            console.error("Verification email failed:", verifyError);
        }
    }

    const sessionExpiry = session.expire
        ? Math.floor((new Date(session.expire).getTime() - Date.now()) / 1000)
        : THIRTY_DAYS;
    return { secret: session.secret, maxAge: Math.max(0, Math.min(THIRTY_DAYS, sessionExpiry)) };
}

export function setSessionCookieOn(response: NextResponse, secret: string, maxAge: number): void {
    response.cookies.set(SESSION_COOKIE_NAME, secret, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge,
    });
}
