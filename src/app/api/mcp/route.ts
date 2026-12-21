import { NextResponse, type NextRequest } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createAdminClient } from "@/lib/appwrite-server";
import { isMcpEnabled } from "@/lib/features";
import { clientIp } from "@/lib/server/security";
import { checkAnonymousRate, checkIpRate, checkUserRate, countToolCalls, tooManyRequests } from "@/lib/mcp/rateLimits";
import { getIssuer, getMcpResourceUrl, wwwAuthenticateHeader } from "@/lib/mcp/oauth";
import { resolveBearerToken } from "@/lib/mcp/store";
import type { Databases } from "node-appwrite";
import { guestDeletionDate } from "@/lib/mcp/guest";
import { createMcpServer } from "@/lib/mcp/server";
import { MCP_SCOPES } from "@/lib/mcp/store";
import { ANONYMOUS_BODY_LIMIT_BYTES, isMcpPublicToolsEnabled, isOpenRequest, signInRequired } from "@/lib/mcp/publicAccess";

export const dynamic = "force-dynamic";

/**
 * Stands in for the database on requests without sign-in. The gate already
 * refuses every protected call; should one slip through, it fails here
 * instead of reading anyone's data.
 */
const NO_DATABASE = new Proxy({}, {
    get() {
        throw new Error("No database access without sign-in.");
    },
}) as unknown as Databases;

/** The request body as text, or `null` once it is larger than `limit` bytes. Stops reading at the limit. */
async function readBounded(request: Request, limit: number): Promise<string | null> {
    const declared = Number(request.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > limit) return null;
    // The body is read here once and handed to the protocol handler as parsed JSON.
    const reader = request.body?.getReader();
    if (!reader) return "";
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
            void reader.cancel().catch(() => undefined);
            return null;
        }
        text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
}

/**
 * MCP endpoint for ChatGPT / Claude / Grok custom connectors.
 *
 * Stateless Streamable HTTP: every request must carry a bearer credential —
 * either an OAuth access token ("Login with Rechly") or a personal MCP
 * token from dashboard settings. The credential is resolved to a Rechly
 * user before the protocol handler runs, and the identity travels to the
 * tools as authInfo; tools refuse to run without it.
 *
 * With MCP_PUBLIC_TOOLS=1 (off by default) a request without a valid token
 * is served when it only lists tools or calls one of the tools that only
 * calculate. Such a request never reaches Appwrite. Everything else is
 * refused with 401 before the protocol handler runs, which is the signal
 * for the assistant to show its sign-in step and repeat the call.
 */
async function handle(request: NextRequest): Promise<Response> {
    if (!isMcpEnabled()) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const ip = clientIp(request);
    const ipLimit = checkIpRate(ip);
    if (!ipLimit.ok) return tooManyRequests(ipLimit.retryAfterSec);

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

    const publicTools = isMcpPublicToolsEnabled();

    /** Serves a request that carries no valid token: public tools only, no database. */
    const serveAnonymous = async (): Promise<Response> => {
        if (request.method !== "POST") {
            return new Response(null, { status: 405, headers: { Allow: "POST" } });
        }
        const text = await readBounded(request, ANONYMOUS_BODY_LIMIT_BYTES);
        if (text === null) {
            return NextResponse.json({ jsonrpc: "2.0", error: { code: -32600, message: "Request too large." }, id: null }, { status: 413 });
        }
        let parsedBody: unknown = null;
        try {
            parsedBody = JSON.parse(text);
        } catch { /* refused below like any request that is not open */ }
        if (!isOpenRequest(parsedBody)) return signInRequired(parsedBody, issuer, MCP_SCOPES);
        const limit = checkAnonymousRate(ip, countToolCalls(parsedBody));
        if (!limit.ok) return tooManyRequests(limit.retryAfterSec);
        const server = createMcpServer(NO_DATABASE, { issuer, publicTools: true });
        const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        await server.connect(transport);
        return transport.handleRequest(request, { parsedBody });
    };

    const auth = request.headers.get("authorization") ?? "";
    if (!auth.toLowerCase().startsWith("bearer ")) return publicTools ? serveAnonymous() : unauthorized();
    const bearer = auth.slice("bearer ".length).trim();

    let databases;
    let users;
    try {
        ({ databases, users } = await createAdminClient());
    } catch {
        return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
    }

    const resolved = await resolveBearerToken(databases, bearer).catch(() => null);
    // An expired or revoked token may still use the public tools; a protected call gets the sign-in challenge.
    if (!resolved) return publicTools ? serveAnonymous() : unauthorized();

    const body = request.method === "POST" ? await request.clone().json().catch(() => null) : null;
    const userLimit = checkUserRate(resolved.userId, countToolCalls(body));
    if (!userLimit.ok) return tooManyRequests(userLimit.retryAfterSec);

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

    const server = createMcpServer(databases, { issuer, publicTools });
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
            extra: { userId: resolved.userId, email, name, tokenKind: resolved.kind, tokenId: resolved.tokenId, clientId: resolved.clientId, isGuest, guestDeletesAt },
        },
    });
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
