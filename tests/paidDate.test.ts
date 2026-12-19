import test from "node:test";
import assert from "node:assert/strict";
import type { Databases } from "node-appwrite";
import { addIsoDays, berlinIsoDate } from "../src/lib/localDate";

// invoiceStatusWrite imports the Appwrite server config, which validates these on load.
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://localhost/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";
const lib = import("../src/lib/server/invoiceStatusWrite");
const today = berlinIsoDate();

type Row = { $id: string; [key: string]: unknown };

/** One stored invoice and the updates it received. `withAttribute: false` behaves like a schema before the migration. */
function store(invoice: Row, withAttribute = true) {
    const updates: Record<string, unknown>[] = [];
    const db = {
        async updateDocument(_db: string, collection: string, id: string, fields: Record<string, unknown>) {
            assert.equal(collection, "invoices");
            assert.equal(id, invoice.$id);
            if (!withAttribute && "paidAt" in fields) {
                throw Object.assign(new Error('Invalid document structure: Unknown attribute: "paidAt"'), { code: 400 });
            }
            updates.push(fields);
            Object.assign(invoice, fields);
            return invoice;
        },
    } as unknown as Pick<Databases, "updateDocument">;
    return { db, invoice, updates };
}

test("marking as paid stores today, or the day that was sent", async () => {
    const { writeInvoiceStatus } = await lib;
    const plain = store({ $id: "inv1", status: "sent" });
    assert.equal(await writeInvoiceStatus(plain.db, plain.invoice, "paid"), today);
    assert.deepEqual(plain.updates, [{ status: "paid", paidAt: today }]);

    const dated = store({ $id: "inv1", status: "sent" });
    const yesterday = addIsoDays(today, -1);
    assert.equal(await writeInvoiceStatus(dated.db, dated.invoice, "paid", yesterday), yesterday);
    assert.deepEqual(dated.updates, [{ status: "paid", paidAt: yesterday }]);
});

test("the day of a paid invoice can be corrected and survives a repeat without a day", async () => {
    const { writeInvoiceStatus } = await lib;
    const earlier = addIsoDays(today, -5);
    const s = store({ $id: "inv1", status: "paid", paidAt: today });
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "paid", earlier), earlier);
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "paid"), earlier);
    assert.equal(s.invoice.paidAt, earlier);
});

test("taking paid back removes the day", async () => {
    const { writeInvoiceStatus } = await lib;
    const s = store({ $id: "inv1", status: "paid", paidAt: today });
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "sent"), null);
    assert.deepEqual(s.updates, [{ status: "sent", paidAt: null }]);
});

test("a day in the future or no day at all is refused and nothing is written", async () => {
    const { writeInvoiceStatus } = await lib;
    const s = store({ $id: "inv1", status: "sent" });
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "paid", addIsoDays(today, 2)), undefined);
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "paid", "14.12.2026"), undefined);
    assert.deepEqual(s.updates, []);
    assert.equal(s.invoice.status, "sent");
    // tomorrow is accepted: a phone east of Berlin is a day ahead around midnight
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "paid", addIsoDays(today, 1)), addIsoDays(today, 1));
});

test("a schema without the paidAt attribute still changes the status", async () => {
    const { writeInvoiceStatus } = await lib;
    const s = store({ $id: "inv1", status: "sent" }, false);
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "paid", addIsoDays(today, -1)), null);
    assert.deepEqual(s.updates, [{ status: "paid" }]);
    assert.equal(await writeInvoiceStatus(s.db, s.invoice, "sent"), null);
    assert.deepEqual(s.updates, [{ status: "paid" }, { status: "sent" }]);
});

test("other errors are not swallowed", async () => {
    const { writeInvoiceStatus } = await lib;
    const db = { updateDocument: async () => { throw Object.assign(new Error("Server Error"), { code: 500 }); } } as unknown as Pick<Databases, "updateDocument">;
    await assert.rejects(writeInvoiceStatus(db, { $id: "inv1", status: "sent" }, "paid"), /Server Error/);
});
