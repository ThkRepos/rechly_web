import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";
import { berlinIsoDate } from "../src/lib/localDate";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-recurring-bank-"));

const DB = "rechly-db";
const recurringWrite = import("../src/lib/server/recurringWrite");
const bankUnmatch = import("../src/lib/server/bankUnmatch");
const today = berlinIsoDate();

let owners = 0;

/** A fresh owner with a company and one customer in the real local database. */
async function owner() {
    const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
    const db = getDesktopClients().databases as unknown as Databases;
    const userId = `books-owner-${++owners}`;
    await db.createDocument(DB, "user_company", `${userId}-company`, {
        userId, name: "Musterfirma GmbH", addressLine1: "Musterstraße 1", postalCode: "12345", city: "Musterstadt",
        country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000", nextInvoiceNumber: 7,
    });
    await db.createDocument(DB, "clients", `${userId}-client`, {
        userId, name: "Kunde AG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
    });
    const body = (lines = 2) => ({
        template_name: "Wartung", client_id: `${userId}-client`, interval: "monthly", next_due_date: "2026-01-31",
        items: Array.from({ length: lines }, (_, i) => ({ description: `Position ${i + 1}`, quantity: 1, price: 100, tax_rate_percent: 19, unit_of_measure: "Stück" })),
    });
    const own = async (table: string) => (await db.listDocuments(DB, table, [])).documents.filter((d) => d.userId === userId);
    const lines = async (table: string, field: string, id: string) =>
        (await db.listDocuments(DB, table, [])).documents.filter((d) => d[field] === id).map((d) => d.description).sort();
    const counter = async () => (await db.getDocument(DB, "user_company", `${userId}-company`)).nextInvoiceNumber;
    return { db, userId, clientId: `${userId}-client`, body, own, lines, counter };
}

/** The same database, but one chosen call fails once, as when the server stops half way. */
function failingOnce(db: Databases, method: "createDocument" | "updateDocument", table: string, nth: number): Databases {
    let seen = 0;
    let done = false;
    return new Proxy(db, {
        get(target, key) {
            const original = Reflect.get(target, key);
            if (typeof original !== "function") return original;
            if (key !== method) return original.bind(target);
            return async (...args: unknown[]) => {
                if (!done && args[1] === table && ++seen === nth) {
                    done = true;
                    throw Object.assign(new Error("connection lost"), { code: 500 });
                }
                return (original as (...a: unknown[]) => unknown).apply(target, args);
            };
        },
    });
}

describe("creating a recurring invoice with a key", () => {
    it("twice gives one recurring invoice with one set of lines", async () => {
        const { createRecurringRecord } = await recurringWrite;
        const o = await owner();
        const first = await createRecurringRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        const second = await createRecurringRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        assert.equal(second.id, first.id);
        assert.equal(second.repeated, true);
        assert.equal((await o.own("recurring_invoices")).length, 1);
        assert.deepEqual(await o.lines("recurring_invoice_items", "recurringInvoiceId", first.id), ["Position 1", "Position 2"]);
    });

    it("without a key, or with another, creates another one as before", async () => {
        const { createRecurringRecord } = await recurringWrite;
        const o = await owner();
        const a = await createRecurringRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        const b = await createRecurringRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0002" });
        const c = await createRecurringRecord(o.db, o.userId, o.body());
        assert.equal(new Set([a.id, b.id, c.id]).size, 3);
        assert.equal((await o.own("recurring_invoices")).length, 3);
    });

    it("again after the first attempt stopped half way adds the missing lines", async () => {
        const { createRecurringRecord } = await recurringWrite;
        const o = await owner();
        const broken = failingOnce(o.db, "createDocument", "recurring_invoice_items", 2);
        await assert.rejects(createRecurringRecord(broken, o.userId, o.body(3), { idempotencyKey: "change-0001" }), /connection lost/);
        const again = await createRecurringRecord(o.db, o.userId, o.body(3), { idempotencyKey: "change-0001" });
        assert.deepEqual(await o.lines("recurring_invoice_items", "recurringInvoiceId", again.id), ["Position 1", "Position 2", "Position 3"]);
    });
});

describe("making the next invoice with a key", () => {
    it("twice gives one invoice, one number, and moves the next date on once (31 Jan -> 28 Feb)", async () => {
        const { createRecurringRecord, generateFromRecurring } = await recurringWrite;
        const o = await owner();
        const { id } = await createRecurringRecord(o.db, o.userId, o.body());
        const first = await generateFromRecurring(o.db, o.userId, id, { idempotencyKey: "generate-0001" });
        const second = await generateFromRecurring(o.db, o.userId, id, { idempotencyKey: "generate-0001" });
        assert.ok(first && second);
        assert.equal(second.invoiceId, first.invoiceId);
        assert.equal(second.repeated, true);
        const invoices = await o.own("invoices");
        assert.equal(invoices.length, 1);
        assert.equal(invoices[0].status, "draft");
        assert.equal(invoices[0].issueDate, today);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", first.invoiceId), ["Position 1", "Position 2"]);
        assert.equal(await o.counter(), 8);
        const template = await o.db.getDocument(DB, "recurring_invoices", id);
        assert.equal(template.nextDueDate, "2026-02-28");
        assert.equal(template.lastCreatedInvoiceId, first.invoiceId);
    });

    it("another key makes the following invoice", async () => {
        const { createRecurringRecord, generateFromRecurring } = await recurringWrite;
        const o = await owner();
        const { id } = await createRecurringRecord(o.db, o.userId, o.body());
        const a = await generateFromRecurring(o.db, o.userId, id, { idempotencyKey: "generate-0001" });
        const b = await generateFromRecurring(o.db, o.userId, id, { idempotencyKey: "generate-0002" });
        assert.notEqual(a!.invoiceId, b!.invoiceId);
        assert.equal((await o.db.getDocument(DB, "recurring_invoices", id)).nextDueDate, "2026-03-28");
    });

    it("again after the first attempt stopped before the date moved on: same invoice, the date moves on once", async () => {
        const { createRecurringRecord, generateFromRecurring } = await recurringWrite;
        const o = await owner();
        const { id } = await createRecurringRecord(o.db, o.userId, o.body());
        const broken = failingOnce(o.db, "updateDocument", "recurring_invoices", 1);
        await assert.rejects(generateFromRecurring(broken, o.userId, id, { idempotencyKey: "generate-0001" }), /connection lost/);
        assert.equal((await o.db.getDocument(DB, "recurring_invoices", id)).nextDueDate, "2026-01-31");
        const again = await generateFromRecurring(o.db, o.userId, id, { idempotencyKey: "generate-0001" });
        assert.equal((await o.own("invoices")).length, 1);
        const template = await o.db.getDocument(DB, "recurring_invoices", id);
        assert.equal(template.nextDueDate, "2026-02-28");
        assert.equal(template.lastCreatedInvoiceId, again!.invoiceId);
    });

    it("again after a line was lost adds the missing line", async () => {
        const { createRecurringRecord, generateFromRecurring } = await recurringWrite;
        const o = await owner();
        const { id } = await createRecurringRecord(o.db, o.userId, o.body(3));
        const broken = failingOnce(o.db, "createDocument", "invoice_items", 2);
        await assert.rejects(generateFromRecurring(broken, o.userId, id, { idempotencyKey: "generate-0001" }), /connection lost/);
        const again = await generateFromRecurring(o.db, o.userId, id, { idempotencyKey: "generate-0001" });
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", again!.invoiceId), ["Position 1", "Position 2", "Position 3"]);
        assert.equal(await o.counter(), 8);
    });

    it("someone else's recurring invoice is not found", async () => {
        const { createRecurringRecord, generateFromRecurring } = await recurringWrite;
        const [a, b] = [await owner(), await owner()];
        const { id } = await createRecurringRecord(a.db, a.userId, a.body());
        assert.equal(await generateFromRecurring(b.db, b.userId, id, { idempotencyKey: "generate-0001" }), null);
        assert.equal((await b.own("invoices")).length, 0);
    });
});

describe("taking back a bank assignment", () => {
    async function matched(o: Awaited<ReturnType<typeof owner>>, invoice: Record<string, unknown>, line: Record<string, unknown> = {}) {
        const invoiceId = `${o.userId}-inv-${Math.random().toString(36).slice(2, 8)}`;
        const txId = `${o.userId}-tx-${Math.random().toString(36).slice(2, 8)}`;
        await o.db.createDocument(DB, "invoices", invoiceId, { userId: o.userId, clientId: o.clientId, invoiceNumber: "RE-2026-0007", status: "paid", paidAt: "2026-12-17", totalGross: 119, ...invoice });
        await o.db.createDocument(DB, "bank_transactions", txId, { userId: o.userId, bookingDate: "2026-12-17", amount: 119, currency: "EUR", status: "matched", matchedInvoiceId: invoiceId, ...line });
        return { invoiceId, txId };
    }

    it("opens the line and sets the invoice back to sent when the assignment paid it", async () => {
        const { unmatchTransaction } = await bankUnmatch;
        const o = await owner();
        const { invoiceId, txId } = await matched(o, {});
        assert.equal(await unmatchTransaction(o.db, o.userId, txId), "done");
        const tx = await o.db.getDocument(DB, "bank_transactions", txId);
        assert.equal(tx.status, "unmatched");
        assert.equal(tx.matchedInvoiceId ?? null, null);
        const invoice = await o.db.getDocument(DB, "invoices", invoiceId);
        assert.equal(invoice.status, "sent");
        assert.equal(invoice.paidAt ?? null, null);
        // A repeat after a lost answer is harmless.
        assert.equal(await unmatchTransaction(o.db, o.userId, txId), "done");
    });

    it("leaves an invoice paid on another day as paid", async () => {
        const { unmatchTransaction } = await bankUnmatch;
        const o = await owner();
        const { invoiceId, txId } = await matched(o, { paidAt: "2026-12-01" });
        assert.equal(await unmatchTransaction(o.db, o.userId, txId), "done");
        assert.equal((await o.db.getDocument(DB, "invoices", invoiceId)).status, "paid");
        assert.equal((await o.db.getDocument(DB, "bank_transactions", txId)).status, "unmatched");
    });

    it("an ignored line, and someone else's, are refused", async () => {
        const { unmatchTransaction } = await bankUnmatch;
        const [a, b] = [await owner(), await owner()];
        const { txId } = await matched(a, {}, { status: "ignored" });
        assert.equal(await unmatchTransaction(a.db, a.userId, txId), "notMatched");
        const other = await matched(a, {});
        assert.equal(await unmatchTransaction(b.db, b.userId, other.txId), "notFound");
        assert.equal((await a.db.getDocument(DB, "bank_transactions", other.txId)).status, "matched");
    });
});
