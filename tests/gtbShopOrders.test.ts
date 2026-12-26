import { before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPublicKey } from "node:crypto";
import { createSealKey, signRequest, type GtbTarget } from "../src/lib/gtb/protocol";
import { GtbError, type GtbOrderState } from "../src/lib/gtb/client";
import { openShopRequest, shopAccesses, ShopRequestError, SHOP_ORDER_TYPE, type ShopOrder } from "../src/lib/gtb/shopOrder";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

type ShopOrders = typeof import("../src/lib/server/gtbShopOrders");
type Pdf = typeof import("../src/lib/server/invoicePdf");
let orders: ShopOrders;
let pdf: Pdf;

const OWNER = "gtb-demo-beta";
const SHOP = "GS-0ABCD-1EFGH-2JKMN-3PQRS";
const ORIGIN = "https://beta.example";
const key = createSealKey();
const spki = createPublicKey(key.publicKey).export({ type: "spki", format: "der" }).toString("base64url");
const failure = (code: number) => Object.assign(new Error("appwrite"), { code });

const order = (over: Partial<ShopOrder> = {}): ShopOrder => ({
    request: "11111111-2222-4333-8444-555555555555",
    number: "BS-41",
    date: "2026-12-26",
    customer: "22222222-2222-4333-8444-555555555555",
    buyer: { name: "Petra Muster", street: "Musterweg 1", postalCode: "00001", city: "Musterstedt" },
    items: [
        { description: "Kräutertee", quantity: 2, unitPrice: 1070, taxRate: 7 },
        { description: "Versand", quantity: 1, unitPrice: 490, taxRate: 19 },
    ],
    total: 2630,
    ...over,
});

/** Rows and files in memory, with the conflict and not-found answers of Appwrite. */
class Backend {
    rows = new Map<string, Record<string, unknown>>();
    files = new Map<string, Buffer>();
    sent: { orderId: string; target: GtbTarget; pdf: Buffer }[] = [];
    offline = false;
    state: Partial<GtbOrderState> = {};
    databases = {
        getDocument: async (_db: string, table: string, id: string) => {
            const row = this.rows.get(`${table}/${id}`);
            if (!row) throw failure(404);
            return { ...row, $id: id };
        },
        createDocument: async (_db: string, table: string, id: string, data: Record<string, unknown>) => {
            if (this.rows.has(`${table}/${id}`)) throw failure(409);
            this.rows.set(`${table}/${id}`, { ...data, $createdAt: "a", $updatedAt: "a" });
            return { ...data, $id: id };
        },
        updateDocument: async (_db: string, table: string, id: string, data: Record<string, unknown>) => {
            this.rows.set(`${table}/${id}`, { ...this.rows.get(`${table}/${id}`), ...data, $updatedAt: "b" });
            return { $id: id };
        },
        listDocuments: async (_db: string, table: string, queries: string[]) => {
            const equal = queries.map((query) => JSON.parse(query)).filter((query) => query.method === "equal");
            const after = queries.some((query) => JSON.parse(query).method === "cursorAfter");
            const documents = after ? [] : this.table(table)
                .filter((row) => equal.every((query) => query.values.includes(row[query.attribute as string])));
            return { documents, total: documents.length };
        },
    };
    storage = {
        createFile: async (_bucket: string, id: string, file: object) => {
            this.files.set(id, Buffer.from(await (file as Blob).arrayBuffer()));
            return { $id: id };
        },
        getFileDownload: async (_bucket: string, id: string) => new Uint8Array(this.files.get(id)!).buffer,
        deleteFile: async (_bucket: string, id: string) => this.files.delete(id),
    };
    gtb = {
        contact: async () => null,
        order: async (orderId: string, target: GtbTarget, invoice: { pdf: Buffer }) => {
            if (this.offline) throw new GtbError("unavailable");
            this.sent.push({ orderId, target, pdf: invoice.pdf });
            return this.answer(orderId);
        },
        status: async (orderId: string) => this.answer(orderId),
        document: async () => { throw new Error("not used"); },
    };
    renderPdf = (owner: string, id: string) => pdf.generateInvoicePdf(this.databases as never, owner, id);

    answer(id: string): GtbOrderState {
        return { order: id, status: "RECEIVED", version: 1, updatedAt: 1_790_000_000, reason: null, document: null, ...this.state };
    }
    table(name: string) {
        return [...this.rows].filter(([id]) => id.startsWith(`${name}/`)).map(([id, row]): Record<string, unknown> => ({ ...row, $id: id.slice(name.length + 1) }));
    }
    receive(value = order()) {
        return orders.receiveShopOrder(this.databases as never, this as never, OWNER, value);
    }
}

before(async () => {
    orders = await import("../src/lib/server/gtbShopOrders");
    pdf = await import("../src/lib/server/invoicePdf");
});

describe("Request of the shop", () => {
    const shops = () => shopAccesses({ GTB_SHOP_ORDERS: `${SHOP}=${OWNER}=${spki}` });
    const sign = (over: { claims?: Record<string, unknown>; privateKey?: string; origin?: string; operation?: string; type?: string } = {}) => signRequest(
        { sealId: SHOP, privateKey: over.privateKey ?? key.privateKey }, over.origin ?? ORIGIN, over.operation ?? "invoice",
        over.claims ?? { order: order() }, 1000, over.type ?? SHOP_ORDER_TYPE);
    const problem = (expected: string) => (error: unknown) => error instanceof ShopRequestError && error.problem === expected;

    it("opens the signed order for the account of this shop", () => {
        const opened = openShopRequest(sign(), ORIGIN, shops(), 1010);
        assert.equal(opened.shop.userId, OWNER);
        assert.deepEqual(opened.order, order());
        assert.equal(openShopRequest(sign({ claims: { order: { ...order(), customer: null } } }), ORIGIN, shops(), 1010).order.customer, null);
    });

    it("refuses other keys, addresses, purposes and times", () => {
        for (const token of [
            sign({ privateKey: createSealKey().privateKey }), sign({ origin: "https://other.example" }),
            sign({ operation: "order" }), sign({ type: "gtb-shop+jws" }), sign({ type: "gtb-delivery+jws" }),
        ]) assert.throws(() => openShopRequest(token, ORIGIN, shops(), 1010), problem("forbidden"));
        assert.throws(() => openShopRequest(sign(), ORIGIN, shops(), 1100), problem("forbidden"));
        assert.throws(() => openShopRequest(sign(), ORIGIN, shops(), 900), problem("forbidden"));
        assert.throws(() => openShopRequest(sign(), ORIGIN, [], 1010), problem("forbidden"));
        const [header, , signature] = sign().split(".");
        const changed = Buffer.from(JSON.stringify({ order: order({ total: 1 }) })).toString("base64url");
        assert.throws(() => openShopRequest(`${header}.${changed}.${signature}`, ORIGIN, shops(), 1010), problem("forbidden"));
    });

    it("refuses incomplete orders", () => {
        for (const over of [
            { request: "1" }, { number: "" }, { date: "26.12.2026" }, { customer: "x" }, { items: [] }, { total: 26.3 }, { total: -1 },
            { buyer: { ...order().buyer, city: " " } }, { items: [{ ...order().items[0], quantity: 0 }] },
            { items: [{ ...order().items[0], unitPrice: 10.7 }] },
        ]) {
            const token = sign({ claims: { order: { ...order(), ...over } } });
            assert.throws(() => openShopRequest(token, ORIGIN, shops(), 1010), problem("invalid"), JSON.stringify(over));
        }
        for (const token of ["", "a.b", "a.b.c", "....", `${"x".repeat(20)}.e30.e30`]) {
            assert.throws(() => openShopRequest(token, ORIGIN, shops(), 1010), problem("invalid"));
        }
    });

    it("stops on a broken setting and is off without one", () => {
        assert.deepEqual(shopAccesses({}), []);
        assert.deepEqual(shopAccesses({ GTB_SHOP_ORDERS: `${SHOP}=${OWNER}=${spki}`, RECHLY_DESKTOP: "1" }), []);
        for (const wrong of [`${SHOP}=${OWNER}`, `GS-1=${OWNER}=${spki}`, `${SHOP}=${OWNER}=${"A".repeat(120)}`, `${SHOP}=a=${spki},${SHOP}=b=${spki}`]) {
            assert.throws(() => shopAccesses({ GTB_SHOP_ORDERS: wrong }));
        }
    });
});

describe("Order from the shop", () => {
    let backend: Backend;

    beforeEach(() => {
        backend = new Backend();
        backend.rows.set("user_company/company-1", {
            userId: OWNER, companyName: "Beta GmbH", name: "Beta GmbH", address: "Testplatz 34", addressLine1: "Testplatz 34",
            postalCode: "00003", city: "Musterstadt", country: "Deutschland", vatId: "DE123456789", email: "rechnung@example.test",
            phone: "+49 30 0000", paymentDays: 14,
        });
    });

    it("writes the invoice with gross prices and delivers it to the buyer", async () => {
        assert.deepEqual(await backend.receive(), { state: "PENDING", invoice: backend.table("invoices")[0].invoiceNumber, reason: null });
        const [invoice] = backend.table("invoices");
        assert.deepEqual([invoice.status, invoice.purchaseOrderRef, invoice.priceMode, invoice.totalGross, invoice.subtotal, invoice.totalVat, invoice.deliveryDate],
            ["sent", "BS-41", "gross", 26.3, 24.12, 2.18, "2026-12-26"]);
        assert.ok(invoice.dueDate);
        const [client] = backend.table("clients");
        assert.deepEqual([client.clientType, client.name, client.addressLine1, client.postalCode, client.city],
            ["person", "Petra Muster", "Musterweg 1", "00001", "Musterstedt"]);
        assert.deepEqual(backend.sent[0].target, { purchase: order().request });
        assert.equal(backend.sent[0].pdf.subarray(0, 5).toString(), "%PDF-");

        backend.state = { status: "COMPLETED", version: 5, document: "doc-1" };
        assert.deepEqual(await backend.receive(), { state: "DELIVERED", invoice: invoice.invoiceNumber, reason: null });
        assert.equal(backend.sent.length, 1);
    });

    it("writes one invoice, however often the shop asks", async () => {
        await Promise.all([backend.receive(), backend.receive()]);
        await backend.receive();
        assert.equal(backend.table("invoices").length, 1);
        assert.equal(backend.table("invoice_items").length, 2);
        assert.equal(backend.table("clients").length, 1);
        assert.equal(new Set(backend.sent.map((entry) => entry.orderId)).size, 1);
    });

    it("keeps the invoice during an outage and delivers it later", async () => {
        backend.offline = true;
        const first = await backend.receive();
        assert.deepEqual([first.state, first.reason], ["PENDING", "GTB_UNAVAILABLE"]);
        backend.offline = false;
        backend.state = { status: "COMPLETED", version: 5, document: "doc-1" };
        assert.deepEqual(await backend.receive(), { state: "DELIVERED", invoice: first.invoice, reason: null });
    });

    it("tries again after a missing quota, but not after a final refusal", async () => {
        backend.state = { status: "REJECTED", version: 3, reason: "QUOTA_EXHAUSTED" };
        assert.deepEqual((await backend.receive()).state, "PENDING");
        backend.state = { status: "REJECTED", version: 3, reason: "PURCHASE_NOT_VALID" };
        assert.deepEqual([(await backend.receive()).state, backend.sent.length], ["REJECTED", 2]);
        const last = await backend.receive();
        assert.deepEqual([last.state, last.reason, backend.sent.length], ["REJECTED", "PURCHASE_NOT_VALID", 2]);
    });

    it("waits until the data of the company is complete", async () => {
        const company = backend.rows.get("user_company/company-1")!;
        backend.rows.set("user_company/company-1", { ...company, vatId: null });
        const waiting = await backend.receive();
        assert.deepEqual([waiting.state, waiting.reason, backend.sent.length], ["PENDING", "INVOICE_INCOMPLETE", 0]);
        backend.rows.set("user_company/company-1", company);
        assert.equal((await backend.receive()).invoice, waiting.invoice);
        assert.equal(backend.sent.length, 1);
    });

    it("refuses a wrong total and a changed order", async () => {
        const code = (expected: string) => (error: unknown) => error instanceof orders.ShopOrderError && error.code === expected;
        await assert.rejects(backend.receive(order({ total: 2631 })), code("total_mismatch"));
        assert.equal(backend.table("invoices").length, 0);
        await backend.receive();
        await assert.rejects(backend.receive(order({ number: "BS-42" })), code("order_changed"));
        await assert.rejects(backend.receive(order({ items: [order().items[1]], total: 490 })), code("order_changed"));
        assert.equal(backend.sent.length, 1);
    });

    it("keeps the old address on older invoices", async () => {
        await backend.receive();
        await backend.receive(order({
            request: "33333333-2222-4333-8444-555555555555", number: "BS-43", buyer: { ...order().buyer, street: "Neuer Weg 2" },
        }));
        assert.equal(backend.table("clients").length, 2);
        assert.equal(new Set(backend.table("invoices").map((invoice) => invoice.invoiceNumber)).size, 2);
    });
});
