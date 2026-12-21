import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-guest-"));

let db: Databases;
type Result = { isError?: boolean; content: Array<{ text?: string }> };

type RestArgs = Parameters<typeof rawCall> extends [string, Record<string, unknown>, ...infer R] ? R : never;

async function rawCall(name: string, args: Record<string, unknown>, userId: string, guest: unknown): Promise<Result> {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const server = createMcpServer(db, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const extra: Record<string, unknown> = { userId, email: guest === true ? null : "a@example.invalid", name: null, tokenKind: "oauth_access", clientId: "c" };
    if (guest !== undefined) extra.isGuest = guest;
    if (guest === true) extra.guestDeletesAt = "2026-12-23T12:00:00.000Z";
    const authInfo = { token: "t", clientId: "c", scopes: ["read", "write"], extra };
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo } as never);
    const client = new Client({ name: "test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return (await client.callTool({ name, arguments: args })) as Result;
    } finally {
        await client.close();
        await server.close();
    }
}

/**
 * Status changes take two calls (preview, then confirm with the code of the
 * preview). Tests that just need the status changed go through both here.
 */
async function callTool(name: string, args: Record<string, unknown>, ...rest: RestArgs): Promise<Result> {
    if (name !== "set_invoice_status" || args.confirm !== true || args.confirmation_code) return rawCall(name, args, ...rest);
    const preview = await rawCall(name, { ...args, confirm: undefined }, ...rest);
    if (preview.isError) return preview;
    const code = JSON.parse(preview.content[0]?.text ?? "{}").confirmation_code;
    return rawCall(name, code ? { ...args, confirmation_code: code } : args, ...rest);
}

const json = (result: Result) => JSON.parse(result.content[0]?.text ?? "null");

async function seedUser(userId: string) {
    await db.createDocument("rechly-db", "user_company", `${userId}-company`, {
        userId, name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
        country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000",
    });
    await db.createDocument("rechly-db", "clients", `${userId}-client`, {
        userId, name: "Kunde AG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
    });
}

const invoiceArgs = (userId: string) => ({
    client_id: `${userId}-client`,
    items: [{ description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 }],
    // The same invoice several times in a row is what these tests want.
    allow_duplicate: true,
});

describe("MCP guest trial", () => {
    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        for (const user of ["guest-a", "user-full", "user-unknown"]) await seedUser(user);
    });

    it("refuses the 6th invoice for a guest without upsell wording", async () => {
        for (let i = 0; i < 5; i += 1) {
            const ok = await callTool("create_invoice", invoiceArgs("guest-a"), "guest-a", true);
            assert.ok(!ok.isError, JSON.stringify(ok.content));
        }
        const refused = await callTool("create_invoice", invoiceArgs("guest-a"), "guest-a", true);
        assert.equal(refused.isError, true);
        const text = refused.content[0]?.text ?? "";
        assert.match(text, /höchstens 5 Rechnungen/);
        assert.match(text, /get_signup_link/);
        assert.doesNotMatch(text, /upgrade|pro\b|preis/i);
    });

    it("does not limit a normal account", async () => {
        for (let i = 0; i < 6; i += 1) {
            const ok = await callTool("create_invoice", invoiceArgs("user-full"), "user-full", false);
            assert.ok(!ok.isError, JSON.stringify(ok.content));
        }
    });

    it("treats an unknown guest flag as a normal account", async () => {
        for (let i = 0; i < 6; i += 1) {
            const ok = await callTool("create_invoice", invoiceArgs("user-unknown"), "user-unknown", undefined);
            assert.ok(!ok.isError, JSON.stringify(ok.content));
        }
    });

    it("refuses the 11th client for a guest", async () => {
        // guest-a already has one client from the seed.
        for (let i = 0; i < 9; i += 1) {
            const ok = await callTool("create_client", { name: `K${i}`, address_line1: "Weg 1", postal_code: "10115", city: "Berlin" }, "guest-a", true);
            assert.ok(!ok.isError, JSON.stringify(ok.content));
        }
        const refused = await callTool("create_client", { name: "K10", address_line1: "Weg 1", postal_code: "10115", city: "Berlin" }, "guest-a", true);
        assert.equal(refused.isError, true);
        assert.match(refused.content[0]?.text ?? "", /höchstens 10 Kunden/);
    });

    it("blocks marking a guest invoice as sent, allows paid", async () => {
        const list = json(await callTool("list_invoices", { status: "draft" }, "guest-a", true)) as { invoices: Array<{ id: string }> };
        const id = list.invoices[0].id;
        const sent = await callTool("set_invoice_status", { invoice_id: id, status: "sent", confirm: true }, "guest-a", true);
        assert.equal(sent.isError, true);
        assert.match(sent.content[0]?.text ?? "", /Testkonto/);
        const sentPreview = await callTool("set_invoice_status", { invoice_id: id, status: "sent" }, "guest-a", true);
        assert.equal(sentPreview.isError, true);
        const paid = await callTool("set_invoice_status", { invoice_id: id, status: "paid", confirm: true }, "guest-a", true);
        assert.ok(!paid.isError, JSON.stringify(paid.content));
    });

    it("whoami reports guest usage and deletion date", async () => {
        const me = json(await callTool("whoami", {}, "guest-a", true));
        assert.equal(me.is_guest, true);
        assert.deepEqual(me.usage.invoices, { used: 5, limit: 5 });
        assert.equal(me.deletes_at, "2026-12-23T12:00:00.000Z");
        const full = json(await callTool("whoami", {}, "user-full", false));
        assert.equal(full.is_guest, false);
        assert.equal(full.usage, undefined);
    });
});

describe("guest retention", () => {
    it("keeps AI guests 7 days from first connection, others 24 h", async () => {
        const { guestDeletionDate, isGuestExpired } = await import("../src/lib/mcp/guest");
        const created = "2026-12-01T00:00:00.000Z";
        assert.equal(guestDeletionDate({}, created).toISOString(), "2026-12-02T00:00:00.000Z");
        assert.equal(guestDeletionDate({ mcpGuestSince: "2026-12-01T23:00:00.000Z" }, created).toISOString(), "2026-12-08T23:00:00.000Z");
        const now = Date.parse("2026-12-05T00:00:00.000Z");
        assert.equal(isGuestExpired({ email: "", prefs: {}, $createdAt: created }, now), true);
        assert.equal(isGuestExpired({ email: "", prefs: { mcpGuestSince: "2026-12-01T23:00:00.000Z" }, $createdAt: created }, now), false);
        assert.equal(isGuestExpired({ email: "a@example.invalid", prefs: {}, $createdAt: created }, now), false);
    });
});

describe("get_signup_link tool", () => {
    before(async () => {
        process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";
    });

    it("gives guests a signed link for their own user id", async () => {
        const result = await callTool("get_signup_link", {}, "guest-a", true);
        assert.ok(!result.isError, JSON.stringify(result.content));
        const body = json(result);
        assert.match(body.signup_url, /^https:\/\/rechly\.test\/konto-sichern\?t=/);
        const { verifyAccountLink } = await import("../src/lib/mcp/accountLinks");
        const token = decodeURIComponent(body.signup_url.split("t=")[1]);
        assert.deepEqual(verifyAccountLink(process.env.MCP_FILE_SIGNING_SECRET!, token), { userId: "guest-a" });
    });

    it("tells normal accounts there is nothing to save", async () => {
        const body = json(await callTool("get_signup_link", {}, "user-full", false));
        assert.equal(body.is_guest, false);
        assert.equal(body.signup_url, undefined);
    });
});
