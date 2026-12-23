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
`list_clients`, `list_products` (`search`), `list_offers` (`query`, `status`,
`from`/`to`), `get_offer` (one quote with its lines), `list_expenses`
(`search`), `get_company` (company data and what a PDF still lacks),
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
as in the web UI), `create_expense`, `update_company` (company data printed
on invoices), `set_invoice_status`
(draft→sent/paid/cancelled, sent→paid/cancelled; paid/cancelled are final),
and `delete_invoice_draft` (drafts only, with their lines; an issued invoice
is never deleted, the same rule as in the web UI).

`sign_out` (any scope) ends the sign-in of the app that calls it: it revokes
the OAuth access token of the request and the other tokens of that app's
client for this user, so the refresh token cannot bring it back. No data
changes. The next protected call gets the usual 401 sign-in challenge, so the
app asks to connect again and the user can pick another account or the
guest trial. Personal access tokens are not revoked this way (the note points
to the settings). For a guest it warns that the trial cannot be opened again
afterwards. The Claude plugin exposes it as `/rechly:logout`
(`plugins/rechly/commands/logout.md`).

### What an assistant gets back

The tools are built so that an assistant asks the user instead of failing or
guessing (`src/lib/mcp/guard.ts`, covered by `tests/mcp-never-raw-error.test.ts`):

- **Missing information is not an error.** No tool advertises a required
  argument. A call without a needed value returns
  `{"status":"needs_input","saved":false,"missing":[{"field","ask","options"}]}`
  with one German question per value. Nothing is saved.
- **Wrong values** (text where a number belongs, an unknown status, a date
  that does not exist such as 2026-02-30, an amount of 0 for an expense, a
  line number the draft does not have) return `status: "invalid_input"` as
  an error that names the argument and the fix. A date is never moved to the
  next valid day.
- **Unexpected failures** are logged on the server and answered with one
  fixed sentence. Schema dumps, database messages and stacks never reach
  the chat.
- **`create_invoice` and `create_offer` fill the gaps a person would fill:**
  the client by name (exactly one match, otherwise a question with the
  candidates), quantity 1, the VAT rate of the account (0 for
  Kleinunternehmer, else the product's rate or 19), net prices unless
  `price_mode` is `gross`, and for invoices the due date from the account's
  payment term. Lines with 0 % need a reason (`zero_vat_reason`), because it
  decides the VAT category of the e-invoice; without one the draft is saved
  with a warning. The result lists these as `assumptions`, plus `warnings`
  and `next_steps` (for example company data a PDF still needs).
  `update_invoice_draft` fills new lines (`add_items`) the same way.
- **Warnings instead of silence:** a due date before the invoice date, an
  invoice or expense date in the future, a second client with the name of an
  existing one, and payment days that differ from the payment text come back
  in `warnings`. The record is saved; the assistant tells the user.
- **Safe repeats:** the same create request within ten minutes returns the
  first record (`repeated: true`) while that record is unchanged, so a retry
  after a timeout does not use up a second invoice number or leave two
  clients, products or expenses. `allow_duplicate: true` creates a second
  one on purpose. `create_client` also asks before it saves a client whose
  name and postal code match an existing one, and `convert_offer_to_invoice`
  returns the existing invoice with its number and current status when the
  offer was converted before.
- **Questions before unusual steps:** `create_payment_reminder` asks first
  when the invoice is not yet due (`allow_before_due: true` after the user's
  yes). This check lives in the MCP tool; the web app is unchanged.
- **One key style, compact replies:** every key in a result is snake_case
  (`invoice_number`, `total_gross`, `current_status`) and results are sent
  as compact JSON, which keeps long chats within the context of the
  assistant.
- **Statistics:** `get_stats` counts only sent invoices in `unpaid_amount`;
  drafts are in `draft_amount` and invoices past their due date in
  `overdue` and `overdue_amount`.
- **Two-step changes** (`set_invoice_status`, `update_company`,
  `delete_invoice_draft`, `sign_out`): the first
  call changes nothing and returns a preview with a `confirmation_code`
  (HMAC over user, target and change, valid 15 minutes). Only a second call
  with `confirm=true` and that code applies the change, so a model cannot
  skip the preview. Instances without a signing secret
  (`MCP_FILE_SIGNING_SECRET` or `APPWRITE_API_KEY`) fall back to
  `confirm=true` alone.

## Tools without sign-in (optional)

Off by default. With `MCP_PUBLIC_TOOLS=1` an assistant can connect, list the
tools and call three tools before the user has connected an account:
`preview_invoice` (lines, VAT and totals from the items in the chat, shown in
the invoice card as "Vorschau"), `calculate_vat` and `invoice_checklist`.
They only calculate and explain. Everything else still needs sign-in.

- The gate is in `src/lib/mcp/publicAccess.ts` and runs in the route before
  the protocol handler. A request without a valid token is served only when
  every message in it is on a short open list (handshake, tool and card
  lists, calls to the three public tools). Anything else, unknown methods
  included, is refused with HTTP 401 and a `WWW-Authenticate` challenge.
  That status is what makes Claude show its Connect card and repeat the
  call; the same challenge is in the body as `_meta["mcp/www_authenticate"]`
  for ChatGPT.
- Requests without a token never reach Appwrite: the server for them is
  built without a database, writes no audit entry and sends nothing out.
- Limits without sign-in: 32 KB per request, 8 messages per request, 50
  lines per preview, and per minute 600 requests and 240 tool calls per IP
  plus 3000 tool calls from all addresses together
  (`src/lib/mcp/rateLimits.ts`).
- With the switch on, every tool carries `_meta.securitySchemes`
  (`noauth` + `oauth2` for the public tools, `oauth2` with its scopes for
  the rest), which ChatGPT reads to know when to ask for sign-in.
- Rollback: remove the variable and restart. Every request needs a token
  again and the three tools are no longer listed.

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
