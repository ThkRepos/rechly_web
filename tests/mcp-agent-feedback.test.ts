import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-feedback-"));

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
const err = (result: Result) => {
    assert.equal(result.isError, true, JSON.stringify(result.content));
    return result.content[0]?.text ?? "";
};
const line = (description: string, quantity: number, price: number) => ({ description, quantity, price, tax_rate_percent: 19 });

describe("MCP agent feedback: search, not found, partial credit, dates", () => {
    const numbers: string[] = [];

    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        for (const user of ["user-a", "user-b"]) {
            await db.createDocument("rechly-db", "user_company", `${user}-company`, {
                userId: user, name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
                country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000",
            });
        }
        await db.createDocument("rechly-db", "clients", "c-baecker", {
            userId: "user-a", name: "Bäckerei Sonnenschein OHG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
        });
        await db.createDocument("rechly-db", "clients", "c-design", {
            userId: "user-a", name: "Beispiel Design GmbH", addressLine1: "Weg 3", postalCode: "20095", city: "Hamburg", country: "DE",
        });
        await db.createDocument("rechly-db", "clients", "c-other", {
            userId: "user-b", name: "Fremdkunde KG", addressLine1: "Weg 4", postalCode: "20095", city: "Hamburg", country: "DE",
        });
        for (let i = 0; i < 5; i++) {
            const created = ok(await callTool("create_invoice", {
                client_id: i === 0 ? "c-baecker" : "c-design",
                items: [line("Beratung", 2, 100), line("Fahrtkosten", 1, 50)],
                allow_duplicate: true,
            }));
            numbers.push(created.invoice_number ?? created.invoice_number);
        }
        // Someone else's invoice must never show up in results or hints.
        ok(await callTool("create_invoice", { client_id: "c-other", items: [line("X", 1, 1)] }, "user-b"));
    });

    it("matches invoice numbers loosely and client names", async () => {
        const { matchesInvoiceQuery } = await import("../src/lib/mcp/queries");
        assert.ok(matchesInvoiceQuery("RE-2026-0042", "", "0042"));
        assert.ok(matchesInvoiceQuery("RE-2026-0042", "", "42"));
        assert.ok(matchesInvoiceQuery("RE-2026-0042", "", "re-2026-42"));
        assert.ok(matchesInvoiceQuery("RE-2026-0042", "Bäckerei Sonnenschein", "bäckerei"));
        assert.ok(!matchesInvoiceQuery("RE-2026-0042", "", "43"));
        assert.ok(!matchesInvoiceQuery("RE-2026-0042", "", "GS-2026-42"));
    });

    it("searches by number or client and pages with total and next_offset", async () => {
        const seq = String(Number(/(\d+)$/.exec(numbers[2])![1]));
        const byNumber = ok(await callTool("list_invoices", { query: seq }));
        assert.deepEqual(byNumber.invoices.map((inv: { invoice_number: string }) => inv.invoice_number), [numbers[2]]);
        const byClient = ok(await callTool("list_invoices", { query: "bäckerei" }));
        assert.equal(byClient.total, 1);
        assert.equal(byClient.invoices[0].invoice_number, numbers[0]);

        const first = ok(await callTool("list_invoices", { limit: 2 }));
        assert.equal(first.total, 5);
        assert.equal(first.invoices.length, 2);
        assert.equal(first.has_more, true);
        assert.equal(first.next_offset, 2);
        const last = ok(await callTool("list_invoices", { limit: 2, offset: 4 }));
        assert.equal(last.invoices.length, 1);
        assert.equal(last.has_more, false);
        assert.equal(last.next_offset, null);
        const seen = new Set([...first.invoices, ...last.invoices].map((inv: { id: string }) => inv.id));
        assert.equal(seen.size, 3);
    });

    it("names the closest and the highest number when an invoice is not found", async () => {
        const text = err(await callTool("get_invoice", { invoice_id: "RE-2026-9999" }));
        assert.match(text, /Rechnung nicht gefunden/);
        const highest = [...numbers].sort().at(-1)!;
        assert.ok(text.includes(`Höchste Nummer: ${highest}`), text);
        assert.match(text, /5 Rechnungen insgesamt/);
        const otherUser = err(await callTool("set_invoice_status", { invoice_id: "RE-2026-9999", status: "paid" }));
        assert.match(otherUser, /Ähnliche Nummern/);
        assert.ok(!/Fremdkunde/.test(text + otherUser));
    });

    it("accepts the invoice number for status changes", async () => {
        const preview = ok(await callTool("set_invoice_status", { invoice_id: numbers[0], status: "sent" }));
        assert.equal(preview.invoice_number, numbers[0]);
        ok(await callTool("set_invoice_status", { invoice_id: numbers[0], status: "sent", confirm: true }));
    });

    it("creates partial credit notes and never credits more than the invoice", async () => {
        const partial = ok(await callTool("create_credit_note", { invoice_id: numbers[0], lines: [{ line: 1, quantity: 1 }] }));
        assert.equal(partial.partial, true);
        assert.equal(partial.total_gross, -119);
        const note = ok(await callTool("get_invoice", { invoice_id: partial.id }));
        assert.equal(note.items.length, 1);
        assert.equal(note.items[0].quantity, -1);

        assert.match(err(await callTool("create_credit_note", { invoice_id: numbers[0], lines: [{ line: 3 }] })), /Position 3/);
        assert.match(err(await callTool("create_credit_note", { invoice_id: numbers[0], lines: [{ line: 1, quantity: 3 }] })), /höchstens 2/);
        // 119 € already credited of 297.50 €: a full credit note would exceed it.
        assert.match(err(await callTool("create_credit_note", { invoice_id: numbers[0] })), /mehr gutschreiben/);
        const rest = ok(await callTool("create_credit_note", { invoice_id: numbers[0], lines: [{ line: 1, quantity: 1 }, { line: 2 }] }));
        assert.equal(rest.total_gross, -178.5);
    });

    it("returns plain dates", async () => {
        await db.createDocument("rechly-db", "invoices", "inv-ts", {
            userId: "user-a", clientId: "c-design", invoiceNumber: "RE-2025-0007", status: "draft",
            issueDate: "2025-11-03T00:00:00.000+00:00", dueDate: "2025-11-17T00:00:00.000+00:00", totalGross: 0,
        });
        const invoice = ok(await callTool("get_invoice", { invoice_id: "inv-ts" }));
        assert.equal(invoice.issue_date, "2025-11-03");
        assert.equal(invoice.due_date, "2025-11-17");
    });
});
