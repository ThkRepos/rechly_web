import { rateLimit } from "@/lib/server/security";

/**
 * Rate limits for the MCP endpoint, per minute.
 *
 * Chat assistants call from shared server IPs (all ChatGPT users come from
 * OpenAI's addresses, all Claude users from Anthropic's), so a tight
 * per-IP limit would throttle every user at once. The per-IP limit is
 * only a generous flood guard; real usage is limited per user. Tokens are
 * long random values, so guessing them is not a concern for the IP limit.
 *
 * One tool call from a stateless client is several HTTP requests
 * (initialize, initialized notification, tools/list, tools/call), so the
 * per-user limit counts tool calls separately from protocol traffic.
 */
export const MCP_RATE_LIMITS = {
    /** All requests from one IP. */
    ipAll: 1200,
    /** All requests of one Rechly user (protocol traffic included). */
    userRequests: 600,
    /** tools/call requests of one Rechly user. */
    userToolCalls: 120,
    /**
     * Requests without sign-in (public tools, see publicAccess.ts), per IP.
     * They only calculate, so the limits guard server time, not data. The
     * per-IP numbers stay generous for the same reason as `ipAll`.
     */
    anonymousRequests: 600,
    /** tools/call requests without sign-in, per IP. */
    anonymousToolCalls: 240,
    /** tools/call requests without sign-in from all IPs together: a brake if someone floods through many addresses. */
    anonymousToolCallsTotal: 3000,
} as const;

const WINDOW_MS = 60_000;

export type McpRateResult = { ok: true } | { ok: false; retryAfterSec: number };

const check = (key: string, max: number, count = 1): McpRateResult => {
    for (let i = 0; i < Math.max(1, count); i++) {
        const result = rateLimit(key, max, WINDOW_MS);
        if (!result.ok) return { ok: false, retryAfterSec: result.retryAfterSec ?? 60 };
    }
    return { ok: true };
};

/** Number of tools/call messages in a JSON-RPC body (single message or batch). */
export function countToolCalls(body: unknown): number {
    const messages = Array.isArray(body) ? body : [body];
    return messages.filter((message) =>
        message !== null && typeof message === "object" && (message as { method?: unknown }).method === "tools/call",
    ).length;
}

export const checkIpRate = (ip: string) => check(`mcp:ip:${ip}`, MCP_RATE_LIMITS.ipAll);

export function checkUserRate(userId: string, toolCalls: number): McpRateResult {
    const requests = check(`mcp:user:${userId}`, MCP_RATE_LIMITS.userRequests);
    if (!requests.ok) return requests;
    return toolCalls > 0 ? check(`mcp:user-tools:${userId}`, MCP_RATE_LIMITS.userToolCalls, toolCalls) : { ok: true };
}

/** Limits for a request that carries no valid token. */
export function checkAnonymousRate(ip: string, toolCalls: number): McpRateResult {
    const requests = check(`mcp:anon:${ip}`, MCP_RATE_LIMITS.anonymousRequests);
    if (!requests.ok || toolCalls === 0) return requests;
    const perIp = check(`mcp:anon-tools:${ip}`, MCP_RATE_LIMITS.anonymousToolCalls, toolCalls);
    if (!perIp.ok) return perIp;
    return check("mcp:anon-tools:all", MCP_RATE_LIMITS.anonymousToolCallsTotal, toolCalls);
}

/** Rate-limit answer the assistant can explain to the user. */
export function tooManyRequests(retryAfterSec: number): Response {
    return new Response(JSON.stringify({
        jsonrpc: "2.0",
        error: {
            code: -32029,
            message: `Zu viele Anfragen an Rechly in kurzer Zeit (too many requests). Bitte in ${retryAfterSec} Sekunden erneut versuchen.`,
        },
        id: null,
    }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": String(retryAfterSec) },
    });
}
