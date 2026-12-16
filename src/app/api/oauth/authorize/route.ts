import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient, getLoggedInUser } from "@/lib/appwrite-server";
import { isMcpEnabled } from "@/lib/features";
import { rateLimit } from "@/lib/server/security";
import { getIssuer, isExpectedResource, parseAuthorizeParams, resolveClient } from "@/lib/mcp/oauth";
import { createAuthCode, parseScopes } from "@/lib/mcp/store";
import { markMcpGuest, type GuestUsersApi } from "@/lib/server/guestAccounts";

export const dynamic = "force-dynamic";

/**
 * Consent decision endpoint for /oauth/authorize. Cookie-authenticated
 * (middleware CSRF rules apply); the validated redirect target is built
 * here, server-side, from the client's registered redirect URIs only —
 * the browser is never sent to a URI taken unchecked from the request.
 */
export async function POST(request: NextRequest) {
    if (!isMcpEnabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const user = await getLoggedInUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const limit = rateLimit(`oauth:authorize:${user.$id}`, 20, 60_000);
    if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    let body: Record<string, unknown>;
    try {
        body = (await request.json()) as Record<string, unknown>;
    } catch {
        return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    // Pass the caller's response_type / PKCE method through to validation
    // instead of silently normalizing them: unsupported values (implicit
    // "token", PKCE "plain") must be rejected, not upgraded.
    const params = new URLSearchParams({
        response_type: typeof body.response_type === "string" ? body.response_type : "code",
        client_id: String(body.client_id ?? ""),
        redirect_uri: String(body.redirect_uri ?? ""),
        code_challenge: String(body.code_challenge ?? ""),
        code_challenge_method: typeof body.code_challenge_method === "string" ? body.code_challenge_method : "S256",
    });
    if (typeof body.scope === "string") params.set("scope", body.scope);
    if (typeof body.state === "string") params.set("state", body.state);
    if (typeof body.resource === "string") params.set("resource", body.resource);

    const parsed = parseAuthorizeParams(params);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { clientId, redirectUri, codeChallenge, scope, state } = parsed.value;
    if (!isExpectedResource(parsed.value.resource, getIssuer())) {
        return NextResponse.json({ error: "invalid_target" }, { status: 400 });
    }

    let databases;
    let users;
    try {
        ({ databases, users } = await createAdminClient());
    } catch {
        return NextResponse.json({ error: "server_error" }, { status: 500 });
    }

    const client = await resolveClient(databases, clientId).catch(() => null);
    if (!client || !client.redirectUris.includes(redirectUri)) {
        return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    const redirect = new URL(redirectUri);
    const issuer = getIssuer();
    if (issuer) redirect.searchParams.set("iss", issuer);
    if (state) redirect.searchParams.set("state", state);

    if (body.decision !== "allow") {
        redirect.searchParams.set("error", "access_denied");
        return NextResponse.json({ redirectTo: redirect.toString() });
    }

    // Guest trial: the 7-day retention starts with the first AI connection.
    if (!user.email) {
        await markMcpGuest(users as unknown as GuestUsersApi, user.$id).catch((error) => {
            console.error("Marking AI guest failed:", error instanceof Error ? error.message : "unknown");
        });
    }

    const code = await createAuthCode(databases, {
        userId: user.$id,
        clientId,
        redirectUri,
        codeChallenge,
        scopes: parseScopes(scope),
    });
    redirect.searchParams.set("code", code);
    return NextResponse.json({ redirectTo: redirect.toString() });
}
