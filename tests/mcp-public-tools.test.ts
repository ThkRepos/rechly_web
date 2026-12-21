import { afterEach, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
// The token lookup of the route goes to the local test database, never to a real server.
process.env.RECHLY_DESKTOP = "1";
process.env.NEXT_PUBLIC_RECHLY_MCP_ENABLED = "1";
process.env.NEXT_PUBLIC_APP_URL = "https://rechly.test";
process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-public-"));

type Handler = (request: NextRequest) => Promise<Response>;
let POST: Handler;
let GET: Handler;
let nextIp = 1;

const rpc = (method: string, params: Record<string, unknown> = {}, id: number | string = 1) => ({ jsonrpc: "2.0", id, method, params });
const call = (name: string, args: Record<string, unknown> = {}, id = 1) => rpc("tools/call", { name, arguments: args }, id);

/** One request to the endpoint; every test request comes from its own address unless `ip` is given. */
function send(body: unknown, options: { token?: string; ip?: string; raw?: string } = {}): Promise<Response> {
    return POST(new NextRequest("https://rechly.test/api/mcp", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "x-forwarded-for": options.ip ?? `198.51.100.${nextIp++ % 250}`,
            ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
        body: options.raw ?? JSON.stringify(body),
    }));
}
const result = async (response: Response) => (await response.json()).result;
const toolJson = async (response: Response) => JSON.parse((await result(response)).content[0].text);

describe("MCP public tools: switched off", () => {
    before(async () => {
        ({ POST, GET } = (await import("../src/app/api/mcp/route")) as unknown as { POST: Handler; GET: Handler });
    });
    afterEach(() => { delete process.env.MCP_PUBLIC_TOOLS; });

    it("is off unless MCP_PUBLIC_TOOLS=1", async () => {
        const { isMcpPublicToolsEnabled } = await import("../src/lib/mcp/publicAccess");
        assert.equal(isMcpPublicToolsEnabled(), false);
        process.env.MCP_PUBLIC_TOOLS = "true";
        assert.equal(isMcpPublicToolsEnabled(), false);
        process.env.MCP_PUBLIC_TOOLS = "1";
        assert.equal(isMcpPublicToolsEnabled(), true);
    });

    it("every request without a token is refused, as before", async () => {
        for (const body of [rpc("initialize"), rpc("tools/list"), call("calculate_vat", { amount: 100 }), call("list_invoices")]) {
            const response = await send(body);
            assert.equal(response.status, 401, JSON.stringify(body));
            assert.match(response.headers.get("www-authenticate") ?? "", /resource_metadata=/);
        }
    });

    it("does not list the public tools or sign-in rules to signed-in users", async () => {
        const { createMcpServer } = await import("../src/lib/mcp/server");
        const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
        const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
        const server = createMcpServer({} as never, { issuer: "https://rechly.test" });
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        const client = new Client({ name: "test", version: "0.0.0" });
        await server.connect(serverTransport);
        await client.connect(clientTransport);
        const { tools } = await client.listTools();
        await client.close();
        assert.ok(!tools.some((tool) => tool.name === "preview_invoice"));
        assert.ok(tools.every((tool) => !(tool._meta as Record<string, unknown> | undefined)?.securitySchemes));
    });
});

describe("MCP public tools: switched on", () => {
    before(() => { process.env.MCP_PUBLIC_TOOLS = "1"; });

    it("lets an assistant connect and list every tool with its sign-in rule", async () => {
        const init = await send(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } }));
        assert.equal(init.status, 200);
        const info = await result(init);
        assert.match(info.instructions, /Without sign-in only preview_invoice/);

        const listed = await send(rpc("tools/list"));
        assert.equal(listed.status, 200);
        const { tools } = await result(listed) as { tools: Array<{ name: string; _meta?: { securitySchemes?: Array<{ type: string; scopes?: string[] }> } }> };
        const rule = (name: string) => tools.find((tool) => tool.name === name)?._meta?.securitySchemes;
        const { PUBLIC_TOOL_NAMES } = await import("../src/lib/mcp/publicTools");
        for (const name of PUBLIC_TOOL_NAMES) {
            assert.deepEqual(rule(name)?.map((scheme) => scheme.type), ["noauth", "oauth2"], name);
        }
        assert.deepEqual(rule("list_invoices"), [{ type: "oauth2", scopes: ["read"] }]);
        assert.deepEqual(rule("create_invoice"), [{ type: "oauth2", scopes: ["read", "write"] }]);
        // No tool is left without a rule, and only the three public ones run without sign-in.
        const open = tools.filter((tool) => tool._meta?.securitySchemes?.some((scheme) => scheme.type === "noauth")).map((tool) => tool.name).sort();
        assert.deepEqual(open, [...PUBLIC_TOOL_NAMES].sort());
        assert.ok(tools.every((tool) => tool._meta?.securitySchemes?.length));
    });

    it("previews an invoice without sign-in and stores nothing", async () => {
        const response = await send(call("preview_invoice", {
            client_name: "Kunde AG",
            items: [{ description: "Beratung", price: 100, quantity: 2 }, { description: "Buch", price: 24.9, tax_rate_percent: 7 }],
        }));
        assert.equal(response.status, 200);
        const preview = await toolJson(response);
        assert.equal(preview.preview, true);
        assert.equal(preview.saved, false);
        assert.equal(preview.invoice_number, undefined);
        assert.equal(preview.id, undefined);
        assert.equal(preview.subtotal, 224.9);
        assert.equal(preview.total_vat, 39.74);
        assert.equal(preview.total_gross, 264.64);
        assert.match(preview.note, /keine Rechnung/);
        assert.match(preview.assumptions.join(" "), /19 %/);
        assert.match(preview.next_steps.join(" "), /create_invoice/);
        assert.ok(preview.still_needed_for_an_invoice.length >= 3);
    });

    it("previews gross prices and Kleinunternehmer to the cent", async () => {
        const gross = await toolJson(await send(call("preview_invoice", {
            price_mode: "gross", items: [{ description: "Ticket", price: 9.99, quantity: 3 }, { description: "Workshop", price: 119 }],
        })));
        assert.equal(gross.total_gross, 148.97);
        assert.equal(gross.items[1].price_gross, 119);
        assert.equal(Math.round((gross.subtotal + gross.total_vat) * 100) / 100, 148.97);
        // The net unit price behind 9,99 € gross is shown readable, not with 15 decimals.
        assert.equal(gross.items[0].price, 8.395);
        assert.equal(gross.items[0].price_gross, 9.99);
        assert.equal(gross.items[0].total, 29.97);
        const small = await toolJson(await send(call("preview_invoice", { small_business: true, items: [{ description: "Beratung", price: 100 }] })));
        assert.equal(small.total_gross, 100);
        assert.equal(small.total_vat, 0);
        assert.match(small.assumptions.join(" "), /Kleinunternehmer/);
    });

    it("asks for what is missing instead of failing", async () => {
        const empty = await toolJson(await send(call("preview_invoice")));
        assert.equal(empty.status, "needs_input");
        const noPrice = await toolJson(await send(call("preview_invoice", { items: [{ description: "Beratung" }] })));
        assert.deepEqual(noPrice.missing.map((entry: { field: string }) => entry.field), ["items[0].price"]);
    });

    it("answers wrong input readably, like every other tool", async () => {
        const { PUBLIC_TOOL_NAMES } = await import("../src/lib/mcp/publicTools");
        for (const name of PUBLIC_TOOL_NAMES) {
            for (const args of [{}, { items: "viele", amount: "hundert", kind: 5 }, { unbekannt: true }]) {
                const response = await send(call(name, args));
                assert.equal(response.status, 200, name);
                const text = JSON.stringify(await result(response));
                assert.doesNotMatch(text, /MCP error|-32602|Input validation error|Invalid input: expected|received undefined/, `${name}: ${text.slice(0, 200)}`);
            }
        }
    });

    it("calculates VAT both ways", async () => {
        assert.deepEqual(
            (({ net, vat, gross }) => ({ net, vat, gross }))(await toolJson(await send(call("calculate_vat", { amount: 100 })))),
            { net: 100, vat: 19, gross: 119 },
        );
        assert.deepEqual(
            (({ net, vat, gross }) => ({ net, vat, gross }))(await toolJson(await send(call("calculate_vat", { amount: 107, amount_is: "gross", vat_rate_percent: 7 })))),
            { net: 100, vat: 7, gross: 107 },
        );
    });

    it("returns the checklist as hints with sources and no guarantees", async () => {
        const response = await send(call("invoice_checklist", { kind: "small_amount" }));
        const body = await toolJson(response);
        assert.equal(body.checklists.length, 1);
        assert.match(body.checklists[0].title, /250 €/);
        assert.match(body.note, /keine Steuer- oder Rechtsberatung/);
        const all = JSON.stringify(await toolJson(await send(call("invoice_checklist")))).toLowerCase();
        for (const banned of ["rechtssicher", "gobd-konform", "garantiert", "kostenlos"]) assert.ok(!all.includes(banned), banned);
    });

    it("refuses every tool that touches stored data with a sign-in challenge", async () => {
        const { createMcpServer } = await import("../src/lib/mcp/server");
        const source = (await import("node:fs")).readFileSync("src/lib/mcp/server.ts", "utf8");
        const protectedTools = [...source.matchAll(/registerTool\("([a-z_]+)"/g)].map((match) => match[1]);
        assert.ok(protectedTools.length >= 25 && createMcpServer);
        for (const name of protectedTools) {
            const response = await send(call(name, {}, 7));
            assert.equal(response.status, 401, name);
            const challenge = response.headers.get("www-authenticate") ?? "";
            assert.match(challenge, /^Bearer error="invalid_token"/, name);
            assert.match(challenge, /resource_metadata="https:\/\/rechly\.test\/\.well-known\/oauth-protected-resource"/, name);
            assert.match(challenge, /scope="read write"/, name);
            const body = await response.json();
            assert.equal(body.id, 7);
            assert.equal(body.result.isError, true);
            assert.deepEqual(body.result._meta["mcp/www_authenticate"], [challenge]);
        }
    });

    it("refuses anything else that is not on the open list", async () => {
        const refused: unknown[] = [
            call("delete_everything"),
            rpc("tools/call", {}),
            rpc("completion/complete"),
            rpc("sampling/createMessage"),
            [rpc("tools/list"), call("list_clients")],
            [],
            { jsonrpc: "2.0", id: 1, result: {} },
            "text",
            Array.from({ length: 9 }, (_, index) => call("calculate_vat", { amount: 1 }, index)),
        ];
        for (const body of refused) {
            const response = await send(body);
            assert.equal(response.status, 401, JSON.stringify(body).slice(0, 80));
        }
        assert.equal((await send(null, { raw: "{not json" })).status, 401);
    });

    it("treats an unknown or expired token like no token", async () => {
        assert.equal((await send(call("calculate_vat", { amount: 100 }), { token: "abgelaufen-oder-falsch" })).status, 200);
        assert.equal((await send(call("list_invoices"), { token: "abgelaufen-oder-falsch" })).status, 401);
    });

    it("answers GET without a token with 405, not with a sign-in challenge", async () => {
        const response = await GET(new NextRequest("https://rechly.test/api/mcp", { method: "GET", headers: { "x-forwarded-for": "198.51.100.251" } }));
        assert.equal(response.status, 405);
        assert.equal(response.headers.get("www-authenticate"), null);
    });

    it("refuses oversized requests before reading them in full", async () => {
        const big = call("preview_invoice", { items: [{ description: "x".repeat(40_000), price: 1 }] });
        assert.equal((await send(big)).status, 413);
    });

    it("limits anonymous tool calls per address", async () => {
        const { MCP_RATE_LIMITS } = await import("../src/lib/mcp/rateLimits");
        const ip = "203.0.113.77";
        let last = 200;
        for (let i = 0; i <= MCP_RATE_LIMITS.anonymousToolCalls; i++) {
            last = (await send(call("calculate_vat", { amount: 1 }), { ip })).status;
            if (last !== 200) break;
        }
        assert.equal(last, 429);
        // Another address is not affected.
        assert.equal((await send(call("calculate_vat", { amount: 1 }), { ip: "203.0.113.78" })).status, 200);
    });

    it("the gate is closed by default for unknown methods", async () => {
        const { isOpenRequest } = await import("../src/lib/mcp/publicAccess");
        assert.equal(isOpenRequest(rpc("initialize")), true);
        assert.equal(isOpenRequest(rpc("resources/read", { uri: "ui://rechly/invoice-card.html" })), true);
        assert.equal(isOpenRequest(call("preview_invoice")), true);
        assert.equal(isOpenRequest(call("get_invoice")), false);
        assert.equal(isOpenRequest(rpc("tools/call", { name: ["preview_invoice"] })), false);
        assert.equal(isOpenRequest(rpc("some/new-method")), false);
        assert.equal(isOpenRequest(null), false);
        assert.equal(isOpenRequest(undefined), false);
    });

    it("shows the preview in the card without asking for the account", async () => {
        const { INVOICE_CARD_HTML } = await import("../src/lib/mcp/invoiceCard");
        assert.match(INVOICE_CARD_HTML, /data\.preview === true/);
        assert.match(INVOICE_CARD_HTML, /Vorschau ohne Konto/);
        // whoami is only asked after a saved invoice was rendered, never at start-up.
        const start = INVOICE_CARD_HTML.slice(INVOICE_CARD_HTML.indexOf('request("ui/initialize"'));
        assert.doesNotMatch(start, /checkGuest\(\)/);
        const card = await send(rpc("resources/read", { uri: "ui://rechly/invoice-card.html" }));
        assert.equal(card.status, 200);
    });
});
