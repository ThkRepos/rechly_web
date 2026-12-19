import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";
import { addIsoDays, berlinIsoDate } from "../src/lib/localDate";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-number-series-"));

const DB = "rechly-db";
const write = import("../src/lib/server/invoiceWrite");
const today = berlinIsoDate();
const year = today.slice(0, 4);
const lastYear = String(Number(year) - 1);
const yearMonth = today.slice(0, 7).replace("-", "");
const pad = (n: number) => String(n).padStart(4, "0");

let owners = 0;

/** A fresh owner with company settings and existing invoice numbers (real local database). */
async function owner(company: Record<string, unknown>, numbers: Array<string | Record<string, unknown>> = []) {
    const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
    const db = getDesktopClients().databases as unknown as Databases;
    const userId = `owner-${++owners}`;
    await db.createDocument(DB, "user_company", `${userId}-company`, {
        userId, name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
        country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000", ...company,
    });
    await db.createDocument(DB, "clients", `${userId}-client`, {
        userId, name: "Kunde AG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
    });
    for (const [index, entry] of numbers.entries()) {
        const fields = typeof entry === "string" ? { invoiceNumber: entry } : entry;
        await db.createDocument(DB, "invoices", `${userId}-inv-${index}`, {
            userId, clientId: `${userId}-client`, issueDate: today, status: "sent", ...fields,
        });
    }
    const counter = async () => (await db.getDocument(DB, "user_company", `${userId}-company`)).nextInvoiceNumber;
    const create = async () => (await (await write).createInvoiceRecord(db, userId, {
        client_id: `${userId}-client`,
        items: [{ description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 }],
    })).invoiceNumber;
    const preview = async (suggest = false) => (await (await write).previewInvoiceNumber(db, userId, { suggest }));
    return { db, userId, clientId: `${userId}-client`, counter, create, preview };
}

describe("preview and allocation follow the same rule", () => {
    const cases: Array<[string, Record<string, unknown>, Array<string | Record<string, unknown>>, string]> = [
        ["a credit note does not move invoice numbers", { nextInvoiceNumber: 13 },
            [`RE-${year}-0012`, { invoiceNumber: `GS-${yearMonth}-4821`, correctionType: "credit_note" }, `GS-${year}-0040`], `RE-${year}-0013`],
        ["an old random quote number does not move invoice numbers", { nextInvoiceNumber: 13 },
            [`RE-${year}-0012`, `RE-${yearMonth}-347`], `RE-${year}-0013`],
        ["time invoices do not move invoice numbers", { nextInvoiceNumber: 13 },
            [`RE-${year}-0012`, `ZEIT-${year}-0500`], `RE-${year}-0013`],
        ["a taken number is skipped", { nextInvoiceNumber: 13 },
            [`RE-${year}-0013`, `RE-${year}-0014`], `RE-${year}-0015`],
        ["other series alone do not start the sequence higher", {},
            [`GS-${yearMonth}-4821`, `RE-${yearMonth}-347`], `RE-${year}-0001`],
        ["imported history continues when no counter is stored", {},
            [`RE-${year}-0149`, `RE-${year}-0150`], `RE-${year}-0151`],
        ["imported history continues when settings stored their default counter 1", { nextInvoiceNumber: 1 },
            [`RE-${year}-0149`, `RE-${year}-0150`, `GS-${yearMonth}-4821`], `RE-${year}-0151`],
        ["a counter set back to 1 starts the new year at 1", { nextInvoiceNumber: 1 },
            [`RE-${lastYear}-0150`], `RE-${year}-0001`],
        ["the running number is read from the owner's format, not from the last digits",
            { nextInvoiceNumber: 1, invoiceNumberPrefix: "MM", invoiceNumberPattern: "{PREFIX}-{NUM}/{YYYY}" },
            [`MM-7/${year}`], `MM-8/${year}`],
        ["credit notes are ignored even when their number fits the owner's format",
            { nextInvoiceNumber: 1, invoiceNumberPrefix: "GS" },
            [`GS-${year}-0003`, { invoiceNumber: `GS-${year}-0900`, correctionType: "credit_note" }], `GS-${year}-0004`],
    ];
    for (const [name, company, numbers, expected] of cases) {
        it(name, async () => {
            const o = await owner(company, numbers);
            assert.equal((await o.preview()).number, expected, "preview");
            assert.equal(await o.create(), expected, "created invoice");
        });
    }

    it("more than 50 taken numbers after the counter do not block new invoices", async () => {
        const o = await owner({ nextInvoiceNumber: 3 }, Array.from({ length: 120 }, (_, i) => `RE-${year}-${pad(i + 1)}`));
        assert.equal((await o.preview()).number, `RE-${year}-0121`);
        assert.equal(await o.create(), `RE-${year}-0121`);
        assert.equal(await o.counter(), 122);
    });

    it("the preview reserves nothing", async () => {
        const o = await owner({ nextInvoiceNumber: 5 });
        await o.preview();
        await o.preview(true);
        assert.equal(await o.counter(), 5);
    });
});

describe("suggesting the counter from history (settings button)", () => {
    it("continues numbers of earlier years and ignores other series", async () => {
        const o = await owner({ nextInvoiceNumber: 1 }, [`RE-${lastYear}-0150`, `GS-${yearMonth}-4821`, `RE-${yearMonth}-347`]);
        assert.equal((await o.preview(true)).next, 151);
    });

    it("continues history imported in another number format", async () => {
        const o = await owner({ nextInvoiceNumber: 1 }, ["R-1042", "R-1041", `KR-${year}-2000`, `ZEIT-${year}-3000`]);
        assert.equal((await o.preview(true)).next, 1043);
    });

    it("never suggests less than the stored counter", async () => {
        const o = await owner({ nextInvoiceNumber: 200 }, [`RE-${year}-0012`]);
        assert.equal((await o.preview(true)).next, 200);
    });
});

describe("a number taken by a parallel request", () => {
    it("is replaced by the next number of the owner's format", async () => {
        const o = await owner({ nextInvoiceNumber: 7, invoiceNumberPattern: "{PREFIX}-{NUM}/{YYYY}" });
        // Another request stores the same number just before this invoice is written.
        const racing = new Proxy(o.db, {
            get(target, key) {
                if (key !== "createDocument") return Reflect.get(target, key).bind(target);
                return async (db: string, table: string, id: string, data: Record<string, unknown>, permissions?: string[]) => {
                    if (table === "invoices") await target.createDocument(db, table, `${o.userId}-rival`, data, permissions);
                    return target.createDocument(db, table, id, data, permissions);
                };
            },
        });
        const created = await (await write).createInvoiceRecord(racing, o.userId, {
            client_id: o.clientId,
            items: [{ description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 }],
        });
        assert.equal(created.invoiceNumber, `RE-8/${year}`);
    });
});

describe("invoices made from quotes", () => {
    async function offer(o: Awaited<ReturnType<typeof owner>>, id: string) {
        await o.db.createDocument(DB, "offers", id, {
            userId: o.userId, clientId: o.clientId, offerNumber: `AN-${id}`, issueDate: today, status: "sent",
            subtotal: 100, totalVat: 19, totalGross: 119,
        });
        await o.db.createDocument(DB, "offer_items", `${id}-item`, {
            offerId: id, description: "Beratung", quantity: 1, price: 100, taxRatePercent: 19, subtotal: 100, taxAmount: 19, total: 119,
        });
        return id;
    }

    it("take the owner's format and counter, skip taken numbers and get a due date", async () => {
        const { convertOfferToInvoice } = await import("../src/lib/server/offerWrite");
        const o = await owner(
            { nextInvoiceNumber: 12, invoiceNumberPrefix: "MM", invoiceNumberPattern: "{PREFIX}/{YYYY}/{NUM:3}", paymentTermsDefault: "Zahlbar innerhalb von 30 Tagen" },
            [`MM/${year}/012`],
        );
        const expected = (await o.preview()).number;
        const result = await convertOfferToInvoice(o.db, o.userId, await offer(o, `${o.userId}-offer`));
        assert.equal(result.invoiceNumber, `MM/${year}/013`);
        assert.equal(result.invoiceNumber, expected);
        assert.equal(await o.counter(), 14);
        const invoice = await o.db.getDocument(DB, "invoices", result.invoiceId);
        assert.equal(invoice.dueDate, addIsoDays(today, 30));
        assert.equal(invoice.status, "draft");
    });

    it("are made once and stay linked to the quote", async () => {
        const { convertOfferToInvoice } = await import("../src/lib/server/offerWrite");
        const o = await owner({ nextInvoiceNumber: 12 });
        const id = await offer(o, `${o.userId}-offer`);
        const first = await convertOfferToInvoice(o.db, o.userId, id);
        const second = await convertOfferToInvoice(o.db, o.userId, id);
        assert.equal(second.alreadyConverted, true);
        assert.equal(second.invoiceId, first.invoiceId);
        assert.equal((await o.db.getDocument(DB, "offers", id)).convertedInvoiceId, first.invoiceId);
        assert.equal(await o.counter(), 13);
    });
});

describe("credit notes and corrections", () => {
    it("count in their own series, ignore old random numbers and leave the invoice counter alone", async () => {
        const { createCorrectionRecord } = await import("../src/lib/server/invoiceCorrection");
        const o = await owner({ nextInvoiceNumber: 13 }, [`RE-${year}-0012`, `GS-${yearMonth}-4821`, `KR-${yearMonth}-9000`]);
        const original = `${o.userId}-inv-0`;
        const make = async (type: "credit_note" | "correction") =>
            (await createCorrectionRecord(o.db, o.userId, original, type)).invoiceNumber;
        assert.equal(await make("credit_note"), `GS-${year}-0001`);
        assert.equal(await make("credit_note"), `GS-${year}-0002`);
        assert.equal(await make("correction"), `KR-${year}-0001`);
        assert.equal(await o.counter(), 13);
        assert.equal((await o.preview()).number, `RE-${year}-0013`);
        // Existing documents keep their numbers.
        assert.equal((await o.db.getDocument(DB, "invoices", `${o.userId}-inv-1`)).invoiceNumber, `GS-${yearMonth}-4821`);
    });
});
