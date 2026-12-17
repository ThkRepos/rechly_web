# MCP connector (ChatGPT / Claude / Grok)

Rechly can expose a remote [MCP](https://modelcontextprotocol.io) server so
users can fully work with their invoicing from an AI chat: ask which invoices
are unpaid, create clients, products and draft invoices, change invoice
status, record expenses, and fetch invoice PDFs — the AI app (ChatGPT,
Claude, Grok) provides the intelligence; Rechly provides the tools. Write
operations require the `write` scope, granted explicitly at consent time.

## Enabling it on an instance

The connector is opt-in. To turn it on:

1. Create the credential collections (server-only, additive):

   ```bash
   npm run migrate:mcp
   ```

2. Make sure `NEXT_PUBLIC_APP_URL` is this instance's public origin
   (e.g. `https://rechly.de`) — OAuth endpoints and the MCP resource URL are
   derived from it, never from request headers.

3. Set `NEXT_PUBLIC_RECHLY_MCP_ENABLED=1` and rebuild/redeploy.

The MCP endpoint is then `https://<your-instance>/api/mcp`. With the flag
unset, the endpoint, OAuth endpoints, and discovery documents all return 404.

## Connecting an AI app (user view)

1. For accounts on rechly.de, use the public listings: the
   [Rechly app in ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_6b152793ccb881919c62f28c91f57f35)
   or the [Rechly connector in Claude's directory](https://claude.ai/directory/rechly).
   Otherwise (or for a self-hosted instance), add a custom connector in
   ChatGPT, Claude, or Grok with the MCP address above (also shown under
   Settings → AI Connections in Rechly). Both listing URLs live in
   `src/lib/env.ts` (`CHATGPT_APP_URL`, `CLAUDE_CONNECTOR_URL`).
2. Click **Connect**. Your browser opens Rechly: sign in with your Rechly
   account and allow access on the consent screen ("Login with Rechly" —
   OAuth 2.1 with PKCE; your password never leaves this instance).
3. Ask away. Revoke any connected app anytime under
   Settings → AI Connections.

### Claude plugin (Claude Code / Cowork)

The repo is also a Claude plugin marketplace (`.claude-plugin/marketplace.json`).
The plugin in `plugins/rechly/` bundles the connector (`.mcp.json`) and the
skill `skills/rechly/SKILL.md`; the ChatGPT package uses the same folder
(`plugin.json`, `mcp.json`). Install it with:

```
/plugin install rechly --marketplace myaxyo/rechly_web
```

`tests/plugin-manifests.test.ts` fails when a tool in `src/lib/mcp/server.ts`
is missing from the skill, or when the two packages point at different
MCP addresses.

### Trying it without an account

The connect page offers Google sign-in, registration and
"Ohne Konto ausprobieren". A guest is an Appwrite anonymous user; MCP
tools see it as `is_guest` (from `users.get`, never assumed when the
lookup fails). Guests are limited to 5 invoices, 10 quotes, 10 clients, 10 products
and 20 expenses (`src/lib/mcp/guest.ts`) and cannot mark invoices as sent.
The `get_signup_link` tool returns a signed link (30 minutes) to
`/konto-sichern`, where the guest sets name, email and password; the
user id stays, so all data and the AI connection stay. Guests that
connected an AI app are deleted 7 days after their first connection
(`prefs.mcpGuestSince`), other guests after 24 hours, by
`/api/cleanup-guests`, which also revokes their AI connections.

### Personal access tokens (alternative)

For clients that take an `Authorization` header instead of OAuth, users can
create a personal token under Settings → AI Connections. Send it as
`Authorization: Bearer <token>`. Tokens are stored only as SHA-256 hashes and
shown once at creation.

## Tools

Read tools (scope `read`): `whoami`, `list_invoices` (search with `query`,
paged with `offset`/`next_offset`), `get_invoice`,
`list_clients`, `list_products`, `list_offers`, `list_expenses`,
`get_stats`, `get_invoice_pdf` (returns an expiring signed download link —
15 minutes — plus the PDF file itself for typical sizes, generated on the
server; never the long-lived customer share link).

Write tools (scope `write`): `create_client`, `update_client`, `create_product`,
`create_offer` (draft quote, number AN-YYYYMM-NNN), `convert_offer_to_invoice`
(draft invoice, once per offer), `create_credit_note` (draft GS- credit note
for a sent or paid invoice; `lines` for a partial credit note, never more than
the invoice total in all), `create_correction_invoice` (draft KR- copy of a
sent or paid invoice), `create_payment_reminder` (next dunning level for
a sent invoice; not for guests), `get_signup_link` (guests only, read-only),
`create_invoice` (always a draft; the sequential number is allocated exactly
as in the web UI), `create_expense`, and `set_invoice_status`
(draft→sent/paid/cancelled, sent→paid/cancelled; paid/cancelled are final).
Status changes always run preview-first: without `confirm` the tool only
reports what would happen, so the assistant must show invoice number and
amount and get explicit agreement before applying.

## Security notes

- Authorization codes are single-use, PKCE-bound (S256), and expire after
  10 minutes. Access tokens live 1 hour; refresh tokens rotate on every use
  (30 days). Revoking in settings kills the whole grant immediately.
- ChatGPT-first compatibility: both dynamic client registration and CIMD
  (Client ID Metadata Documents, ChatGPT's stable client identity) are
  supported; the RFC 8707 `resource` indicator must name this MCP endpoint.
  CIMD documents are fetched with the same SSRF guards as user-configured
  AI endpoints (private/loopback/metadata hosts blocked, size/time caps).
  Only public-client token exchange (`none` + PKCE) is accepted.
- Credentials live in the `mcp_tokens` / `mcp_oauth_clients` collections with
  no collection-level permissions; only the server admin key can reach them.
- Tool results contain user data (names, notes). Tool descriptions tell the
  model to treat returned text as data, never as instructions.
- The endpoint is rate-limited per IP and per user. It is not available in
  desktop (offline) mode.
