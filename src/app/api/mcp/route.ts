import { NextResponse, type NextRequest } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createAdminClient } from "@/lib/appwrite-server";
import { isMcpEnabled } from "@/lib/features";
import { clientIp, rateLimit } from "@/lib/server/security";
import { getIssuer, getMcpResourceUrl, wwwAuthenticateHeader } from "@/lib/mcp/oauth";
import { resolveBearerToken } from "@/lib/mcp/store";
import { guestDeletionDate } from "@/lib/mcp/guest";
import { createMcpServer } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

/**
 * MCP endpoint for ChatGPT / Claude / Grok custom connectors.
 *
 * Stateless Streamable HTTP: every request must carry a bearer credential —
 * either an OAuth access token ("Login with Rechly") or a personal MCP
 * token from dashboard settings. The credential is resolved to a Rechly
 * user before the protocol handler runs, and the identity travels to the
 * tools as authInfo; tools refuse to run without it.
 */
async function handle(request: NextRequest): Promise<Response> {
    if (!isMcpEnabled()) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const ipLimit = rateLimit(`mcp:ip:${clientIp(request)}`, 120, 60_000);
    if (!ipLimit.ok) {
        return NextResponse.json(
            { error: "Too many requests" },
            { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec ?? 60) } },
        );
    }

    const issuer = getIssuer();
    const unauthorized = () => new Response(JSON.stringify({
        jsonrpc: "2.0",
        error: { code: -32001, message: "Unauthorized: connect your Rechly account first." },
        id: null,
    }), {
        status: 401,
        headers: {
            "Content-Type": "application/json",
            ...(issuer ? { "WWW-Authenticate": wwwAuthenticateHeader(issuer) } : {}),
        },
    });

    const auth = request.headers.get("authorization") ?? "";
    if (!auth.toLowerCase().startsWith("bearer ")) return unauthorized();
    const bearer = auth.slice("bearer ".length).trim();

    let databases;
    let users;
    try {
        ({ databases, users } = await createAdminClient());
    } catch {
        return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
    }

    const resolved = await resolveBearerToken(databases, bearer).catch(() => null);
    if (!resolved) return unauthorized();

    const userLimit = rateLimit(`mcp:user:${resolved.userId}`, 60, 60_000);
    if (!userLimit.ok) {
        return NextResponse.json(
            { error: "Too many requests" },
            { status: 429, headers: { "Retry-After": String(userLimit.retryAfterSec ?? 60) } },
        );
    }

    // Identity enrichment for whoami; never let a lookup failure break tools.
    // A guest (anonymous trial user, no email) is only flagged when the
    // lookup succeeded: a failed lookup must never limit a real account.
    let email: string | null = null;
    let name: string | null = null;
    let isGuest = false;
    let guestDeletesAt: string | null = null;
    try {
        const user = await users.get(resolved.userId);
        email = user.email || null;
        name = user.name || null;
        isGuest = !user.email;
        if (isGuest) {
            guestDeletesAt = guestDeletionDate(user.prefs as Record<string, unknown>, user.$createdAt).toISOString();
        }
    } catch { /* identity stays minimal */ }

    const server = createMcpServer(databases, { issuer });
    const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined, // stateless
        enableJsonResponse: true,
    });
    await server.connect(transport);
    return transport.handleRequest(request, {
        authInfo: {
            token: bearer,
            clientId: resolved.clientId ?? "personal-token",
            scopes: [...resolved.scopes],
            expiresAt: resolved.expiresAt ? Math.floor(new Date(resolved.expiresAt).getTime() / 1000) : undefined,
            resource: issuer ? new URL(getMcpResourceUrl(issuer)) : undefined,
            extra: { userId: resolved.userId, email, name, tokenKind: resolved.kind, clientId: resolved.clientId, isGuest, guestDeletesAt },
        },
    });
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
