import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";
import { berlinIsoDate } from "../src/lib/localDate";
import { isAppwriteId } from "../src/lib/server/appwriteId";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-idempotency-"));

const DB = "rechly-db";
const lib = import("../src/lib/server/idempotency");
const invoiceWrite = import("../src/lib/server/invoiceWrite");
const offerWrite = import("../src/lib/server/offerWrite");
const today = berlinIsoDate();
const year = today.slice(0, 4);
const request = (key?: string) => ({ headers: { get: (name: string) => (name === "Idempotency-Key" && key !== undefined ? key : null) } });

let owners = 0;

/** A fresh owner with a company and one customer in the real local database. */
async function owner() {
    const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
    const db = getDesktopClients().databases as unknown as Databases;
    const userId = `key-owner-${++owners}`;
    await db.createDocument(DB, "user_company", `${userId}-company`, {
        userId, name: "Musterfirma GmbH", addressLine1: "Musterstraße 1", postalCode: "12345", city: "Musterstadt",
        country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000", nextInvoiceNumber: 7,
    });
    await db.createDocument(DB, "clients", `${userId}-client`, {
        userId, name: "Kunde AG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
    });
    const body = (lines = 2) => ({
        client_id: `${userId}-client`,
        items: Array.from({ length: lines }, (_, i) => ({ description: `Position ${i + 1}`, quantity: 1, price: 100, tax_rate_percent: 19 })),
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

describe("the Idempotency-Key header", () => {
    it("is optional, trimmed, and refused when malformed", async () => {
        const { readIdempotencyKey, IdempotencyKeyError } = await lib;
        assert.equal(readIdempotencyKey(request()), null);
        assert.equal(readIdempotencyKey(request(" 3f2c9a52-6f0e-4c0b-9d2e-1b7a5c1e8a11 ")), "3f2c9a52-6f0e-4c0b-9d2e-1b7a5c1e8a11");
        for (const bad of ["", "short", "has space inside", "x".repeat(129), "käse-12345678", "a/b/c/d/e/f/g"]) {
            assert.throws(() => readIdempotencyKey(request(bad)), IdempotencyKeyError, JSON.stringify(bad));
        }
    });

    it("gives every user, kind of record and line its own valid document id", async () => {
        const { idempotentId } = await lib;
        const id = idempotentId("alice", "invoice", "key-12345678");
        assert.equal(id, idempotentId("alice", "invoice", "key-12345678"));
        assert.equal(isAppwriteId(id), true);
        assert.equal(id.length, 32);
        const others = [
            idempotentId("bob", "invoice", "key-12345678"),
            idempotentId("alice", "offer", "key-12345678"),
            idempotentId("alice", "invoice", "key-12345679"),
            idempotentId("alice", "invoice", "key-12345678", 0),
            idempotentId("alice", "invoice", "key-12345678", 1),
            // joining must not let two different pairs meet
            idempotentId("alice\ninvoice", "", "key-12345678"),
        ];
        assert.equal(new Set([id, ...others]).size, others.length + 1);
    });
});

describe("creating an invoice with a key", () => {
    it("twice gives one invoice with one number and one set of lines", async () => {
        const { createInvoiceRecord } = await invoiceWrite;
        const o = await owner();
        const first = await createInvoiceRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        const second = await createInvoiceRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        assert.equal(first.invoiceNumber, `RE-${year}-0007`);
        assert.equal(second.id, first.id);
        assert.equal(second.invoiceNumber, first.invoiceNumber);
        assert.equal(second.repeated, true);
        assert.equal((await o.own("invoices")).length, 1);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", first.id), ["Position 1", "Position 2"]);
        assert.equal(await o.counter(), 8);
    });

    it("another key, or none, creates another invoice as before", async () => {
        const { createInvoiceRecord } = await invoiceWrite;
        const o = await owner();
        const a = await createInvoiceRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        const b = await createInvoiceRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0002" });
        const c = await createInvoiceRecord(o.db, o.userId, o.body());
        const d = await createInvoiceRecord(o.db, o.userId, o.body());
        assert.equal(new Set([a.id, b.id, c.id, d.id]).size, 4);
        assert.deepEqual([a, b, c, d].map((x) => x.invoiceNumber), [7, 8, 9, 10].map((n) => `RE-${year}-${String(n).padStart(4, "0")}`));
        assert.equal(c.repeated, undefined);
    });

    it("the same key of two users never meets", async () => {
        const { createInvoiceRecord } = await invoiceWrite;
        const [a, b] = [await owner(), await owner()];
        const first = await createInvoiceRecord(a.db, a.userId, a.body(), { idempotencyKey: "change-0001" });
        const other = await createInvoiceRecord(b.db, b.userId, b.body(), { idempotencyKey: "change-0001" });
        assert.notEqual(other.id, first.id);
        assert.equal((await a.own("invoices")).length, 1);
        assert.equal((await b.own("invoices")).length, 1);
    });

    it("again after the first attempt stopped half way adds the missing lines and keeps the number", async () => {
        const { createInvoiceRecord } = await invoiceWrite;
        const o = await owner();
        const broken = failingOnce(o.db, "createDocument", "invoice_items", 2);
        await assert.rejects(createInvoiceRecord(broken, o.userId, o.body(3), { idempotencyKey: "change-0001" }), /connection lost/);
        const [half] = await o.own("invoices");
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", half.$id), ["Position 1"]);

        const again = await createInvoiceRecord(o.db, o.userId, o.body(3), { idempotencyKey: "change-0001" });
        assert.equal(again.id, half.$id);
        assert.equal(again.invoiceNumber, half.invoiceNumber);
        assert.equal((await o.own("invoices")).length, 1);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", again.id), ["Position 1", "Position 2", "Position 3"]);
        // the next invoice does not reuse the number
        assert.notEqual((await createInvoiceRecord(o.db, o.userId, o.body())).invoiceNumber, again.invoiceNumber);
    });

    it("again after the draft was changed returns it and leaves its lines alone", async () => {
        const { createInvoiceRecord } = await invoiceWrite;
        const o = await owner();
        const first = await createInvoiceRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        // edited meanwhile: one line removed, the invoice saved
        const [gone] = (await o.db.listDocuments(DB, "invoice_items", [])).documents.filter((d) => d.invoiceId === first.id && d.description === "Position 2");
        await o.db.deleteDocument(DB, "invoice_items", gone.$id);
        await o.db.updateDocument(DB, "invoices", first.id, { notes: "geändert" });

        const again = await createInvoiceRecord(o.db, o.userId, o.body(), { idempotencyKey: "change-0001" });
        assert.equal(again.id, first.id);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", first.id), ["Position 1"]);
    });

    it("again with an own number is not refused as taken", async () => {
        const { createInvoiceRecord } = await invoiceWrite;
        const o = await owner();
        const body = { ...o.body(), invoice_number: "EIGENE-1" };
        const first = await createInvoiceRecord(o.db, o.userId, body, { idempotencyKey: "change-0001" });
        const second = await createInvoiceRecord(o.db, o.userId, body, { idempotencyKey: "change-0001" });
        assert.equal(second.id, first.id);
        assert.equal(second.invoiceNumber, "EIGENE-1");
        await assert.rejects(createInvoiceRecord(o.db, o.userId, body, { idempotencyKey: "change-0002" }), (e: { status?: number }) => e.status === 409);
    });

    it("at the same moment twice gives the number of the invoice that was created", async () => {
        const { createInvoiceRecord } = await invoiceWrite;
        const { idempotentId } = await lib;
        const o = await owner();
        const id = idempotentId(o.userId, "invoice", "change-0001");
        // the other request wins between this request's look-up and its create
        const racing = new Proxy(o.db, {
            get(target, key) {
                if (key !== "createDocument") return Reflect.get(target, key).bind(target);
                return async (db: string, table: string, docId: string, data: Record<string, unknown>, permissions?: string[]) => {
                    if (table === "invoices" && docId === id) await target.createDocument(db, table, docId, { ...data, invoiceNumber: "RE-ANDERE" }, permissions);
                    return target.createDocument(db, table, docId, data, permissions);
                };
            },
        });
        const created = await createInvoiceRecord(racing, o.userId, o.body(), { idempotencyKey: "change-0001" });
        assert.equal(created.id, id);
        assert.equal(created.invoiceNumber, "RE-ANDERE");
        assert.equal((await o.own("invoices")).length, 1);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", id), ["Position 1", "Position 2"]);
    });
});

describe("creating a quote with a key", () => {
    const offer = (o: Awaited<ReturnType<typeof owner>>, lines = 2) => ({ ...o.body(lines), offer_number: "AN-2026-001", issue_date: today });

    it("twice gives one quote with one set of lines", async () => {
        const { createOfferRecord } = await offerWrite;
        const o = await owner();
        const first = await createOfferRecord(o.db, o.userId, offer(o), { idempotencyKey: "change-0001" });
        const second = await createOfferRecord(o.db, o.userId, offer(o), { idempotencyKey: "change-0001" });
        assert.equal(second.id, first.id);
        assert.equal(second.totalGross, 238);
        assert.equal((await o.own("offers")).length, 1);
        assert.deepEqual(await o.lines("offer_items", "offerId", first.id), ["Position 1", "Position 2"]);
        const third = await createOfferRecord(o.db, o.userId, offer(o));
        assert.notEqual(third.id, first.id);
    });

    it("again after the first attempt stopped half way adds the missing lines", async () => {
        const { createOfferRecord } = await offerWrite;
        const o = await owner();
        const broken = failingOnce(o.db, "createDocument", "offer_items", 2);
        await assert.rejects(createOfferRecord(broken, o.userId, offer(o, 3), { idempotencyKey: "change-0001" }), /connection lost/);
        const again = await createOfferRecord(o.db, o.userId, offer(o, 3), { idempotencyKey: "change-0001" });
        assert.equal((await o.own("offers")).length, 1);
        assert.deepEqual(await o.lines("offer_items", "offerId", again.id), ["Position 1", "Position 2", "Position 3"]);
    });
});

describe("turning a quote into an invoice", () => {
    async function sentOffer(o: Awaited<ReturnType<typeof owner>>) {
        const id = `${o.userId}-offer`;
        await o.db.createDocument(DB, "offers", id, {
            userId: o.userId, clientId: o.clientId, offerNumber: "AN-2026-001", issueDate: today, status: "sent",
            subtotal: 200, totalVat: 38, totalGross: 238,
        });
        for (const n of [1, 2]) {
            await o.db.createDocument(DB, "offer_items", `${id}-item-${n}`, {
                offerId: id, description: `Position ${n}`, quantity: 1, price: 100, taxRatePercent: 19, subtotal: 100, taxAmount: 19, total: 119,
            });
        }
        return id;
    }

    it("again after it stopped before the quote was marked gives the same invoice", async () => {
        const { convertOfferToInvoice } = await offerWrite;
        const o = await owner();
        const id = await sentOffer(o);
        // the invoice and its lines exist, marking the quote fails
        await assert.rejects(convertOfferToInvoice(failingOnce(o.db, "updateDocument", "offers", 1), o.userId, id), /connection lost/);
        assert.equal((await o.db.getDocument(DB, "offers", id)).status, "sent");
        const [half] = await o.own("invoices");

        const again = await convertOfferToInvoice(o.db, o.userId, id);
        assert.equal(again.invoiceId, half.$id);
        assert.equal(again.invoiceNumber, `RE-${year}-0007`);
        assert.equal((await o.own("invoices")).length, 1);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", half.$id), ["Position 1", "Position 2"]);
        const marked = await o.db.getDocument(DB, "offers", id);
        assert.equal(marked.status, "converted");
        assert.equal(marked.convertedInvoiceId, half.$id);
        assert.equal(await o.counter(), 8);
    });

    it("again after it stopped between two lines adds the missing line", async () => {
        const { convertOfferToInvoice } = await offerWrite;
        const o = await owner();
        const id = await sentOffer(o);
        await assert.rejects(convertOfferToInvoice(failingOnce(o.db, "createDocument", "invoice_items", 2), o.userId, id), /connection lost/);
        const again = await convertOfferToInvoice(o.db, o.userId, id);
        assert.equal((await o.own("invoices")).length, 1);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", again.invoiceId), ["Position 1", "Position 2"]);
    });
});

describe("cancelling an invoice with a key", () => {
    async function sentInvoice(o: Awaited<ReturnType<typeof owner>>) {
        const { createInvoiceRecord } = await invoiceWrite;
        const created = await createInvoiceRecord(o.db, o.userId, o.body());
        await o.db.updateDocument(DB, "invoices", created.id, { status: "sent" });
        return created.id;
    }
    const notes = async (o: Awaited<ReturnType<typeof owner>>) => (await o.own("invoices")).filter((d) => d.correctionType === "credit_note");

    it("twice gives one credit note with one number and one set of lines", async () => {
        const { createCorrectionRecord } = await import("../src/lib/server/invoiceCorrection");
        const o = await owner();
        const id = await sentInvoice(o);
        const first = await createCorrectionRecord(o.db, o.userId, id, "credit_note", { idempotencyKey: "change-0001" });
        const second = await createCorrectionRecord(o.db, o.userId, id, "credit_note", { idempotencyKey: "change-0001" });
        assert.equal(second.invoiceId, first.invoiceId);
        assert.equal(second.invoiceNumber, first.invoiceNumber);
        assert.equal(second.totalGross, -238);
        assert.equal((await notes(o)).length, 1);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", first.invoiceId), ["Position 1", "Position 2"]);
        // without a key a second credit note is created, as before
        const other = await createCorrectionRecord(o.db, o.userId, id, "credit_note");
        assert.notEqual(other.invoiceId, first.invoiceId);
        assert.equal((await notes(o)).length, 2);
    });

    it("again after the first attempt stopped half way adds the missing line", async () => {
        const { createCorrectionRecord } = await import("../src/lib/server/invoiceCorrection");
        const o = await owner();
        const id = await sentInvoice(o);
        const broken = failingOnce(o.db, "createDocument", "invoice_items", 2);
        await assert.rejects(createCorrectionRecord(broken, o.userId, id, "credit_note", { idempotencyKey: "change-0001" }), /connection lost/);
        const again = await createCorrectionRecord(o.db, o.userId, id, "credit_note", { idempotencyKey: "change-0001" });
        assert.equal((await notes(o)).length, 1);
        assert.deepEqual(await o.lines("invoice_items", "invoiceId", again.invoiceId), ["Position 1", "Position 2"]);
    });

    it("the same key on two invoices gives two credit notes", async () => {
        const { createCorrectionRecord } = await import("../src/lib/server/invoiceCorrection");
        const o = await owner();
        const [a, b] = [await sentInvoice(o), await sentInvoice(o)];
        const first = await createCorrectionRecord(o.db, o.userId, a, "credit_note", { idempotencyKey: "change-0001" });
        const second = await createCorrectionRecord(o.db, o.userId, b, "credit_note", { idempotencyKey: "change-0001" });
        assert.notEqual(second.invoiceId, first.invoiceId);
        assert.equal((await notes(o)).length, 2);
    });
});

describe("createOnce for single records", () => {
    it("returns the first record for the same id and passes other conflicts on", async () => {
        const { createOnce, idempotentId } = await lib;
        const o = await owner();
        const id = idempotentId(o.userId, "product", "change-0001");
        let calls = 0;
        const create = () => {
            calls++;
            return o.db.createDocument(DB, "products", id, { userId: o.userId, name: `Leuchte ${calls}`, price: 12, taxRatePercent: 19 });
        };
        const first = await createOnce(o.db, "products", id, o.userId, true, create);
        const second = await createOnce(o.db, "products", id, o.userId, true, create);
        assert.equal(first.repeated, false);
        assert.equal(second.repeated, true);
        assert.equal(second.doc.$id, id);
        assert.equal(second.doc.name, "Leuchte 1");
        assert.equal((await o.own("products")).length, 1);
        // without a key the conflict is not swallowed
        await assert.rejects(createOnce(o.db, "products", id, o.userId, false, create), (e: { code?: number }) => e.code === 409);
        // a record of somebody else under this id is never handed out
        await assert.rejects(createOnce(o.db, "products", id, "somebody-else", true, create), (e: { code?: number }) => e.code === 409);
    });
});
