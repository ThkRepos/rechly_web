import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-update-"));

const USER = "user-a";
let db: Databases;

async function callTool(name: string, args: Record<string, unknown>, userId = USER) {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const server = createMcpServer(db, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const authInfo = {
        token: "t", clientId: "c", scopes: ["read", "write"],
        extra: { userId, email: "a@example.invalid", name: "A", tokenKind: "oauth_access", clientId: "c" },
    };
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo } as never);
    const client = new Client({ name: "test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        if (name === "__list__") return (await client.listTools()) as never;
        return (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text?: string }> };
    } finally {
        await client.close();
        await server.close();
    }
}

const json = (result: { content: Array<{ text?: string }> }) => JSON.parse(result.content[0].text!);

async function createDraft(userId = USER) {
    const result = await callTool("create_invoice", {
        client_id: `${userId}-client`,
        items: [{ description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 }],
        allow_duplicate: true,
    }, userId);
    assert.ok(!result.isError, JSON.stringify(result.content));
    return json(result) as { id: string; invoice_number: string };
}

describe("MCP update_invoice_draft (B3)", () => {
    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        for (const user of [USER, "user-b"]) {
            await db.createDocument("rechly-db", "user_company", `${user}-company`, {
                userId: user, name: "Beispiel GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
                country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000",
            });
            await db.createDocument("rechly-db", "clients", `${user}-client`, {
                userId: user, name: "Kunde AG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
            });
        }
    });

    it("takes a Skonto on create, changes and removes it on update, and records a payment with it", async () => {
        const items = [{ description: "Beratung", quantity: 10, price: 100, tax_rate_percent: 19 }];
        const asked = json(await callTool("create_invoice", { client_id: `${USER}-client`, items, allow_duplicate: true, skonto_percent: 2 }));
        assert.equal(asked.status, "needs_input");
        assert.equal(asked.missing[0].field, "skonto_days");

        const draft = json(await callTool("create_invoice", {
            client_id: `${USER}-client`, items, allow_duplicate: true, issue_date: "2026-12-01", due_date: "2026-12-31", skonto_percent: 2, skonto_days: 10,
        }));
        const read = async () => json(await callTool("get_invoice", { invoice_id: draft.id }));
        assert.deepEqual((await read()).skonto, { percent: 2, days: 10, until: "2026-12-11", amount: 23.8, payable: 1166.2 });

        // Other changes keep it, one value alone keeps the other, 0 removes it.
        await callTool("update_invoice_draft", { invoice_id: draft.id, notes: "Danke" });
        assert.equal((await read()).skonto.days, 10);
        assert.equal(json(await callTool("update_invoice_draft", { invoice_id: draft.id, skonto_percent: 3 })).skonto.payable, 1154.3);
        await callTool("update_invoice_draft", { invoice_id: draft.id, skonto_percent: 0 });
        assert.equal((await read()).skonto, undefined);
        const refused = await callTool("set_invoice_status", { invoice_id: draft.id, status: "paid", with_skonto: true });
        assert.match(JSON.stringify(refused.content), /kein Skonto/);

        await callTool("update_invoice_draft", { invoice_id: draft.id, skonto_percent: 2, skonto_days: 10 });
        const preview = json(await callTool("set_invoice_status", { invoice_id: draft.id, status: "paid", with_skonto: true }));
        assert.match(JSON.stringify(preview), /1166\.2/);
        // The code is for the payment that was shown, not for the full amount.
        const other = json(await callTool("set_invoice_status", { invoice_id: draft.id, status: "paid", confirm: true, confirmation_code: preview.confirmation_code }));
        assert.notEqual((await read()).status, "paid", JSON.stringify(other));
        await callTool("set_invoice_status", { invoice_id: draft.id, status: "paid", with_skonto: true, confirm: true, confirmation_code: preview.confirmation_code });
        const paid = await read();
        assert.equal(paid.status, "paid");
        assert.equal(paid.skonto.deducted, 23.8);
    });

    it("adds a line and returns recalculated totals", async () => {
        const draft = await createDraft();
        const result = await callTool("update_invoice_draft", {
            invoice_id: draft.id,
            add_items: [{ description: "Übersetzung", quantity: 2, price: 25, tax_rate_percent: 7 }],
        });
        assert.ok(!result.isError, JSON.stringify(result.content));
        const out = json(result);
        assert.equal(out.lines, 2);
        assert.equal(out.subtotal, 150);
        assert.equal(out.total_vat, 22.5);
        assert.equal(out.total_gross, 172.5);
        const invoice = json(await callTool("get_invoice", { invoice_id: draft.invoice_number }));
        assert.deepEqual(invoice.items.map((i: { line: number; description: string }) => [i.line, i.description]), [
            [1, "Beratung"],
            [2, "Übersetzung"],
        ]);
    });

    it("changes and removes lines by their number", async () => {
        const draft = await createDraft();
        await callTool("update_invoice_draft", {
            invoice_id: draft.id,
            add_items: [{ description: "Reisekosten", quantity: 1, price: 40, tax_rate_percent: 19 }],
        });
        const result = await callTool("update_invoice_draft", {
            invoice_id: draft.invoice_number,
            update_items: [{ line: 2, quantity: 3 }],
            remove_lines: [1],
            due_date: "2027-01-31",
        });
        assert.ok(!result.isError, JSON.stringify(result.content));
        const out = json(result);
        assert.equal(out.lines, 1);
        assert.equal(out.total_gross, 142.8);
        const doc = await db.getDocument("rechly-db", "invoices", draft.id);
        assert.equal(String(doc.dueDate).slice(0, 10), "2027-01-31");
    });

    it("0 % lines: warns without a reason, stores the reason and keeps it on later edits", async () => {
        const items = [{ description: "Softwareentwicklung", quantity: 1, price: 100, tax_rate_percent: 0 }];
        const draft = json(await callTool("create_invoice", { client_id: `${USER}-client`, items, allow_duplicate: true }));
        assert.match(draft.warnings.join(" "), /zero_vat_reason/);
        assert.equal("zero_vat_reason" in draft, false);

        const changed = json(await callTool("update_invoice_draft", { invoice_id: draft.id, zero_vat_reason: "reverse_charge" }));
        assert.equal(changed.warnings, undefined);
        // Another edit, and one from a client that sends no e_invoice, keep the reason.
        await callTool("update_invoice_draft", { invoice_id: draft.id, notes: "Danke" });
        const { updateDraftInvoiceRecord } = await import("../src/lib/server/invoiceWrite");
        await updateDraftInvoiceRecord(db, USER, await db.getDocument("rechly-db", "invoices", draft.id) as never, { client_id: `${USER}-client`, items });
        assert.equal(json(await callTool("get_invoice", { invoice_id: draft.id })).zero_vat_reason, "reverse_charge");

        const exempt = json(await callTool("create_invoice", {
            client_id: `${USER}-client`, items, zero_vat_reason: "exempt", zero_vat_note: "Steuerfrei nach § 4 Nr. 21 UStG", allow_duplicate: true,
        }));
        assert.equal(exempt.zero_vat_note, "Steuerfrei nach § 4 Nr. 21 UStG");
        assert.doesNotMatch(exempt.warnings.join(" "), /zero_vat_reason/);
    });

    it("0 % lines: the customer's default reason applies to new invoices", async () => {
        await db.createDocument("rechly-db", "clients", `${USER}-austria`, {
            userId: USER, name: "Muster Software GmbH", addressLine1: "Beispielgasse 5", postalCode: "1010", city: "Wien", country: "Österreich",
            vatId: "ATU12345678", eInvoiceData: JSON.stringify({ zero_vat: { reason: "reverse_charge" } }),
        });
        const draft = json(await callTool("create_invoice", {
            client_id: `${USER}-austria`, items: [{ description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 0 }],
        }));
        assert.equal(draft.zero_vat_reason, "reverse_charge");
        assert.doesNotMatch(draft.warnings.join(" "), /zero_vat_reason/);
    });

    it("refuses issued invoices (GoBD)", async () => {
        const draft = await createDraft();
        await db.updateDocument("rechly-db", "invoices", draft.id, { status: "sent" });
        const result = await callTool("update_invoice_draft", {
            invoice_id: draft.id,
            add_items: [{ description: "Nachtrag", quantity: 1, price: 10, tax_rate_percent: 19 }],
        });
        assert.equal(result.isError, true);
        assert.match(result.content[0].text!, /festgeschrieben \(GoBD\)/);
        const items = await db.listDocuments("rechly-db", "invoice_items", []);
        assert.equal(items.documents.filter((i) => i.invoiceId === draft.id).length, 1);
    });

    it("refuses another user's invoice", async () => {
        const other = await createDraft("user-b");
        const result = await callTool("update_invoice_draft", {
            invoice_id: other.id,
            add_items: [{ description: "X", quantity: 1, price: 10, tax_rate_percent: 19 }],
        });
        assert.equal(result.isError, true);
        assert.match(result.content[0].text!, /nicht gefunden/);
    });

    it("rejects invalid input", async () => {
        const draft = await createDraft();
        const cases: Array<[Record<string, unknown>, RegExp]> = [
            [{ remove_lines: [5] }, /line 5 does not exist/],
            [{ remove_lines: [1] }, /at least one line/],
            [{ update_items: [{ line: 1, description: "   " }] }, /is required and must not be empty/],
            [{ due_date: "31.01.2027" }, /dates are YYYY-MM-DD/],
            [{ due_date: "2027-02-30" }, /is not a date that exists/],
        ];
        for (const [change, message] of cases) {
            const result = await callTool("update_invoice_draft", { invoice_id: draft.id, ...change });
            assert.equal(result.isError, true, JSON.stringify(change));
            assert.match(result.content.map((c) => c.text).join(" "), message, JSON.stringify(change));
        }
        // Nothing to change is a question, not an error.
        const empty = await callTool("update_invoice_draft", { invoice_id: draft.id });
        assert.notEqual(empty.isError, true);
        assert.match(empty.content.map((c) => c.text).join(" "), /needs_input/);
        const negative = await callTool("update_invoice_draft", {
            invoice_id: draft.id,
            add_items: [{ description: "X", quantity: -1, price: 10, tax_rate_percent: 19 }],
        });
        assert.equal(negative.isError, true);
    });

    it("is marked as a destructive write tool so clients ask first", async () => {
        const { tools } = (await callTool("__list__", {})) as unknown as { tools: Array<{ name: string; annotations?: Record<string, boolean> }> };
        const tool = tools.find((t) => t.name === "update_invoice_draft")!;
        assert.equal(tool.annotations?.readOnlyHint, false);
        assert.equal(tool.annotations?.destructiveHint, true);
    });
});
