/**
 * Platform module flags.
 * Integrated modules are enabled by default as part of the unified Rechly platform,
 * and can be explicitly disabled via `=0` (e.g. kill-switch in deployment env).
 */
export function isWorkspaceEnabled(): boolean {
    return process.env.NEXT_PUBLIC_RECHLY_WORKSPACE_ENABLED !== "0";
}

export function isTermineEnabled(): boolean {
    return process.env.NEXT_PUBLIC_RECHLY_TERMINE_ENABLED !== "0";
}

/**
 * MCP connector (ChatGPT/Claude/Grok) is opt-in, unlike the modules above:
 * it opens a new authenticated API surface, so an instance only exposes it
 * when the operator explicitly sets NEXT_PUBLIC_RECHLY_MCP_ENABLED=1 (and
 * the mcp_tokens/mcp_oauth_clients collections exist).
 */
export function isMcpEnabled(): boolean {
    return process.env.NEXT_PUBLIC_RECHLY_MCP_ENABLED === "1";
}

/**
 * E-invoice inbox and archive: opt-in. It needs the incoming_invoices
 * collection and bucket (scripts/migrate-inbox.mjs), and an archive should
 * only be switched on once the operator has backups in place.
 */
export function isInboxEnabled(): boolean {
    return process.env.NEXT_PUBLIC_RECHLY_INBOX_ENABLED === "1";
}
