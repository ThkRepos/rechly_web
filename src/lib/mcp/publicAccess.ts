import { PUBLIC_TOOL_NAMES } from "./publicTools";

/**
 * Sign-in only when needed ("lazy authentication").
 *
 * With MCP_PUBLIC_TOOLS=1 an assistant may connect, list the tools and call
 * the few tools that only calculate (publicTools.ts) before the user has
 * connected an account. The first call that touches stored data is refused
 * with HTTP 401 and a WWW-Authenticate challenge, which is what makes
 * Claude and ChatGPT show their sign-in step and repeat the call afterwards.
 *
 * Off by default. Without the variable every request needs a token, exactly
 * as before, and the public tools are not registered at all.
 */
export function isMcpPublicToolsEnabled(): boolean {
    return process.env.MCP_PUBLIC_TOOLS === "1";
}

const PUBLIC_TOOLS: ReadonlySet<string> = new Set(PUBLIC_TOOL_NAMES);

/**
 * Protocol messages that never reach an account: the handshake, the tool
 * and card lists, and the card's static HTML. Anything not listed here
 * needs sign-in, so a method added to the protocol later is closed until
 * someone opens it on purpose.
 */
const OPEN_METHODS: ReadonlySet<string> = new Set([
    "initialize",
    "notifications/initialized",
    "notifications/cancelled",
    "ping",
    "tools/list",
    "resources/list",
    "resources/templates/list",
    "resources/read",
    "prompts/list",
]);

/** Largest request body accepted without sign-in. */
export const ANONYMOUS_BODY_LIMIT_BYTES = 32 * 1024;
/** Most messages in one request without sign-in. */
const ANONYMOUS_BATCH_LIMIT = 8;

function isOpenMessage(message: unknown): boolean {
    if (message === null || typeof message !== "object" || Array.isArray(message)) return false;
    const { method, params } = message as { method?: unknown; params?: unknown };
    if (typeof method !== "string") return false;
    if (method === "tools/call") {
        const name = params && typeof params === "object" ? (params as { name?: unknown }).name : undefined;
        return typeof name === "string" && PUBLIC_TOOLS.has(name);
    }
    return OPEN_METHODS.has(method);
}

/**
 * True when a request body may be served without a valid token: every
 * message in it is open. An empty, unreadable or oversized batch is not.
 */
export function isOpenRequest(body: unknown): boolean {
    const messages = Array.isArray(body) ? body : [body];
    if (messages.length === 0 || messages.length > ANONYMOUS_BATCH_LIMIT) return false;
    return messages.every(isOpenMessage);
}

/** `WWW-Authenticate` value that starts sign-in for a protected tool (RFC 6750, RFC 9728). */
export function signInChallenge(issuer: string, scopes: readonly string[]): string {
    return (
        'Bearer error="invalid_token", error_description="Sign-in required for this tool", ' +
        `resource_metadata="${issuer}/.well-known/oauth-protected-resource", scope="${scopes.join(" ")}"`
    );
}

/**
 * The refusal of a protected call without a valid token.
 *
 * Claude starts sign-in from the status and the header. ChatGPT documents
 * the same challenge inside the tool result (`_meta["mcp/www_authenticate"]`),
 * so the body carries it as well for the call that was refused.
 */
export function signInRequired(body: unknown, issuer: string | null, scopes: readonly string[]): Response {
    const challenge = issuer ? signInChallenge(issuer, scopes) : null;
    const messages = Array.isArray(body) ? body : [body];
    const call = messages.find((message) =>
        message !== null && typeof message === "object" && (message as { method?: unknown }).method === "tools/call",
    ) as { id?: unknown } | undefined;
    const id = typeof call?.id === "string" || typeof call?.id === "number" ? call.id : null;
    const text = "Für diesen Schritt muss Rechly verbunden sein (sign-in required). Ask the user to connect Rechly: sign in, or try it without an account.";
    const payload = id === null
        ? { jsonrpc: "2.0", error: { code: -32001, message: text }, id: null }
        : {
            jsonrpc: "2.0",
            id,
            result: {
                content: [{ type: "text", text }],
                isError: true,
                ...(challenge ? { _meta: { "mcp/www_authenticate": [challenge] } } : {}),
            },
        };
    return new Response(JSON.stringify(payload), {
        status: 401,
        headers: {
            "Content-Type": "application/json",
            ...(challenge ? { "WWW-Authenticate": challenge } : {}),
        },
    });
}
