import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-consistency-"));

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
const cents = (value: number) => Math.round(value * 100);
const xmlAmount = (xml: string, tag: string) => {
    const match = new RegExp(`<ram:${tag}[^>]*>([-0-9.]+)</ram:${tag}>`).exec(xml);
    assert.ok(match, `${tag} missing in XML`);
    return Number(match[1]);
};

describe("MCP invoice consistency (what an agent relies on)", () => {
    let invoiceId = "";

    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        await db.createDocument("rechly-db", "user_company", "co", {
            userId: "user-a", name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
            country: "DE", email: "info@example.invalid", phone: "+49 30 1234567", vatId: "DE123456789",
            bankIban: "DE89370400440532013000",
        });
        await db.createDocument("rechly-db", "clients", "cl", {
            userId: "user-a", name: "Beispiel Design GmbH", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg",
            country: "DE", email: "buchhaltung@example.invalid",
        });
        const created = ok(await callTool("create_invoice", {
            client_id: "cl",
            items: [
                { description: "Beratung", quantity: 3, price: 87.35, tax_rate_percent: 19 },
                { description: "Fachbuch", quantity: 2, price: 24.99, tax_rate_percent: 7 },
                { description: "Workshop", quantity: 1, price: 333.33, tax_rate_percent: 19, discount_percent: 10 },
            ],
        }));
        invoiceId = created.invoice_id ?? created.id;
    });

    const invoice = async () => ok(await callTool("get_invoice", { invoice_id: invoiceId }));

    it("gross equals net plus VAT, and the lines add up to the total", async () => {
        const inv = await invoice();
        assert.equal(cents(inv.subtotal) + cents(inv.total_vat), cents(inv.total_gross));
        const lines = inv.items.reduce((sum: number, item: { total: number }) => sum + cents(item.total), 0);
        assert.ok(Math.abs(lines - cents(inv.total_gross)) <= inv.items.length, `lines ${lines} vs ${cents(inv.total_gross)}`);
    });

    it("the e-invoice XML in the PDF carries the same net, VAT and gross", async () => {
        const { generateInvoicePdfAndXml } = await import("../src/lib/server/invoicePdf");
        const inv = await invoice();
        const { xml, pdf } = await generateInvoicePdfAndXml(db as never, "user-a", invoiceId);
        assert.ok(pdf.length > 1000);
        assert.equal(cents(xmlAmount(xml, "TaxBasisTotalAmount")), cents(inv.subtotal));
        assert.equal(cents(xmlAmount(xml, "TaxTotalAmount")), cents(inv.total_vat));
        assert.equal(cents(xmlAmount(xml, "GrandTotalAmount")), cents(inv.total_gross));
    });

    it("editing a draft keeps it a draft and keeps the totals consistent", async () => {
        ok(await callTool("update_invoice_draft", {
            invoice_id: invoiceId,
            add_items: [{ description: "Fahrtkosten", quantity: 1, price: 45.5, tax_rate_percent: 19 }],
            notes: "Testlauf",
        }));
        const inv = await invoice();
        assert.equal(inv.status, "draft");
        assert.equal(inv.items.length, 4);
        assert.equal(cents(inv.subtotal) + cents(inv.total_vat), cents(inv.total_gross));
    });

    it("a status preview never changes the invoice", async () => {
        const before = await invoice();
        const preview = ok(await callTool("set_invoice_status", { invoice_id: invoiceId, status: "sent" }));
        assert.equal(preview.applied, false);
        assert.equal(preview.needs_confirmation, true);
        const after = await invoice();
        assert.equal(after.status, "draft");
        assert.deepEqual(after, before);
    });

    it("statistics match the invoices they are built from", async () => {
        ok(await callTool("set_invoice_status", { invoice_id: invoiceId, status: "sent", confirm: true }));
        const second = ok(await callTool("create_invoice", {
            client_id: "cl", items: [{ description: "Support", quantity: 1, price: 120, tax_rate_percent: 19 }],
        }));
        const secondId = second.invoice_id ?? second.id;
        ok(await callTool("set_invoice_status", { invoice_id: secondId, status: "paid", confirm: true }));
        ok(await callTool("create_invoice", { client_id: "cl", items: [{ description: "Entwurf", quantity: 1, price: 10, tax_rate_percent: 19 }] }));

        const stats = ok(await callTool("get_stats", {}));
        const list = ok(await callTool("list_invoices", { limit: 100 }));
        const issued = await Promise.all(list.invoices
            .filter((row: { status: string }) => row.status === "sent" || row.status === "paid")
            .map((row: { id: string }) => callTool("get_invoice", { invoice_id: row.id }).then(ok)));
        const sum = (key: string) => issued.reduce((total: number, inv: Record<string, number>) => total + cents(inv[key]), 0);
        assert.equal(stats.total, list.total);
        assert.equal(cents(stats.issued_net), sum("subtotal"));
        assert.equal(cents(stats.issued_vat), sum("total_vat"));
        assert.equal(cents(stats.issued_gross), sum("total_gross"));
        assert.equal(stats.sent, 1);
        assert.equal(stats.paid, 1);
        assert.equal(stats.draft, 1);
    });
});
