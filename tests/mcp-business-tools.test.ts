import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-business-"));

let db: Databases;
type Result = { isError?: boolean; content: Array<{ text?: string }> };

type RestArgs = Parameters<typeof rawCall> extends [string, Record<string, unknown>, ...infer R] ? R : never;

async function rawCall(name: string, args: Record<string, unknown>, userId = "user-a", isGuest = false): Promise<Result> {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const server = createMcpServer(db, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const authInfo = {
        token: "t", clientId: "c", scopes: ["read", "write"],
        extra: { userId, email: isGuest ? null : "a@example.invalid", name: "A", tokenKind: "oauth_access", clientId: "c", isGuest },
    };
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

const ok = (result: Result) => {
    assert.ok(!result.isError, JSON.stringify(result.content));
    return JSON.parse(result.content[0]?.text ?? "null");
};
const item = { description: "Beratung", quantity: 2, price: 100, tax_rate_percent: 19 };

describe("MCP business tools", () => {
    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        for (const user of ["user-a", "user-b", "guest-g"]) {
            await db.createDocument("rechly-db", "user_company", `${user}-company`, {
                userId: user, name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
                country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000",
            });
            await db.createDocument("rechly-db", "clients", `${user}-client`, {
                userId: user, name: "Kunde AG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
            });
        }
    });

    it("creates a quote and converts it once into a draft invoice", async () => {
        const offer = ok(await callTool("create_offer", { client_id: "user-a-client", items: [item], issue_date: "2026-12-16" }));
        assert.match(offer.offer_number, /^AN-202612-\d{3}$/);
        assert.equal(offer.total_gross, 238);
        assert.equal(offer.valid_until, "2027-01-15");
        const invoice = ok(await callTool("convert_offer_to_invoice", { offer_id: offer.offer_number }));
        assert.equal(invoice.already_converted, false);
        assert.ok(invoice.invoice_number);
        const again = ok(await callTool("convert_offer_to_invoice", { offer_id: offer.id }));
        assert.equal(again.already_converted, true);
        assert.equal(again.invoice_id, invoice.invoice_id);
        const detail = ok(await callTool("get_invoice", { invoice_id: invoice.invoice_id }));
        assert.equal(detail.status, "draft");
        assert.equal(detail.total_gross, 238);
    });

    it("refuses a quote for another user's client and another user's offer", async () => {
        // Someone else's client is treated as unknown: a question, and nothing is saved.
        const foreign = ok(await callTool("create_offer", { client_id: "user-b-client", items: [item] }));
        assert.equal(foreign.status, "needs_input");
        assert.equal(foreign.id, undefined);
        const offered = (foreign.missing[0].options ?? []).map((option: { client_id: string }) => option.client_id);
        assert.ok(!offered.includes("user-b-client"));
        const offerB = ok(await callTool("create_offer", { client_id: "user-b-client", items: [item] }, "user-b"));
        const steal = await callTool("convert_offer_to_invoice", { offer_id: offerB.id });
        assert.equal(steal.isError, true);
    });

    it("credit note only for sent or paid invoices, reversing the totals", async () => {
        const draft = ok(await callTool("create_invoice", { client_id: "user-a-client", items: [item] }));
        const refused = await callTool("create_credit_note", { invoice_id: draft.id });
        assert.equal(refused.isError, true);
        ok(await callTool("set_invoice_status", { invoice_id: draft.id, status: "sent", confirm: true }));
        const credit = ok(await callTool("create_credit_note", { invoice_id: draft.invoice_number }));
        assert.match(credit.invoice_number, /^GS-\d{4}-\d{4}$/);
        assert.equal(credit.total_gross, -238);
        assert.equal(credit.status, "draft");
        assert.equal(credit.type, "credit_note");
        const original = ok(await callTool("get_invoice", { invoice_id: draft.id }));
        assert.equal(original.status, "sent");
    });

    it("correction invoice is a separate tool that copies a sent invoice as a draft", async () => {
        const draft = ok(await callTool("create_invoice", { client_id: "user-a-client", items: [item] }));
        assert.equal((await callTool("create_correction_invoice", { invoice_id: draft.id })).isError, true);
        ok(await callTool("set_invoice_status", { invoice_id: draft.id, status: "sent", confirm: true }));
        const correction = ok(await callTool("create_correction_invoice", { invoice_id: draft.invoice_number }));
        assert.match(correction.invoice_number, /^KR-/);
        assert.equal(correction.type, "correction");
        assert.equal(correction.status, "draft");
        assert.equal(correction.total_gross, 238);
        const original = ok(await callTool("get_invoice", { invoice_id: draft.id }));
        assert.equal(original.status, "sent");
    });

    it("payment reminders step up to level 3 for sent invoices only", async () => {
        const draft = ok(await callTool("create_invoice", { client_id: "user-a-client", items: [item], due_date: "2026-11-01" }));
        assert.equal((await callTool("create_payment_reminder", { invoice_id: draft.id })).isError, true);
        ok(await callTool("set_invoice_status", { invoice_id: draft.id, status: "sent", confirm: true }));
        for (const level of [1, 2, 3]) {
            const notice = ok(await callTool("create_payment_reminder", { invoice_id: draft.id, fee: level === 1 ? 0 : 5 }));
            assert.equal(notice.level, level);
        }
        const fourth = await callTool("create_payment_reminder", { invoice_id: draft.id });
        assert.equal(fourth.isError, true);
        assert.match(fourth.content[0]?.text ?? "", /höchste Mahnstufe/);
        const overdue = ok(await callTool("list_invoices", { overdue: true }));
        assert.ok(overdue.invoices.some((inv: { id: string }) => inv.id === draft.id));
    });

    it("guests cannot create payment reminders", async () => {
        const result = await callTool("create_payment_reminder", { invoice_id: "x" }, "guest-g", true);
        assert.equal(result.isError, true);
        assert.match(result.content[0]?.text ?? "", /Testkonto/);
    });

    it("updates only the given client fields and refuses foreign clients", async () => {
        const updated = ok(await callTool("update_client", { client_id: "user-a-client", email: "buchhaltung@example.invalid", city: "Bremen" }));
        assert.deepEqual(updated.changed.map((change: { field: string }) => change.field).sort(), ["city", "email"]);
        assert.deepEqual(updated.changed.find((change: { field: string }) => change.field === "city"), { field: "city", from: "Hamburg", to: "Bremen" });
        const clients = ok(await callTool("list_clients", { search: "Kunde" }));
        assert.equal(clients[0].city, "Bremen");
        assert.equal(clients[0].postal_code, "20095");
        assert.equal((await callTool("update_client", { client_id: "user-b-client", city: "X" })).isError, true);
        assert.equal((await callTool("update_client", { client_id: "user-a-client", name: "" })).isError, true);
        assert.equal((await callTool("update_client", { client_id: "../user-a-client", city: "X" })).isError, true);
    });

    it("get_stats sums issued net and VAT for a period", async () => {
        const stats = ok(await callTool("get_stats", { from: "2000-01-01", to: "2100-12-31" }));
        assert.ok(stats.issued_vat > 0);
        assert.equal(stats.issued_gross, Math.round((stats.issued_net + stats.issued_vat) * 100) / 100);
        assert.deepEqual(stats.period, { from: "2000-01-01", to: "2100-12-31" });
        const empty = ok(await callTool("get_stats", { from: "1990-01-01", to: "1990-12-31" }));
        assert.equal(empty.total, 0);
    });
});
