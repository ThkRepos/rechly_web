import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-card-"));

async function withClient<T>(fn: (client: import("@modelcontextprotocol/sdk/client/index.js").Client) => Promise<T>): Promise<T> {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
    const db = getDesktopClients().databases;
    const server = createMcpServer(db as never, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const authInfo = { token: "t", clientId: "c", scopes: ["read", "write"], extra: { userId: "user-a", email: "a@example.invalid", name: "A" } };
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo } as never);
    const client = new Client({ name: "test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await fn(client);
    } finally {
        await client.close();
        await server.close();
    }
}

describe("invoice card (MCP Apps)", () => {
    it("is listed and readable as an MCP App resource", async () => {
        const { INVOICE_CARD_URI, MCP_APP_MIME_TYPE } = await import("../src/lib/mcp/invoiceCard");
        await withClient(async (client) => {
            const list = await client.listResources();
            const card = list.resources.find((r) => r.uri === INVOICE_CARD_URI);
            assert.ok(card);
            assert.equal(card.mimeType, MCP_APP_MIME_TYPE);
            const read = await client.readResource({ uri: INVOICE_CARD_URI });
            const html = (read.contents[0] as { text: string }).text;
            assert.match(html, /^<!DOCTYPE html>/);
        });
    });

    it("links the invoice tools to the card", async () => {
        const { INVOICE_CARD_URI } = await import("../src/lib/mcp/invoiceCard");
        await withClient(async (client) => {
            const { tools } = await client.listTools();
            for (const name of ["get_invoice", "create_invoice", "update_invoice_draft", "convert_offer_to_invoice", "create_credit_note", "create_correction_invoice"]) {
                const tool = tools.find((t) => t.name === name);
                assert.ok(tool, name);
                assert.equal((tool._meta as { ui?: { resourceUri?: string } })?.ui?.resourceUri, INVOICE_CARD_URI, name);
            }
            const plain = tools.find((t) => t.name === "list_clients");
            assert.equal(plain?._meta, undefined);
        });
    });

    it("annotates the tools honestly", async () => {
        await withClient(async (client) => {
            const { tools } = await client.listTools();
            const byName = new Map(tools.map((t) => [t.name, t]));
            // Overwrites client fields; the old values cannot be restored.
            assert.equal(byName.get("update_client")?.annotations?.destructiveHint, true);
            // Only returns a link; the user signs up on the web page.
            assert.equal(byName.get("get_signup_link")?.annotations?.readOnlyHint, true);
            assert.equal(byName.has("save_account"), false);
            const credit = byName.get("create_credit_note");
            assert.equal(JSON.stringify(credit?.inputSchema).includes("correction"), false);
            for (const t of tools) {
                assert.doesNotMatch(`${t.title ?? ""} ${t.description ?? ""}`, /\bfree\b|kostenlos/i, t.name);
            }
        });
    });

    it("keeps the card self-contained and renders data as text only", async () => {
        const { INVOICE_CARD_HTML } = await import("../src/lib/mcp/invoiceCard");
        assert.doesNotMatch(INVOICE_CARD_HTML, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
        assert.doesNotMatch(INVOICE_CARD_HTML, /<script[^>]+src=|<link[^>]+href=|@import|https?:\/\//);
        for (const method of ["ui/initialize", "ui/notifications/initialized", "ui/notifications/tool-result", "tools/call", "ui/open-link", "ui/notifications/size-changed"]) {
            assert.ok(INVOICE_CARD_HTML.includes(`"${method}"`), method);
        }
        // The regex in the page must survive the template literal escaping.
        assert.ok(INVOICE_CARD_HTML.includes("/^\\d{4}-\\d{2}-\\d{2}/"));
    });
});
