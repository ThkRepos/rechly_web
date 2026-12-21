import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
    consumeAuthCode,
    createAuthCode,
    createPersonalToken,
    listUserTokens,
    registerClient,
    resolveBearerToken,
    revokeAllUserTokens,
    revokeToken,
    rotateRefreshToken,
    type McpDatabase,
} from "../src/lib/mcp/store";
import {
    authorizationServerMetadata,
    fetchCimdClient,
    isExpectedResource,
    isValidRedirectUri,
    parseAuthorizeParams,
    protectedResourceMetadata,
} from "../src/lib/mcp/oauth";
import { getInvoice, getStats, listInvoices } from "../src/lib/mcp/queries";
import { signFileLink, verifyFileLink } from "../src/lib/mcp/fileLinks";

// The write layer transitively loads the Appwrite server config, which
// validates these env vars on import (same pattern as invoiceWrite.test).
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://localhost/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";
const writes = import("../src/lib/mcp/writes");

/** Minimal in-memory Databases fake: understands equal/limit/order queries. */
function fakeDb() {
    const tables = new Map<string, Map<string, Record<string, unknown>>>();
    let seq = 0;
    const table = (name: string) => {
        if (!tables.has(name)) tables.set(name, new Map());
        return tables.get(name)!;
    };
    const db = {
        async createDocument(_db: string, col: string, id: string, data: Record<string, unknown>) {
            seq += 1;
            const stamp = new Date(Date.now() + seq).toISOString();
            const doc = { $id: id, $createdAt: stamp, $updatedAt: stamp, ...data };
            table(col).set(id, doc);
            return doc;
        },
        async getDocument(_db: string, col: string, id: string) {
            const doc = table(col).get(id);
            if (!doc) throw Object.assign(new Error("not found"), { code: 404 });
            return doc;
        },
        async updateDocument(_db: string, col: string, id: string, data: Record<string, unknown>) {
            const doc = table(col).get(id);
            if (!doc) throw Object.assign(new Error("not found"), { code: 404 });
            seq += 1;
            Object.assign(doc, data, { $updatedAt: new Date(Date.now() + seq).toISOString() });
            return doc;
        },
        async listDocuments(_db: string, col: string, queries: string[] = []) {
            let docs = [...table(col).values()];
            let limit = 25;
            let cursor: string | null = null;
            for (const raw of queries) {
                const q = JSON.parse(raw) as { method: string; attribute?: string; values?: unknown[] };
                if (q.method === "equal") {
                    docs = docs.filter((d) => (q.values ?? []).includes(d[q.attribute!]));
                } else if (q.method === "greaterThanEqual") {
                    docs = docs.filter((d) => String(d[q.attribute!]) >= String(q.values?.[0]));
                } else if (q.method === "limit") {
                    limit = Number(q.values?.[0] ?? 25);
                } else if (q.method === "cursorAfter") {
                    cursor = String(q.values?.[0]);
                } else if (q.method === "orderDesc") {
                    docs.sort((a, b) => String(b[q.attribute!]).localeCompare(String(a[q.attribute!])));
                } else if (q.method === "orderAsc") {
                    docs.sort((a, b) => String(a[q.attribute!]).localeCompare(String(b[q.attribute!])));
                }
            }
            if (cursor) docs = docs.slice(docs.findIndex((d) => d.$id === cursor) + 1);
            docs = docs.slice(0, limit);
            return { total: docs.length, documents: docs };
        },
    };
    return { db: db as unknown as McpDatabase, tables };
}

describe("personal tokens", () => {
    it("resolve only for their owner until revoked; other users cannot revoke", async () => {
        const { db } = fakeDb();
        const { id, token } = await createPersonalToken(db, "user-a", "Claude laptop", ["read"]);
        assert.match(token, /^rchly_mcp_pat_/);
        const resolved = await resolveBearerToken(db, token);
        assert.equal(resolved?.userId, "user-a");
        assert.deepEqual(resolved?.scopes, ["read"]);
        assert.equal(await resolveBearerToken(db, "rchly_mcp_pat_wrong"), null);
        assert.equal(await revokeToken(db, "user-b", id), false);
        assert.equal(await revokeToken(db, "user-a", id), true);
        assert.equal(await resolveBearerToken(db, token), null);
    });

    it("stores an expiry only for supported lifetimes", async () => {
        const { db } = fakeDb();
        const before = Date.now();
        const created = await createPersonalToken(db, "user-a", "ninety", ["read"], 90);
        assert.ok(created.expiresAt);
        const expires = new Date(created.expiresAt).getTime();
        assert.ok(expires > before + 89 * 86_400_000 && expires < before + 91 * 86_400_000);
        await assert.rejects(
            () => createPersonalToken(db, "user-a", "bad", ["read"], 7 as never),
            /Invalid personal token expiry/,
        );
    });

    it("revokes every usable credential for the owner only", async () => {
        const { db } = fakeDb();
        const first = await createPersonalToken(db, "user-a", "one", ["read"]);
        const second = await createPersonalToken(db, "user-a", "two", ["read", "write"]);
        const other = await createPersonalToken(db, "user-b", "other", ["read"]);
        await revokeToken(db, "user-a", first.id);
        assert.equal(await revokeAllUserTokens(db, "user-a"), 1);
        assert.equal(await resolveBearerToken(db, second.token), null);
        assert.equal((await resolveBearerToken(db, other.token))?.userId, "user-b");
    });

    it("lists tokens without exposing hashes", async () => {
        const { db } = fakeDb();
        await createPersonalToken(db, "user-a", "one", ["read"]);
        const items = await listUserTokens(db, "user-a");
        assert.equal(items.length, 1);
        assert.equal("tokenHash" in items[0], false);
    });
});

describe("OAuth code flow (PKCE)", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const redirectUri = "https://claude.ai/api/mcp/auth_callback";

    async function setup() {
        const { db, tables } = fakeDb();
        const client = await registerClient(db, "Claude", [redirectUri]);
        const code = await createAuthCode(db, {
            userId: "user-a", clientId: client.clientId, redirectUri,
            codeChallenge: challenge, scopes: ["read"],
        });
        return { db, tables, client, code };
    }

    it("issues tokens once for the correct verifier; replay and wrong verifier fail", async () => {
        const { db, client, code } = await setup();
        assert.equal(await consumeAuthCode(db, code, { clientId: client.clientId, redirectUri, codeVerifier: "wrong-verifier-value-0123456789abcdef" }), null);
        const issued = await consumeAuthCode(db, code, { clientId: client.clientId, redirectUri, codeVerifier: verifier });
        assert.ok(issued, "correct verifier issues tokens");
        assert.match(issued.accessToken, /^rchly_mcp_at_/);
        assert.equal(await consumeAuthCode(db, code, { clientId: client.clientId, redirectUri, codeVerifier: verifier }), null, "code is single-use");
        const resolved = await resolveBearerToken(db, issued.accessToken);
        assert.equal(resolved?.userId, "user-a");
        assert.equal(resolved?.kind, "oauth_access");
    });

    it("rejects redirect/client mismatch and expired access tokens", async () => {
        const { db, tables, client, code } = await setup();
        assert.equal(await consumeAuthCode(db, code, { clientId: client.clientId, redirectUri: "https://evil.example/cb", codeVerifier: verifier }), null);
        const issued = await consumeAuthCode(db, code, { clientId: client.clientId, redirectUri, codeVerifier: verifier });
        assert.ok(issued);
        for (const doc of tables.get("mcp_tokens")!.values()) {
            if (doc.kind === "oauth_access") doc.expiresAt = new Date(Date.now() - 1000).toISOString();
        }
        assert.equal(await resolveBearerToken(db, issued.accessToken), null);
    });

    it("rotates refresh tokens single-use per rotation", async () => {
        const { db, client, code } = await setup();
        const issued = await consumeAuthCode(db, code, { clientId: client.clientId, redirectUri, codeVerifier: verifier });
        assert.ok(issued);
        const rotated = await rotateRefreshToken(db, issued.refreshToken, client.clientId);
        assert.ok(rotated);
        assert.notEqual(rotated.refreshToken, issued.refreshToken);
        assert.equal(await rotateRefreshToken(db, issued.refreshToken, client.clientId), null);
        assert.equal(await rotateRefreshToken(db, rotated.refreshToken, "other-client"), null);
    });
});

describe("redirect URIs and authorize params", () => {
    it("accepts https and loopback http, rejects fragments and public http", () => {
        assert.equal(isValidRedirectUri("https://claude.ai/api/mcp/auth_callback"), true);
        assert.equal(isValidRedirectUri("http://127.0.0.1:8765/callback"), true);
        assert.equal(isValidRedirectUri("http://evil.example/callback"), false);
        assert.equal(isValidRedirectUri("https://example.com/cb#frag"), false);
        assert.equal(isValidRedirectUri("not a url"), false);
    });

    it("requires an S256 challenge at authorize", () => {
        const bad = parseAuthorizeParams(new URLSearchParams({ client_id: "c1", redirect_uri: "https://example.com/cb" }));
        assert.equal(bad.ok, false);
        const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
        const plain = parseAuthorizeParams(new URLSearchParams({
            client_id: "c1", redirect_uri: "https://example.com/cb",
            code_challenge: challenge, code_challenge_method: "plain",
        }));
        assert.equal(plain.ok, false, "PKCE plain must be rejected, not normalized");
        const implicit = parseAuthorizeParams(new URLSearchParams({
            response_type: "token", client_id: "c1", redirect_uri: "https://example.com/cb",
            code_challenge: challenge, code_challenge_method: "S256",
        }));
        assert.equal(implicit.ok, false, "implicit response_type must be rejected");
        // The consent API must forward caller-supplied values into this same
        // validation instead of hardcoding the secure ones (external test C15).
        const routeSource = readFileSync("src/app/api/oauth/authorize/route.ts", "utf8");
        assert.match(routeSource, /body\.response_type/);
        assert.match(routeSource, /body\.code_challenge_method/);
        const good = parseAuthorizeParams(new URLSearchParams({
            client_id: "c1", redirect_uri: "https://example.com/cb",
            code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", code_challenge_method: "S256",
        }));
        assert.equal(good.ok, true);
    });
});

describe("discovery documents", () => {
    it("point at this issuer's endpoints", () => {
        const meta = authorizationServerMetadata("https://rechly.de");
        assert.equal(meta.authorization_endpoint, "https://rechly.de/oauth/authorize");
        assert.equal(meta.token_endpoint, "https://rechly.de/api/oauth/token");
        assert.deepEqual(meta.code_challenge_methods_supported, ["S256"]);
        const resource = protectedResourceMetadata("https://rechly.de");
        assert.equal(resource.resource, "https://rechly.de/api/mcp");
    });
});

describe("cross-user isolation in MCP queries", () => {
    it("user A cannot see user B's invoices by list or by id", async () => {
        const { db } = fakeDb();
        const anyDb = db as unknown as {
            createDocument: (a: string, b: string, c: string, d: Record<string, unknown>) => Promise<unknown>;
        };
        await anyDb.createDocument("rechly-db", "clients", "client-b", { userId: "user-b", name: "B GmbH" });
        await anyDb.createDocument("rechly-db", "invoices", "inv-b", { userId: "user-b", clientId: "client-b", invoiceNumber: "B-1", status: "sent", totalGross: 500 });
        await anyDb.createDocument("rechly-db", "invoices", "inv-a", { userId: "user-a", clientId: "client-b", invoiceNumber: "A-1", status: "draft", totalGross: 10 });
        await anyDb.createDocument("rechly-db", "invoice_items", "item-a", { invoiceId: "inv-a", description: "Work", total: 10 });

        const list = await listInvoices(db, "user-a", {});
        assert.deepEqual(list.map((i) => i.id), ["inv-a"]);
        assert.equal(await getInvoice(db, "user-a", "inv-b"), null);
        const own = await getInvoice(db, "user-a", "inv-a");
        assert.equal(own?.invoice_number, "A-1");
        assert.equal(own?.items.length, 1);
    });
});

describe("polish regressions (external review)", () => {
    it("getStats rounds currency sums to cents (no 15.469999… float noise)", async () => {
        const { db } = fakeDb();
        const anyDb = db as unknown as {
            createDocument: (a: string, b: string, c: string, d: Record<string, unknown>) => Promise<unknown>;
        };
        await anyDb.createDocument("rechly-db", "invoices", "i1", { userId: "user-a", status: "draft", totalGross: 10.29 });
        await anyDb.createDocument("rechly-db", "invoices", "i2", { userId: "user-a", status: "draft", totalGross: 5.18 });
        await anyDb.createDocument("rechly-db", "invoices", "i3", { userId: "user-a", status: "paid", totalGross: 0.1 });
        await anyDb.createDocument("rechly-db", "invoices", "i4", { userId: "user-a", status: "paid", totalGross: 0.2 });
        const stats = await getStats(db, "user-a");
        // Drafts are not open money: they count on their own line.
        assert.equal(stats.draft_amount, 15.47);
        assert.equal(stats.unpaid_amount, 0);
        assert.equal(stats.paid_amount, 0.3);
    });

    it("read+write scopes are advertised and granted (write tools ship together)", async () => {
        const meta = authorizationServerMetadata("https://rechly.de");
        assert.deepEqual(meta.scopes_supported, ["read", "write"]);
        const { db } = fakeDb();
        const client = await registerClient(db, "Claude", ["https://example.com/cb"]);
        const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        const challenge = createHash("sha256").update(verifier).digest("base64url");
        const { parseScopes } = await import("../src/lib/mcp/store");
        assert.deepEqual(parseScopes("read write"), ["read", "write"]);
        assert.deepEqual(parseScopes("read bogus"), ["read"]);
        assert.deepEqual(parseScopes(null), ["read"]);
        const code = await createAuthCode(db, {
            userId: "user-a", clientId: client.clientId, redirectUri: "https://example.com/cb",
            codeChallenge: challenge, scopes: parseScopes("read write"),
        });
        const issued = await consumeAuthCode(db, code, { clientId: client.clientId, redirectUri: "https://example.com/cb", codeVerifier: verifier });
        assert.deepEqual(issued?.scopes, ["read", "write"]);
    });
});

describe("CIMD clients + resource binding (ChatGPT)", () => {
    const doc = (overrides: Record<string, unknown> = {}) => ({
        client_id: "https://chatgpt.example/oauth/client.json",
        client_name: "ChatGPT",
        redirect_uris: ["https://chatgpt.example/callback"],
        token_endpoint_auth_methods: ["none", "private_key_jwt"],
        ...overrides,
    });
    const okFetch = (body: unknown) => (async () => ({ ok: true, text: async () => JSON.stringify(body) })) as unknown as typeof fetch;

    it("resolves a valid metadata document and caches it", async () => {
        let calls = 0;
        const counting = (async () => { calls += 1; return { ok: true, text: async () => JSON.stringify(doc()) }; }) as unknown as typeof fetch;
        const url = "https://chatgpt.example/oauth/client.json";
        assert.equal((await fetchCimdClient(url, counting))?.clientName, "ChatGPT");
        assert.equal((await fetchCimdClient(url, counting))?.clientId, url);
        assert.equal(calls, 1);
    });

    it("accepts ChatGPT's real document shape (singular default + _supported list)", async () => {
        // Verbatim shape of https://chatgpt.com/oauth/client.json: the
        // singular field says private_key_jwt, capability list includes none.
        const realDoc = {
            client_id: "https://chatgpt.example/oauth/chatgpt-real.json",
            client_name: "ChatGPT",
            redirect_uris: ["https://chatgpt.example/callback"],
            token_endpoint_auth_method: "private_key_jwt",
            token_endpoint_auth_methods_supported: ["none", "private_key_jwt"],
        };
        const client = await fetchCimdClient(realDoc.client_id, okFetch(realDoc));
        assert.equal(client?.clientName, "ChatGPT");
    });

    it("rejects identity mismatch, secret-only clients, and private hosts", async () => {
        assert.equal(await fetchCimdClient("https://x.example/c.json", okFetch(doc({ client_id: "https://other.example/c.json" }))), null);
        assert.equal(await fetchCimdClient("https://secret.example/oauth/client.json", okFetch(doc({ client_id: "https://secret.example/oauth/client.json", token_endpoint_auth_methods: ["client_secret_post"] }))), null);
        let fetched = false;
        const spy = (async () => { fetched = true; return { ok: true, text: async () => "{}" }; }) as unknown as typeof fetch;
        assert.equal(await fetchCimdClient("https://169.254.169.254/client.json", spy), null);
        assert.equal(fetched, false);
    });

    it("binds the OAuth resource indicator to this MCP endpoint", () => {
        assert.equal(isExpectedResource(null, "https://rechly.de"), true);
        assert.equal(isExpectedResource("https://rechly.de/api/mcp", "https://rechly.de"), true);
        assert.equal(isExpectedResource("https://rechly.de/api/mcp/", "https://rechly.de"), true);
        assert.equal(isExpectedResource("https://evil.example/mcp", "https://rechly.de"), false);
    });
});

describe("signed file links", () => {
    it("round-trips, and rejects tampering and expiry", () => {
        const token = signFileLink("test-secret", "user-a", "inv-1", 1_000_000);
        assert.deepEqual(verifyFileLink("test-secret", token, 1_000_001), { userId: "user-a", invoiceId: "inv-1" });
        assert.equal(verifyFileLink("other-secret", token, 1_000_001), null);
        assert.equal(verifyFileLink("test-secret", token, 1_000_000 + 16 * 60_000), null);
        assert.equal(verifyFileLink("test-secret", `${token}x`, 1_000_001), null);
    });
});

describe("write tools", () => {
    it("validates product/expense inputs and computes expense VAT split", async () => {
        const { createExpenseRecord, createProductRecord } = await writes;
        const { InvalidInputError } = await import("../src/lib/mcp/guard");
        const { db } = fakeDb();
        const anyDb = db as never;
        await assert.rejects(() => createProductRecord(anyDb, "user-a", { name: "X", price: -1, tax_rate_percent: 19 }), InvalidInputError);
        const product = await createProductRecord(anyDb, "user-a", { name: "Beratung", price: 100, tax_rate_percent: 19 });
        assert.ok(product.id);
        const expense = await createExpenseRecord(anyDb, "user-a", { vendor_name: "Hetzner", amount_gross: 119, date: "2026-01-15" });
        assert.equal(expense.amount_gross, 119);
        await assert.rejects(
            () => createExpenseRecord(anyDb, "user-a", { vendor_name: "X", amount_gross: 10, date: "15.01.2026" }),
            InvalidInputError,
        );
    });

    it("status changes need a valid transition and respect ownership", async () => {
        const { setInvoiceStatus, McpWriteError } = await writes;
        const { db } = fakeDb();
        const anyDb = db as unknown as { createDocument: (a: string, b: string, c: string, d: Record<string, unknown>) => Promise<unknown> };
        await anyDb.createDocument("rechly-db", "invoices", "inv-1", { userId: "user-a", status: "sent", invoiceNumber: "RE-1", totalGross: 119 });
        const preview = await setInvoiceStatus(db as never, "user-a", "inv-1", "paid", false);
        assert.equal(preview.applied, false);
        assert.equal(preview.currentStatus, "sent");
        const applied = await setInvoiceStatus(db as never, "user-a", "inv-1", "paid", true);
        assert.equal(applied.applied, true);
        await assert.rejects(() => setInvoiceStatus(db as never, "user-a", "inv-1", "sent", true), McpWriteError);
        await assert.rejects(() => setInvoiceStatus(db as never, "user-b", "inv-1", "cancelled", true), /not found/i);
    });

    it("creates a draft invoice with sequential number through the shared path", async () => {
        const { createInvoiceDraft } = await writes;
        const { db, tables } = fakeDb();
        const anyDb = db as unknown as { createDocument: (a: string, b: string, c: string, d: Record<string, unknown>) => Promise<unknown> };
        await anyDb.createDocument("rechly-db", "clients", "client-1", { userId: "user-a", name: "Ada GmbH" });
        await anyDb.createDocument("rechly-db", "user_company", "company-1", { userId: "user-a", name: "Me", nextInvoiceNumber: 7 });
        const created = await createInvoiceDraft(db as never, "user-a", {
            client_id: "client-1",
            items: [{ description: "Work", quantity: 2, price: 50, tax_rate_percent: 19 }],
        });
        assert.equal(created.status, "draft");
        assert.ok(created.invoiceNumber.length > 0);
        const second = await createInvoiceDraft(db as never, "user-a", {
            client_id: "client-1",
            items: [{ description: "More", quantity: 1, price: 10, tax_rate_percent: 19 }],
        });
        assert.notEqual(second.invoiceNumber, created.invoiceNumber);
        assert.equal(tables.get("invoice_items")!.size, 2);
        await assert.rejects(
            () => createInvoiceDraft(db as never, "user-b", { client_id: "client-1", items: [{ description: "X", quantity: 1, price: 1, tax_rate_percent: 19 }] }),
        );
    });
});

describe("dashboard MCP management", () => {
    it("exposes activity for exactly one user, newest first", async () => {
        const { listUserAuditActivity, logToolCall } = await import("../src/lib/mcp/audit");
        const { db } = fakeDb();
        const anyDb = db as never;
        await logToolCall(anyDb, { userId: "user-a", tool: "create_client", tokenKind: "personal", clientId: null, success: true, targetId: "client-1" });
        await logToolCall(anyDb, { userId: "user-b", tool: "create_invoice", tokenKind: "oauth_access", clientId: "client-b", success: true, targetId: "inv-b" });
        await logToolCall(anyDb, { userId: "user-a", tool: "get_invoice_pdf", tokenKind: "oauth_access", clientId: "client-a", success: false, targetId: "inv-a" });
        const rows = await listUserAuditActivity(db as never, "user-a", 1);
        assert.equal(rows.length, 1);
        assert.equal(rows[0].tool, "get_invoice_pdf");
        assert.equal(rows[0].success, false);
    });

    it("dashboard page carries expiry, activity, danger zone and all setup paths", () => {
        const component = readFileSync("src/components/mcp/AiConnectionsTab.tsx", "utf8");
        for (const required of [
            "expires_in_days", "/api/mcp/activity", "revokeAll", "Recent MCP actions", "Letzte MCP-Aktionen",
            "ChatGPT", "Claude", "Grok", "Gemini", "get_invoice_pdf", "set_invoice_status",
        ]) {
            assert.match(component, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
        }
        const tokensRoute = readFileSync("src/app/api/mcp/tokens/route.ts", "utf8");
        assert.match(tokensRoute, /export async function DELETE/);
        assert.match(tokensRoute, /PERSONAL_TOKEN_EXPIRY_DAYS/);
    });
});

describe("audit log + plugin packaging", () => {
    it("logToolCall stores who/what/success and never throws when the store is down", async () => {
        const { logToolCall, MCP_AUDIT } = await import("../src/lib/mcp/audit");
        const { db, tables } = fakeDb();
        await logToolCall(db as never, {
            userId: "user-a", tool: "create_invoice", tokenKind: "oauth_access",
            clientId: "client-1", success: true, targetId: "inv-9",
        });
        const rows = [...(tables.get(MCP_AUDIT)?.values() ?? [])];
        assert.equal(rows.length, 1);
        assert.equal(rows[0].tool, "create_invoice");
        assert.equal(rows[0].targetId, "inv-9");
        const broken = { createDocument: async () => { throw new Error("down"); } };
        await logToolCall(broken as never, { userId: "u", tool: "x", tokenKind: null, clientId: null, success: false });
    });

    it("ships a valid ChatGPT plugin package + repo marketplace", () => {
        const plugin = JSON.parse(readFileSync("plugins/rechly/plugin.json", "utf8")) as {
            name?: string;
            extensions?: { "com.openai"?: { interface?: { composerIcon?: string } } };
        };
        assert.equal(plugin.name, "rechly");
        const icon = plugin.extensions?.["com.openai"]?.interface?.composerIcon;
        assert.ok(icon, "icon declared");
        assert.ok(readFileSync(`plugins/rechly/${icon.replace("./", "")}`).length > 0, "icon file exists");
        const mcp = JSON.parse(readFileSync("plugins/rechly/mcp.json", "utf8")) as {
            mcpServers: Record<string, { type: string; url: string; extensions: { "com.openai": { auth: { type: string; client: { mode: string }; authorizationUrl?: string; tokenUrl?: string } } } }>;
        };
        const server = mcp.mcpServers.rechly;
        assert.equal(server.type, "streamable-http");
        assert.match(server.url, /^https:\/\/.*\/api\/mcp$/);
        const auth = server.extensions["com.openai"].auth;
        assert.equal(auth.type, "oauth");
        assert.equal(auth.client.mode, "cimd");
        // Directory review requires both OAuth endpoints declared explicitly.
        assert.match(auth.authorizationUrl ?? "", /^https:\/\/.*\/oauth\/authorize$/);
        assert.match(auth.tokenUrl ?? "", /^https:\/\/.*\/api\/oauth\/token$/);
        const marketplace = JSON.parse(readFileSync(".agents/plugins/marketplace.json", "utf8")) as {
            plugins: Array<{ name: string; source: { path: string } }>;
        };
        assert.equal(marketplace.plugins[0]?.source.path, "./plugins/rechly");
        assert.match(readFileSync("plugins/rechly/skills/rechly/SKILL.md", "utf8"), /name: rechly/);
        // Directory listing limits (OpenAI submission validation).
        const full = plugin as unknown as {
            extensions: { "com.openai": {
                interface: { displayName: string; shortDescription: string; defaultPrompt: string[] };
                publication: { translations?: Record<string, { subtitle?: string }> };
            } };
        };
        const iface = full.extensions["com.openai"].interface;
        assert.ok(iface.displayName.length <= 30, "displayName <= 30 chars");
        assert.ok(iface.shortDescription.length <= 30, "shortDescription <= 30 chars");
        assert.ok(iface.defaultPrompt.length <= 3, "at most 3 starter prompts");
        for (const [locale, entry] of Object.entries(full.extensions["com.openai"].publication.translations ?? {})) {
            assert.ok((entry.subtitle ?? "").length <= 30, `${locale} subtitle <= 30 chars`);
        }
    });
});

describe("documentation and footer regressions", () => {
    it("ships a complete MCP help guide linked from help content", async () => {
        const { HELP_GUIDES, getHelpGuide } = await import("../src/lib/help/guides");
        const guide = getHelpGuide("ki-assistenten-verbinden");
        assert.ok(guide, "MCP guide exists");
        assert.ok(guide.sections.length >= 15, "guide covers setup through troubleshooting");
        assert.ok(guide.sections.some((section) => section.id === "chatgpt"));
        assert.ok(guide.sections.some((section) => section.id === "grok-gemini"));
        assert.ok(guide.sections.some((section) => section.id === "werkzeuge"));
        assert.ok(guide.sections.some((section) => section.id === "fehlerbehebung"));
        assert.ok(HELP_GUIDES.some((entry) => entry.related.includes("ki-assistenten-verbinden")));
    });

    it("links the YouTube channel from the footer and the organization data", async () => {
        const { YOUTUBE_CHANNEL_URL } = await import("../src/lib/env");
        assert.equal(YOUTUBE_CHANNEL_URL, "https://www.youtube.com/@rechly_de");
        const footer = readFileSync("src/components/landing/Footer.tsx", "utf8");
        assert.match(footer, /href=\{YOUTUBE_CHANNEL_URL\} target="_blank" rel="noopener noreferrer"/);
        const jsonLd = readFileSync("src/components/seo/GlobalJsonLd.tsx", "utf8");
        assert.match(jsonLd, /sameAs: \[[^\]]*YOUTUBE_CHANNEL_URL/);
    });

    it("keeps help link colors inside content and hardens footer link colors", () => {
        const helpCss = readFileSync("src/app/hilfe/help.module.css", "utf8");
        assert.doesNotMatch(helpCss, /^\.root a \{/m);
        assert.match(helpCss, /^\.container a \{/m);
        const footerCss = readFileSync("src/components/landing/footer.module.css", "utf8");
        assert.match(footerCss, /\.footer \.brand \{[^}]*color: #fff;/s);
        assert.match(footerCss, /\.footer \.col a \{[^}]*color: #c9d6ea;/s);
        assert.match(footerCss, /\.footer \.github \{[^}]*color: #c9d6ea;/s);
    });

    it("publishes the MCP page and homepage entry without removing the guide", () => {
        const page = readFileSync("src/app/mcp/page.tsx", "utf8");
        assert.match(page, /path = "\/mcp"/);
        const home = readFileSync("src/components/landing/HomeLanding.tsx", "utf8");
        assert.match(home, /href: "\/mcp"/);
        const sitemap = readFileSync("src/app/sitemap.ts", "utf8");
        assert.match(sitemap, /url: "\/mcp"/);
        const footer = readFileSync("src/components/landing/Footer.tsx", "utf8");
        assert.match(footer, /href: "\/mcp"/);
    });
});

describe("schema collateral", () => {
    it("config declares both MCP collections server-only", () => {
        const config = JSON.parse(readFileSync("appwrite.config.json", "utf8")) as {
            tables: Array<{ $id: string; $permissions?: string[]; rowSecurity?: boolean }>;
        };
        for (const id of ["mcp_tokens", "mcp_oauth_clients", "mcp_audit"]) {
            const table = config.tables.find((t) => t.$id === id);
            assert.ok(table, `${id} in appwrite.config.json`);
            assert.deepEqual(table.$permissions ?? [], []);
            assert.equal(table.rowSecurity, true);
        }
        assert.match(readFileSync("scripts/migrate-mcp.mjs", "utf8"), /\$permissions\.length/);
    });
});
