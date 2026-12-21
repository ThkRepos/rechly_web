import { describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://localhost/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";
process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";

type Result = { isError?: boolean; content: Array<{ type?: string; text?: string }> };
type Doc = Record<string, unknown>;

/** Minimal in-memory Databases fake (equal/limit queries), enough for mcp_tokens and mcp_audit. */
function fakeDb() {
    const tables = new Map<string, Map<string, Doc>>();
    const table = (name: string) => {
        if (!tables.has(name)) tables.set(name, new Map());
        return tables.get(name)!;
    };
    let seq = 0;
    const db = {
        async createDocument(_db: string, col: string, id: string, data: Doc) {
            seq += 1;
            const docId = id === "unique()" ? `doc${seq}` : id;
            const doc = { $id: docId, $createdAt: new Date().toISOString(), ...data };
            table(col).set(docId, doc);
            return doc;
        },
        async getDocument(_db: string, col: string, id: string) {
            const doc = table(col).get(id);
            if (!doc) throw Object.assign(new Error("not found"), { code: 404 });
            return doc;
        },
        async updateDocument(_db: string, col: string, id: string, data: Doc) {
            const doc = table(col).get(id);
            if (!doc) throw Object.assign(new Error("not found"), { code: 404 });
            Object.assign(doc, data);
            return doc;
        },
        async listDocuments(_db: string, col: string, queries: string[] = []) {
            let docs = [...table(col).values()];
            for (const raw of queries) {
                const q = JSON.parse(raw) as { method: string; attribute?: string; values?: unknown[] };
                if (q.method === "equal") docs = docs.filter((d) => (q.values ?? []).includes(d[q.attribute!]));
                else if (q.method === "limit") docs = docs.slice(0, Number(q.values?.[0] ?? 25));
            }
            return { total: docs.length, documents: docs };
        },
    };
    return { db, tables };
}

interface Grant { access: string; refresh: string; accessId: string }

/** One OAuth grant (access + refresh token) for a user and client, written as the store writes it. */
async function grant(db: ReturnType<typeof fakeDb>["db"], userId: string, clientId: string, tag: string): Promise<Grant> {
    const { hashSecret } = await import("../src/lib/mcp/store");
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const access = `rchly_mcp_at_${tag}_secretvalue`;
    const refresh = `rchly_mcp_rt_${tag}_secretvalue`;
    const accessId = `at${tag}`;
    await db.createDocument("rechly-db", "mcp_tokens", accessId, {
        userId, tokenHash: hashSecret(access), kind: "oauth_access", clientId, scopes: "read write", expiresAt: later, revoked: false,
    });
    await db.createDocument("rechly-db", "mcp_tokens", `rt${tag}`, {
        userId, tokenHash: hashSecret(refresh), kind: "oauth_refresh", clientId, scopes: "read write", expiresAt: later, revoked: false,
    });
    return { access, refresh, accessId };
}

interface Caller {
    userId?: string;
    tokenId?: string | null;
    tokenKind?: string;
    clientId?: string;
    scopes?: string[];
    isGuest?: boolean;
    guestDeletesAt?: string | null;
}

async function callTool(db: unknown, name: string, args: Record<string, unknown>, caller: Caller): Promise<Result> {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const server = createMcpServer(db as never, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const authInfo = {
        token: "t", clientId: caller.clientId ?? "c", scopes: caller.scopes ?? ["read", "write"],
        extra: {
            userId: caller.userId ?? "user-a",
            email: caller.isGuest ? null : "a@example.invalid",
            name: "A",
            tokenKind: caller.tokenKind ?? "oauth_access",
            tokenId: caller.tokenId ?? null,
            clientId: caller.clientId ?? "c",
            isGuest: caller.isGuest ?? false,
            guestDeletesAt: caller.guestDeletesAt ?? null,
        },
    };
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo } as never);
    const client = new Client({ name: "test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await client.callTool({ name, arguments: args }) as Result;
    } finally {
        await client.close();
        await server.close();
    }
}

const text = (result: Result) => result.content.map((part) => part.text ?? "").join("\n");
const ok = (result: Result) => {
    assert.ok(!result.isError, text(result));
    return JSON.parse(result.content[0]?.text ?? "null");
};

describe("MCP: sign_out", () => {
    it("preview changes nothing; only the previewed code signs this app out", async () => {
        const { db } = fakeDb();
        const { resolveBearerToken, rotateRefreshToken } = await import("../src/lib/mcp/store");
        const claude = await grant(db, "user-a", "https://claude.ai/client", "claude");
        const chatgpt = await grant(db, "user-a", "https://chatgpt.com/client", "chatgpt");
        const other = await grant(db, "user-b", "https://claude.ai/client", "otheruser");
        const caller = { tokenId: claude.accessId, clientId: "https://claude.ai/client" };

        const preview = ok(await callTool(db, "sign_out", {}, caller));
        assert.equal(preview.applied, false);
        assert.equal(preview.needs_confirmation, true);
        assert.equal(preview.account, "a@example.invalid");
        assert.match(preview.confirmation_code, /\./);
        assert.equal(preview.warning, undefined);
        assert.ok(await resolveBearerToken(db as never, claude.access), "preview keeps the sign-in");

        const noCode = ok(await callTool(db, "sign_out", { confirm: true }, caller));
        assert.equal(noCode.applied, false);
        assert.match(noCode.next_step, /Not applied/);
        assert.ok(await resolveBearerToken(db as never, claude.access), "confirm without code keeps the sign-in");

        const done = ok(await callTool(db, "sign_out", { confirm: true, confirmation_code: preview.confirmation_code }, caller));
        assert.equal(done.applied, true);
        assert.equal(done.signed_out, true);
        assert.equal(await resolveBearerToken(db as never, claude.access), null, "access token revoked");
        assert.equal(await rotateRefreshToken(db as never, claude.refresh, "https://claude.ai/client"), null, "refresh cannot bring it back");
        assert.ok(await resolveBearerToken(db as never, chatgpt.access), "another app stays signed in");
        assert.ok(await resolveBearerToken(db as never, other.access), "another user is untouched");
    });

    it("a code from one sign-in does not sign out another", async () => {
        const { db } = fakeDb();
        const { resolveBearerToken } = await import("../src/lib/mcp/store");
        const first = await grant(db, "user-a", "https://claude.ai/client", "first");
        const second = await grant(db, "user-a", "https://chatgpt.com/client", "second");
        const preview = ok(await callTool(db, "sign_out", {}, { tokenId: first.accessId }));
        const wrong = ok(await callTool(db, "sign_out", { confirm: true, confirmation_code: preview.confirmation_code }, { tokenId: second.accessId }));
        assert.equal(wrong.applied, false);
        assert.ok(await resolveBearerToken(db as never, second.access));
        assert.ok(await resolveBearerToken(db as never, first.access));
    });

    it("works on a read-only connection", async () => {
        const { db } = fakeDb();
        const { resolveBearerToken } = await import("../src/lib/mcp/store");
        const readOnly = await grant(db, "user-a", "https://claude.ai/client", "readonly");
        const caller = { tokenId: readOnly.accessId, scopes: ["read"] };
        const preview = ok(await callTool(db, "sign_out", {}, caller));
        assert.equal(preview.note, undefined, "no read-only note: signing out needs no write access");
        const done = ok(await callTool(db, "sign_out", { confirm: true, confirmation_code: preview.confirmation_code }, caller));
        assert.equal(done.signed_out, true);
        assert.equal(await resolveBearerToken(db as never, readOnly.access), null);
    });

    it("warns a guest that the trial cannot be opened again", async () => {
        const { db } = fakeDb();
        const guest = await grant(db, "guest-1", "https://chatgpt.com/client", "guest");
        const preview = ok(await callTool(db, "sign_out", {}, {
            userId: "guest-1", tokenId: guest.accessId, isGuest: true, guestDeletesAt: "2027-01-20T10:00:00.000Z",
        }));
        assert.equal(preview.account, "Testkonto ohne Anmeldung");
        assert.match(preview.warning, /nicht wieder öffnen/);
        assert.match(preview.warning, /2027-01-20/);
        assert.match(preview.warning, /get_signup_link/);
    });

    it("leaves personal access tokens alone", async () => {
        const { db } = fakeDb();
        const { createPersonalToken, resolveBearerToken } = await import("../src/lib/mcp/store");
        const { id, token } = await createPersonalToken(db as never, "user-a", "laptop", ["read", "write"]);
        const result = ok(await callTool(db, "sign_out", { confirm: true }, { tokenKind: "personal", tokenId: id }));
        assert.equal(result.signed_out, false);
        assert.match(result.note, /personal access token/);
        assert.ok(await resolveBearerToken(db as never, token));
    });

    it("is marked destructive (a trial cannot be opened again)", async () => {
        const { createMcpServer } = await import("../src/lib/mcp/server");
        const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
        const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
        const server = createMcpServer(fakeDb().db as never, { issuer: "https://rechly.test" });
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        const client = new Client({ name: "test", version: "0.0.0" });
        await server.connect(serverTransport);
        await client.connect(clientTransport);
        try {
            const tool = (await client.listTools()).tools.find((t) => t.name === "sign_out");
            assert.equal(tool?.annotations?.destructiveHint, true);
            assert.equal(tool?.annotations?.readOnlyHint, false);
        } finally {
            await client.close();
            await server.close();
        }
    });

    it("whoami does not show the token id", async () => {
        const { db } = fakeDb();
        const me = ok(await callTool(db, "whoami", {}, { tokenId: "atsecretid" }));
        assert.equal(me.tokenId, undefined);
        assert.equal(JSON.stringify(me).includes("atsecretid"), false);
    });
});
