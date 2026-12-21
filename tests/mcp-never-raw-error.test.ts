import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-never-raw-"));

let db: Databases;
type Result = { isError?: boolean; content: Array<{ type?: string; text?: string }> };
type Tool = { name: string; description?: string; inputSchema: { required?: string[]; properties?: Record<string, unknown> } };

async function withClient<T>(userId: string, run: (client: import("@modelcontextprotocol/sdk/client/index.js").Client) => Promise<T>, database: Databases = db): Promise<T> {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const server = createMcpServer(database, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const authInfo = {
        token: "t", clientId: "c", scopes: ["read", "write"],
        extra: { userId, email: "a@example.invalid", name: "A", tokenKind: "oauth_access", clientId: "c", isGuest: false },
    };
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo } as never);
    const client = new Client({ name: "test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await run(client);
    } finally {
        await client.close();
        await server.close();
    }
}

const callTool = (name: string, args: Record<string, unknown> = {}, userId = "user-a", database?: Databases) =>
    withClient(userId, (client) => client.callTool({ name, arguments: args }) as Promise<Result>, database);
const listTools = () => withClient("user-a", async (client) => (await client.listTools()).tools as unknown as Tool[]);

const text = (result: Result) => result.content.map((part) => part.text ?? "").join("\n");
const ok = (result: Result) => {
    assert.ok(!result.isError, text(result));
    return JSON.parse(result.content[0]?.text ?? "null");
};

/** Text that must never reach a chat: SDK and schema dumps, database messages, stacks. */
const RAW = /MCP error|-32602|Input validation error|Invalid input: expected|received undefined|requested ID|AppwriteException|SQLITE|ZodError|\bat .+:\d+:\d+/;
const assertReadable = (result: Result, context: string) => {
    assert.ok(result.content.length > 0, `${context}: empty result`);
    assert.doesNotMatch(text(result), RAW, `${context}: ${text(result).slice(0, 300)}`);
};

const company = (userId: string, extra: Record<string, unknown> = {}) => ({
    userId, name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
    country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000", ...extra,
});
const client = (userId: string, name: string, city = "Hamburg") => ({
    userId, name, addressLine1: "Weg 2", postalCode: "20095", city, country: "DE",
});

describe("MCP: no raw error ever reaches the chat", () => {
    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        await db.createDocument("rechly-db", "user_company", "user-a-company", company("user-a"));
        await db.createDocument("rechly-db", "user_company", "user-k-company", company("user-k", { isSmallBusiness: true }));
        await db.createDocument("rechly-db", "clients", "c-baecker", client("user-a", "Bäckerei Sonnenschein OHG"));
        await db.createDocument("rechly-db", "clients", "c-design-hh", client("user-a", "Beispiel Design GmbH"));
        await db.createDocument("rechly-db", "clients", "c-design-b", client("user-a", "Beispiel Design Studio", "Berlin"));
        await db.createDocument("rechly-db", "clients", "c-klein", client("user-k", "Kunde AG"));
        await db.createDocument("rechly-db", "clients", "c-other", client("user-b", "Fremdkunde KG"));
    });

    it("advertises no required argument, so a call is never rejected before Rechly can ask", async () => {
        for (const tool of await listTools()) {
            assert.deepEqual(tool.inputSchema.required ?? [], [], `${tool.name} advertises required arguments`);
        }
    });

    it("answers every tool readably for empty, wrong-typed and unknown arguments", async () => {
        const tools = await listTools();
        assert.ok(tools.length >= 25, `only ${tools.length} tools`);
        for (const tool of tools) {
            const properties = Object.keys(tool.inputSchema.properties ?? {});
            const wrongTypes = Object.fromEntries(properties.map((key) => [key, { nested: ["x"] }]));
            const unknownIds = Object.fromEntries(properties.map((key) => [key, "gibt-es-nicht-4711"]));
            const attempts: Array<[string, Record<string, unknown>]> = [
                ["no arguments", {}],
                ["wrong types", wrongTypes],
                ["unknown ids", unknownIds],
                ["unknown argument", { ganz_anderes_feld: 1 }],
            ];
            for (const [label, args] of attempts) {
                assertReadable(await callTool(tool.name, args), `${tool.name} with ${label}`);
            }
        }
    });

    it("names the available tools when the assistant calls one that does not exist", async () => {
        const result = await callTool("delete_everything");
        assert.equal(result.isError, true);
        assertReadable(result, "unknown tool");
        assert.match(text(result), /create_invoice/);
    });

    it("answers a database failure with one fixed sentence and no internals", async () => {
        const broken = new Proxy({}, {
            get: () => async () => { throw new Error("connect ECONNREFUSED 10.0.0.5:443 (collection invoices_v2)"); },
        }) as unknown as Databases;
        for (const [tool, args] of [["list_invoices", {}], ["create_client", { name: "X", address_line1: "Y 1", postal_code: "10115", city: "Berlin" }]] as const) {
            const result = await callTool(tool, args, "user-a", broken);
            assert.equal(result.isError, true, tool);
            assert.doesNotMatch(text(result), /ECONNREFUSED|10\.0\.0\.5|invoices_v2/, tool);
            assert.match(text(result), /unexpected server error/, tool);
        }
    });
});

describe("MCP create_invoice: asks instead of failing", () => {
    it("asks for client and items when called with nothing", async () => {
        const result = ok(await callTool("create_invoice"));
        assert.equal(result.status, "needs_input");
        assert.equal(result.saved, false);
        const fields = result.missing.map((entry: { field: string }) => entry.field);
        assert.ok(fields.some((field: string) => field.startsWith("client")), JSON.stringify(fields));
        assert.ok(fields.some((field: string) => field.startsWith("items")), JSON.stringify(fields));
        for (const entry of result.missing) assert.ok(entry.ask.length > 5);
        const list = ok(await callTool("list_invoices"));
        assert.equal(list.total, 0);
    });

    it("asks for the price of a line that has none and saves nothing", async () => {
        const result = ok(await callTool("create_invoice", { client_id: "c-baecker", items: [{ description: "Beratung" }] }));
        assert.equal(result.status, "needs_input");
        assert.deepEqual(result.missing.map((entry: { field: string }) => entry.field), ["items[0].price"]);
        assert.equal(ok(await callTool("list_invoices")).total, 0);
    });

    it("finds the client by name and fills quantity, VAT and due date", async () => {
        const result = ok(await callTool("create_invoice", {
            client_name: "bäckerei",
            items: [{ description: "Beratung", price: 100 }],
            issue_date: "2026-12-01",
        }));
        assert.equal(result.status, "draft");
        assert.match(result.invoice_number, /^RE-/);
        assert.equal(result.total_gross, 119);
        assert.equal(result.items[0].quantity, 1);
        assert.equal(result.due_date, "2026-12-15");
        assert.ok(result.assumptions.length >= 3, JSON.stringify(result.assumptions));
        assert.match(result.assumptions.join(" "), /Bäckerei Sonnenschein OHG/);
        assert.match(result.assumptions.join(" "), /19/);
    });

    it("offers the matching clients when the name fits more than one", async () => {
        const result = ok(await callTool("create_invoice", { client_name: "Beispiel Design", items: [{ description: "Logo", price: 500 }] }));
        assert.equal(result.status, "needs_input");
        const options = result.missing[0].options.map((option: { client_id: string }) => option.client_id).sort();
        assert.deepEqual(options, ["c-design-b", "c-design-hh"]);
    });

    it("asks about an unknown client and never offers someone else's", async () => {
        for (const args of [{ client_name: "Fremdkunde" }, { client_id: "c-other" }, { client_id: "Fremdkunde KG" }]) {
            const result = ok(await callTool("create_invoice", { ...args, items: [{ description: "X", price: 1 }] }));
            assert.equal(result.status, "needs_input", JSON.stringify(args));
            assert.doesNotMatch(JSON.stringify(result.missing[0].options ?? []), /Fremdkunde|c-other/);
            assert.match(result.missing[0].ask, /create_client|angelegt/);
        }
    });

    it("uses no VAT for a Kleinunternehmer account and warns when VAT is forced", async () => {
        const plain = ok(await callTool("create_invoice", { client_id: "c-klein", items: [{ description: "Beratung", price: 100 }] }, "user-k"));
        assert.equal(plain.total_gross, 100);
        assert.equal(plain.items[0].tax_rate_percent, 0);
        assert.match(plain.assumptions.join(" "), /Kleinunternehmer/);
        const forced = ok(await callTool("create_invoice", {
            client_id: "c-klein", items: [{ description: "Beratung", price: 100, tax_rate_percent: 19 }],
        }, "user-k"));
        assert.equal(forced.total_gross, 119);
        assert.match(forced.warnings.join(" "), /§ 19|Kleinunternehmer/);
    });

    it("takes gross prices when asked", async () => {
        const result = ok(await callTool("create_invoice", {
            client_id: "c-baecker", items: [{ description: "Workshop", price: 119 }], price_mode: "gross",
        }));
        assert.equal(result.total_gross, 119);
        assert.equal(result.subtotal, 100);
        assert.equal(result.price_mode, "gross");
        assert.equal(result.items[0].price_gross, 119);
        assert.match(result.assumptions.join(" "), /Bruttopreise/);
        // Awkward gross prices must come out to the cent as well.
        const odd = ok(await callTool("create_invoice", {
            client_id: "c-baecker", price_mode: "gross",
            items: [{ description: "Ticket", price: 9.99, quantity: 3 }, { description: "Buch", price: 24.9, tax_rate_percent: 7 }],
        }));
        assert.equal(odd.total_gross, 54.87);
        assert.equal(Math.round((odd.subtotal + odd.total_vat) * 100) / 100, 54.87);
        // The net unit price is shown readable; the entered gross price exactly.
        const shown = ok(await callTool("get_invoice", { invoice_id: odd.id }));
        assert.equal(shown.items[0].price, 8.395);
        assert.equal(shown.items[0].price_gross, 9.99);
        assert.equal(shown.items[1].price, 23.271);
        assert.equal(shown.items[1].price_gross, 24.9);
    });

    it("shows gross prices on a quote the same way as on an invoice", async () => {
        const offer = ok(await callTool("create_offer", {
            client_id: "c-baecker", price_mode: "gross", allow_duplicate: true,
            items: [{ description: "Ticket", price: 9.99, quantity: 3 }],
        }));
        const shown = ok(await callTool("get_offer", { offer_id: offer.id }));
        assert.equal(shown.price_mode, "gross");
        assert.equal(shown.items[0].price, 8.395);
        assert.equal(shown.items[0].price_gross, 9.99);
        assert.equal(shown.total_gross, 29.97);
        // Net documents keep the entered price and get no gross fields.
        const net = ok(await callTool("create_offer", {
            client_id: "c-baecker", allow_duplicate: true, items: [{ description: "Beratung", price: 80.125 }],
        }));
        const netShown = ok(await callTool("get_offer", { offer_id: net.id }));
        assert.equal(netShown.items[0].price, 80.125);
        assert.equal("price_gross" in netShown.items[0], false);
        assert.equal("price_mode" in netShown, false);
    });

    it("returns the first draft for a repeated request and a second one only on purpose", async () => {
        const args = { client_id: "c-baecker", items: [{ description: "Wartung", price: 80 }], issue_date: "2026-12-02" };
        const first = ok(await callTool("create_invoice", args));
        const again = ok(await callTool("create_invoice", args));
        assert.equal(again.id, first.id);
        assert.equal(again.invoice_number, first.invoice_number);
        assert.equal(again.repeated, true);
        assert.match(again.note, /allow_duplicate/);
        const second = ok(await callTool("create_invoice", { ...args, allow_duplicate: true }));
        assert.notEqual(second.id, first.id);
        assert.notEqual(second.invoice_number, first.invoice_number);
    });

    it("treats the same request as a new invoice once the first one was changed", async () => {
        const args = { client_id: "c-baecker", items: [{ description: "Hosting", price: 20 }], issue_date: "2026-12-03" };
        const first = ok(await callTool("create_invoice", args));
        ok(await callTool("update_invoice_draft", { invoice_id: first.id, notes: "Danke" }));
        const next = ok(await callTool("create_invoice", args));
        assert.notEqual(next.id, first.id);
        assert.equal(next.repeated, undefined);
    });

    it("explains a wrong value inside a line instead of dumping the schema", async () => {
        const result = await callTool("create_invoice", { client_id: "c-baecker", items: [{ description: "X", price: "hundert" }] });
        assert.equal(result.isError, true);
        assertReadable(result, "wrong price type");
        const body = JSON.parse(result.content[0].text!);
        assert.equal(body.status, "invalid_input");
        assert.equal(body.invalid[0].field, "items[0].price");
        assert.match(body.invalid[0].problem, /number/);
    });

    it("create_offer asks and assumes the same way", async () => {
        const empty = ok(await callTool("create_offer"));
        assert.equal(empty.status, "needs_input");
        const offer = ok(await callTool("create_offer", { client_name: "Sonnenschein", items: [{ description: "Beratung", price: 100 }] }));
        assert.equal(offer.total_gross, 119);
        assert.ok(offer.assumptions.length >= 2);
    });
});

describe("MCP two-step changes need the code of their own preview", () => {
    let invoice: { id: string; invoice_number: string };
    let other: { id: string };

    before(async () => {
        invoice = ok(await callTool("create_invoice", { client_id: "c-baecker", items: [{ description: "Audit", price: 300 }], allow_duplicate: true }));
        other = ok(await callTool("create_invoice", { client_id: "c-baecker", items: [{ description: "Audit 2", price: 300 }], allow_duplicate: true }));
    });

    const status = async () => ok(await callTool("get_invoice", { invoice_id: invoice.id })).status;

    it("does not apply confirm=true without a preview code", async () => {
        const result = ok(await callTool("set_invoice_status", { invoice_id: invoice.id, status: "sent", confirm: true }));
        assert.equal(result.applied, false);
        assert.ok(result.confirmation_code);
        assert.match(result.next_step, /Not applied/);
        assert.equal(await status(), "draft");
    });

    it("refuses a made-up code and the code of another change", async () => {
        const otherPreview = ok(await callTool("set_invoice_status", { invoice_id: other.id, status: "sent" }));
        const paidPreview = ok(await callTool("set_invoice_status", { invoice_id: invoice.id, status: "paid" }));
        for (const code of ["abc.def", otherPreview.confirmation_code, paidPreview.confirmation_code]) {
            const result = ok(await callTool("set_invoice_status", { invoice_id: invoice.id, status: "sent", confirm: true, confirmation_code: code }));
            assert.equal(result.applied, false, code);
        }
        assert.equal(await status(), "draft");
    });

    it("applies the change with the code of its preview", async () => {
        const preview = ok(await callTool("set_invoice_status", { invoice_id: invoice.invoice_number, status: "sent" }));
        assert.equal(preview.applied, false);
        assert.equal(preview.invoice_number, invoice.invoice_number);
        const applied = ok(await callTool("set_invoice_status", {
            invoice_id: invoice.id, status: "sent", confirm: true, confirmation_code: preview.confirmation_code,
        }));
        assert.equal(applied.applied, true);
        assert.equal(await status(), "sent");
        // The code is bound to the old status and cannot be replayed.
        const replay = await callTool("set_invoice_status", {
            invoice_id: invoice.id, status: "sent", confirm: true, confirmation_code: preview.confirmation_code,
        });
        assert.equal(replay.isError, true);
        assertReadable(replay, "replayed status change");
    });

    it("codes expire", async () => {
        const { confirmationCode, verifyConfirmationCode, CONFIRMATION_TTL_MINUTES } = await import("../src/lib/mcp/confirm");
        const now = Date.parse("2026-12-20T10:00:00Z");
        const code = confirmationCode("secret", ["u", "status", "i"], now);
        assert.ok(verifyConfirmationCode("secret", ["u", "status", "i"], code, now + 60_000));
        assert.ok(!verifyConfirmationCode("secret", ["u", "status", "i"], code, now + (CONFIRMATION_TTL_MINUTES + 1) * 60_000));
        assert.ok(!verifyConfirmationCode("other", ["u", "status", "i"], code, now));
        assert.ok(!verifyConfirmationCode("secret", ["u", "status", "j"], code, now));
        assert.ok(!verifyConfirmationCode("secret", ["u", "status", "i"], undefined, now));
    });
});

describe("MCP company data: from an empty account to a PDF inside the chat", () => {
    const USER = "user-new";
    const full = {
        name: "Musterfirma GmbH", address_line1: "Teststraße 1", postal_code: "10115", city: "Berlin",
        email: "info@example.invalid", bank_iban: "DE89370400440532013000", tax_number: "12/345/67890",
    };

    it("says what is missing on an empty account", async () => {
        const profile = ok(await callTool("get_company", {}, USER));
        assert.equal(profile.exists, false);
        assert.equal(profile.ready_for_invoices, false);
        assert.ok(profile.missing.includes("IBAN"));
    });

    it("asks for the missing required fields and saves nothing", async () => {
        const result = ok(await callTool("update_company", { name: "Musterfirma GmbH", city: "Berlin" }, USER));
        assert.equal(result.status, "needs_input");
        assert.deepEqual(
            result.missing.map((entry: { field: string }) => entry.field).sort(),
            ["address_line1", "bank_iban", "email", "postal_code"],
        );
        assert.equal(ok(await callTool("get_company", {}, USER)).exists, false);
    });

    it("rejects a wrong IBAN in plain words", async () => {
        const result = await callTool("update_company", { ...full, bank_iban: "DE00123" }, USER);
        assert.equal(result.isError, true);
        assertReadable(result, "wrong IBAN");
        assert.match(text(result), /IBAN/);
    });

    it("previews first, saves with the code, and the invoice PDF then works", async () => {
        const preview = ok(await callTool("update_company", full, USER));
        assert.equal(preview.applied, false);
        assert.ok(preview.changes.some((change: { field: string; to: string }) => change.field === "bank_iban" && change.to === full.bank_iban));
        assert.equal(ok(await callTool("get_company", {}, USER)).exists, false);

        const unconfirmed = ok(await callTool("update_company", { ...full, confirm: true }, USER));
        assert.equal(unconfirmed.applied, false);
        const changed = ok(await callTool("update_company", { ...full, city: "Köln", confirm: true, confirmation_code: preview.confirmation_code }, USER));
        assert.equal(changed.applied, false, "a code must not confirm other values than the previewed ones");

        const saved = ok(await callTool("update_company", { ...full, confirm: true, confirmation_code: preview.confirmation_code }, USER));
        assert.equal(saved.applied, true);
        assert.equal(saved.ready_for_invoices, true);
        const profile = ok(await callTool("get_company", {}, USER));
        assert.equal(profile.name, "Musterfirma GmbH");
        assert.equal(profile.ready_for_invoices, true);

        ok(await callTool("create_client", { name: "Kunde AG", address_line1: "Weg 2", postal_code: "20095", city: "Hamburg" }, USER));
        const invoice = ok(await callTool("create_invoice", { client_name: "Kunde AG", items: [{ description: "Beratung", price: 100 }] }, USER));
        assert.deepEqual(invoice.next_steps.filter((step: string) => /Firmendaten/.test(step)), []);
        const pdf = await callTool("get_invoice_pdf", { invoice_id: invoice.invoice_number }, USER);
        assert.ok(!pdf.isError, text(pdf));
        assert.ok(pdf.content.some((part) => part.type === "resource"));
    });

    it("tells a new account which company data the PDF still needs", async () => {
        const fresh = "user-fresh";
        ok(await callTool("create_client", { name: "Kunde AG", address_line1: "Weg 2", postal_code: "20095", city: "Hamburg" }, fresh));
        const invoice = ok(await callTool("create_invoice", { client_name: "Kunde AG", items: [{ description: "Beratung", price: 100 }] }, fresh));
        assert.match(invoice.next_steps.join(" "), /update_company/);
        const pdf = await callTool("get_invoice_pdf", { invoice_id: invoice.id }, fresh);
        assert.equal(pdf.isError, true);
        assertReadable(pdf, "PDF without company data");
        assert.match(text(pdf), /update_company/);
    });
});

describe("MCP search and details", () => {
    before(async () => {
        ok(await callTool("create_product", { name: "Webdesign Stunde", price: 90 }));
        ok(await callTool("create_product", { name: "Hosting Paket", price: 15, vat_rate_percent: 19 }));
        ok(await callTool("create_expense", { vendor_name: "Bürobedarf Müller", amount_gross: 59.5 }));
        ok(await callTool("create_expense", { vendor_name: "Bahn AG", amount_gross: 119 }));
    });

    it("create_product uses the account's VAT rate when none is given", async () => {
        const products = ok(await callTool("list_products", { search: "webdesign" }));
        assert.equal(products.length, 1);
        assert.equal(products[0].vat_rate_percent ?? products[0].tax_rate_percent, 19);
    });

    it("finds products and expenses by text", async () => {
        assert.equal(ok(await callTool("list_products", { search: "gibt es nicht" })).length, 0);
        const expenses = ok(await callTool("list_expenses", { search: "müller" }));
        assert.equal(expenses.length, 1);
        assert.match(JSON.stringify(expenses[0]), /Bürobedarf Müller/);
    });

    it("fills an invoice line from a saved product", async () => {
        const [product] = ok(await callTool("list_products", { search: "Hosting" }));
        const invoice = ok(await callTool("create_invoice", { client_id: "c-baecker", items: [{ product_id: product.id, quantity: 3 }] }));
        assert.equal(invoice.items[0].description, "Hosting Paket");
        assert.equal(invoice.subtotal, 45);
    });

    it("finds quotes by number or client and shows one with its lines", async () => {
        const offer = ok(await callTool("create_offer", { client_id: "c-design-hh", items: [{ description: "Logo", price: 500 }, { description: "Visitenkarten", price: 80, quantity: 2 }] }));
        const byClient = ok(await callTool("list_offers", { query: "design gmbh" }));
        assert.ok(JSON.stringify(byClient).includes(offer.offer_number));
        assert.ok(!JSON.stringify(ok(await callTool("list_offers", { query: "sonnenschein-gibt-es-nicht" }))).includes(offer.offer_number));
        const detail = ok(await callTool("get_offer", { offer_id: offer.offer_number }));
        assert.equal(detail.items.length, 2);
        assert.equal(detail.items[1].quantity, 2);
        const missing = await callTool("get_offer", { offer_id: "AN-209901-999" });
        assert.equal(missing.isError, true);
        assertReadable(missing, "unknown quote");
        assert.match(text(missing), /nicht gefunden/);
        const foreign = await callTool("get_offer", { offer_id: offer.id }, "user-b");
        assert.equal(foreign.isError, true);
    });
});

describe("MCP server instructions", () => {
    it("put the rules that prevent mistakes into the first 512 characters", async () => {
        const { MCP_SERVER_INSTRUCTIONS } = await import("../src/lib/mcp/server");
        const head = MCP_SERVER_INSTRUCTIONS.slice(0, 512);
        for (const rule of ["needs_input", "draft", "confirm=true", "confirmation_code"]) {
            assert.ok(head.includes(rule), `first 512 characters lack "${rule}"`);
        }
    });
});
