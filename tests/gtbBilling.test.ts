import { before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { GtbAccounting, GtbUnbilled } from "../src/lib/server/gtbBilling";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

const OPERATOR = "gtb-operator";
let billing: typeof import("../src/lib/server/gtbBilling");
before(async () => { billing = await import("../src/lib/server/gtbBilling"); });

type Row = Record<string, unknown> & { $id: string };

/** Answers only the queries that writing an invoice uses. */
class Database {
    tables = new Map<string, Map<string, Row>>();
    table(name: string) {
        if (!this.tables.has(name)) this.tables.set(name, new Map());
        return this.tables.get(name)!;
    }
    rows(name: string) {
        return [...this.table(name).values()];
    }
    async createDocument(_: string, table: string, id: string, data: Record<string, unknown>) {
        if (this.table(table).has(id)) throw Object.assign(new Error("exists"), { code: 409 });
        const at = new Date().toISOString();
        const row = { ...data, $id: id, $createdAt: at, $updatedAt: at };
        this.table(table).set(id, row);
        return row;
    }
    async getDocument(_: string, table: string, id: string) {
        const row = this.table(table).get(id);
        if (!row) throw Object.assign(new Error("missing"), { code: 404 });
        return row;
    }
    async updateDocument(_: string, table: string, id: string, data: Record<string, unknown>) {
        return Object.assign(await this.getDocument(_, table, id), data, { $updatedAt: "later" });
    }
    async listDocuments(_: string, table: string, queries: string[]) {
        let documents = this.rows(table);
        for (const { method, attribute, values } of queries.map((query) => JSON.parse(query))) {
            if (method === "equal") documents = documents.filter((row) => values.includes(row[attribute]));
            else if (method === "startsWith") documents = documents.filter((row) => String(row[attribute]).startsWith(values[0]));
            else if (method === "cursorAfter") documents = [];
        }
        return { documents, total: documents.length };
    }
}

class Accounting implements GtbAccounting {
    open: GtbUnbilled[] = [];
    billed = new Map<string, string>();
    down = false;
    async unbilled() {
        return this.open.filter(({ purchase }) => !this.billed.has(purchase.id));
    }
    async report(purchase: string, invoice: string) {
        if (this.down) throw new Error("GTB Accounting answered 503");
        assert.match(invoice, /^[A-Za-z0-9._-]{1,64}$/);
        this.billed.set(purchase, invoice);
    }
    order(number: number, over: Partial<GtbUnbilled["purchase"]> = {}, buyer: Partial<GtbUnbilled["recipient"]> = {}) {
        this.open.push({
            purchase: { id: `00000000-0000-4000-8000-00000000000${number}`, organization: "wolkenwerk", type: "INVOICE",
                quantity: 10, unitCents: 95, totalCents: 950, ...over },
            recipient: { name: "Wolkenwerk", legalForm: "GmbH", street: "Hafenweg 3", postalCode: "24103", city: "Kiel", country: "DE", ...buyer },
        });
    }
}

describe("GTB quota billing", () => {
    let database: Database;
    let accounting: Accounting;
    const run = () => billing.billGtbQuotas(database as never, OPERATOR, accounting);

    beforeEach(async () => {
        database = new Database();
        accounting = new Accounting();
        await database.createDocument("", "user_company", "company", { userId: OPERATOR, name: "GTB", invoiceNumberPrefix: "GTB", paymentDays: 14 });
    });

    it("creates the client, issues the invoice and makes the quota valid", async () => {
        accounting.order(1);
        const { issued, failed } = await run();
        assert.deepEqual(failed, []);
        const [client] = database.rows("clients");
        assert.equal(client.name, "Wolkenwerk GmbH");
        assert.equal(client.userId, OPERATOR);
        const [invoice] = database.rows("invoices");
        assert.equal(invoice.status, "sent");
        assert.equal(invoice.clientId, client.$id);
        assert.equal(invoice.subtotal, 9.5);
        assert.equal(invoice.totalGross, 11.31);
        assert.equal(invoice.invoiceNumber, issued[0].invoiceNumber);
        assert.ok(accounting.billed.get(issued[0].purchase)!.startsWith(`${invoice.invoiceNumber}.`));
        assert.deepEqual(await run(), { issued: [], failed: [] });
    });

    it("reports the same invoice after an outage instead of writing a second one", async () => {
        accounting.order(1);
        accounting.down = true;
        assert.equal((await run()).failed.length, 1);
        assert.equal((await run()).failed.length, 1);
        accounting.down = false;
        database.rows("invoices")[0].status = "paid";
        assert.equal((await run()).issued.length, 1);
        assert.equal(database.rows("invoices").length, 1);
        assert.equal(database.rows("invoice_items").length, 1);
        assert.equal(database.rows("invoices")[0].status, "paid");
    });

    it("does not make a quota valid whose invoice was cancelled", async () => {
        accounting.order(1);
        accounting.down = true;
        await run();
        accounting.down = false;
        database.rows("invoices")[0].status = "cancelled";
        assert.match((await run()).failed[0].reason, /cancelled/);
        assert.equal(accounting.billed.size, 0);
    });

    it("keeps one client per company and leaves issued invoices alone when its data changes", async () => {
        accounting.order(1);
        accounting.order(2, { quantity: 20, totalCents: 1900 });
        await run();
        assert.equal(database.rows("clients").length, 1);
        accounting.order(3, {}, { street: "Neuer Weg 1" });
        await run();
        const [first, , third] = database.rows("invoices");
        assert.equal(database.table("clients").get(String(first.clientId))!.addressLine1, "Hafenweg 3");
        assert.equal(database.table("clients").get(String(third.clientId))!.addressLine1, "Neuer Weg 1");
        assert.equal(new Set(database.rows("invoices").map((row) => row.invoiceNumber)).size, 3);
    });

    it("leaves unsuitable purchases open without holding up the others", async () => {
        accounting.order(1, {}, { country: "AT" });
        accounting.order(2, { totalCents: 1 });
        accounting.order(3, { type: "LETTER" });
        accounting.order(4, {}, { name: "Alfa GmbH" });
        const { issued, failed } = await run();
        assert.equal(failed.length, 3);
        assert.equal(issued.length, 1);
        assert.equal(database.rows("invoices").length, 1);
        assert.equal(database.rows("clients")[0].name, "Alfa GmbH");
    });

    it("bills without VAT for a small business and nothing without company data", async () => {
        database.rows("user_company")[0].isSmallBusiness = true;
        accounting.order(1);
        await run();
        assert.equal(database.rows("invoices")[0].totalGross, 9.5);
        database.table("user_company").clear();
        await assert.rejects(run(), /no company data/);
    });

    it("sends the billing token only to an https origin and never follows a redirect", async () => {
        assert.throws(() => billing.gtbAccounting("http://accounting.test", "token"));
        assert.throws(() => billing.gtbAccounting("https://accounting.test", ""));
        const calls: [string, RequestInit][] = [];
        const client = billing.gtbAccounting("https://accounting.test:8449", "token", (async (url: URL, init: RequestInit) => {
            calls.push([String(url), init]);
            return new Response("{}", { status: calls.length === 1 ? 200 : 409 });
        }) as unknown as typeof fetch);
        await client.report("p1", "GTB-1.abc");
        const [url, init] = calls[0];
        assert.equal(url, "https://accounting.test:8449/internal/purchases/p1/invoice");
        assert.equal(init.method, "PUT");
        assert.equal(init.body, '{"invoice":"GTB-1.abc"}');
        assert.equal(init.redirect, "error");
        await assert.rejects(client.unbilled(), /409/);
    });
});
