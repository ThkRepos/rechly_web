import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Databases } from "node-appwrite";
import {
    checkSkonto, eInvoicePaymentTerms, invoiceSkonto, parsePaymentAgreement, parseSkonto, paymentFields,
    receivedAmount, skontoFromDoc, skontoSentence, splitSkonto,
} from "../src/lib/skonto";
import { findAutoMatchInvoice, paysWithSkonto } from "../src/lib/bank/autoMatch";
import { buildInvoiceFormData } from "../src/lib/invoiceForm";
import { monthlyCashflow } from "../src/lib/cashflow";
import { generateXRechnungXML } from "../src/lib/eRechnung/xrechnung";
import { complianceCases } from "./fixtures/compliance-cases";

// The server modules load the Appwrite config, which validates these on load.
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://localhost/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";

const invoice = { issue_date: "2026-12-22", total_gross: 1190, skonto_percent: 2, skonto_days: 10 };

describe("amounts and dates", () => {
    it("counts the days from the invoice date and takes the percentage of the gross total", () => {
        assert.deepEqual(invoiceSkonto(invoice), { percent: 2, days: 10, until: "2027-01-01", amount: 23.8, payable: 1166.2 });
        // 3 % of 33.50 is 1.005: rounded half up like every other amount
        assert.deepEqual(invoiceSkonto({ ...invoice, total_gross: 33.5, skonto_percent: 3 })?.amount, 1.01);
    });
    it("is never granted on credit notes, empty invoices or half-filled fields", () => {
        assert.equal(invoiceSkonto({ ...invoice, correction_type: "credit_note" }), null);
        assert.equal(invoiceSkonto({ ...invoice, total_gross: 0 }), null);
        assert.equal(invoiceSkonto({ ...invoice, total_gross: -119 }), null);
        assert.equal(invoiceSkonto({ ...invoice, skonto_days: undefined }), null);
        assert.equal(invoiceSkonto({ issue_date: "2026-12-22", total_gross: 1190 }), null);
    });
    it("prints percentage, last day and both amounts", () => {
        assert.equal(skontoSentence(invoice), "2 % Skonto bei Zahlung bis 01.01.2027 (innerhalb von 10 Tagen): 23,80 € Abzug, Zahlbetrag 1.166,20 €.");
        assert.equal(skontoSentence({ ...invoice, skonto_percent: 2.5, skonto_days: 1 }), "2,5 % Skonto bei Zahlung bis 23.12.2026 (innerhalb von 1 Tag): 29,75 € Abzug, Zahlbetrag 1.160,25 €.");
        assert.match(skontoSentence(invoice, "en")!, /^2% early payment discount if paid by 01\.01\.2027 \(within 10 days\): €23\.80 deduction, amount payable €1,166\.20\.$/);
        assert.equal(skontoSentence({ ...invoice, skonto_percent: null }), null);
    });
});

describe("checking the input", () => {
    const check = (percent: unknown, days: unknown, dueDate = "2027-01-21") => checkSkonto({ percent, days, issueDate: "2026-12-22", dueDate });
    it("accepts both fields or none", () => {
        assert.deepEqual(check(2, 10), { terms: { percent: 2, days: 10 } });
        assert.deepEqual(check(null, null), { terms: null });
        assert.deepEqual(check("", undefined), { terms: null });
        assert.equal(check(2, null).problem, "incomplete");
        assert.equal(check(null, 10).problem, "incomplete");
    });
    it("refuses values the e-invoice cannot express", () => {
        for (const percent of [0, -1, 100, 2.555, "2", NaN]) assert.equal(check(percent, 10).problem, "percent", String(percent));
        for (const days of [0, -3, 1.5, 366, "10"]) assert.equal(check(2, days).problem, "days", String(days));
        assert.equal(check(2.25, 10).problem, undefined);
    });
    it("refuses a period that ends after the due date, not one that ends on it", () => {
        assert.equal(check(2, 10, "2027-01-01").problem, undefined);
        assert.equal(check(2, 11, "2027-01-01").problem, "afterDueDate");
    });
});

describe("e-invoice (BT-20, rule BR-DE-18)", () => {
    // The pattern of the official XRechnung schematron, applied to every line that starts with #.
    const LINE = /^#(SKONTO)#TAGE=([0-9]+#PROZENT=[0-9]+\.[0-9]{2})(#BASISBETRAG=-?[0-9]+\.[0-9]{2})?#$/;
    const terms = (xml: string) => /<ram:SpecifiedTradePaymentTerms>\s*<ram:Description>([\s\S]*?)<\/ram:Description>/.exec(xml)?.[1];

    it("writes one line in the prescribed form, after the free text and with a line break", () => {
        assert.equal(eInvoicePaymentTerms({ ...invoice, payment_terms: "Zahlbar innerhalb von 30 Tagen." }), "Zahlbar innerhalb von 30 Tagen.\n#SKONTO#TAGE=10#PROZENT=2.00#\n");
        assert.equal(eInvoicePaymentTerms({ ...invoice, skonto_percent: 2.5 }), "#SKONTO#TAGE=10#PROZENT=2.50#\n");
        assert.equal(eInvoicePaymentTerms({ ...invoice, skonto_percent: null, payment_terms: "14 Tage netto" }), "14 Tage netto");
    });
    it("does not state a line typed by hand a second time", () => {
        assert.equal(eInvoicePaymentTerms({ ...invoice, payment_terms: "Danke.\n#SKONTO#TAGE=7#PROZENT=3.00#" }), "Danke.\n#SKONTO#TAGE=10#PROZENT=2.00#\n");
    });
    it("ends up in the XML of both profiles", () => {
        for (const profile of ["xrechnung", "en16931"] as const) {
            for (const name of ["skonto", "skontoOnly"] as const) {
                const { invoice: inv, company } = complianceCases()[name];
                const text = terms(generateXRechnungXML(inv, company, profile));
                assert.ok(text, `${name} ${profile}`);
                assert.match(text, /#\n$/, "a line break follows the closing #");
                const lines = text.split("\n").filter((line) => line.startsWith("#"));
                assert.equal(lines.length, 1);
                assert.match(lines[0], LINE);
            }
        }
    });
});

describe("reading the user's own words", () => {
    const parsed = (text: string) => {
        const { dueDays, skonto } = parsePaymentAgreement(text);
        return [dueDays, skonto?.percent ?? null, skonto?.days ?? null];
    };
    it("keeps the agreed days instead of a fixed seven", () => {
        assert.deepEqual(parsed("10 Std. Beratung à 120€, zahlbar in 14 Tagen mit 2% Skonto"), [14, 2, 14]);
        assert.deepEqual(parsed("Skonto 14 Tage 2%, 30 Tage netto"), [30, 2, 14]);
        assert.deepEqual(parsed("14 Tage 2 % Skonto, 30 Tage netto"), [30, 2, 14]);
        assert.deepEqual(parsed("zahlbar in 30 Tagen, 3 Prozent Skonto innerhalb von 10 Tagen"), [30, 3, 10]);
        assert.deepEqual(parsed("2,5 % Skonto bei Zahlung innerhalb von 8 Tagen, zahlbar in 30 Tagen"), [30, 2.5, 8]);
    });
    it("asks for the days when none are named", () => {
        assert.deepEqual(parsed("5 Std. à 80€ mit 3 Prozent Skonto"), [null, 3, null]);
        assert.deepEqual(parsed("2 % Skonto, 30 Tage netto"), [30, 2, null]);
    });
    it("finds nothing where no Skonto is agreed", () => {
        assert.equal(parseSkonto("5 Std. Beratung, 19 % MwSt., zahlbar in 14 Tagen"), null);
        assert.deepEqual(parsed("5 Std. Beratung, zahlbar in 14 Tagen"), [14, null, null]);
    });
});

describe("stored invoices", () => {
    it("reads the fields and treats a schema without them as no Skonto", () => {
        assert.deepEqual(skontoFromDoc({ skontoPercent: 2, skontoDays: 10, skontoTaken: 23.8, status: "paid" }), { skonto_percent: 2, skonto_days: 10, skonto_taken: 23.8 });
        assert.deepEqual(skontoFromDoc({ skontoPercent: 2, skontoDays: 10, skontoTaken: 23.8, status: "sent" }), { skonto_percent: 2, skonto_days: 10 });
        assert.deepEqual(skontoFromDoc({ status: "paid" }), {});
        assert.deepEqual(skontoFromDoc({ skontoPercent: null, skontoDays: null, skontoTaken: null, status: "paid" }), {});
    });

    it("the form sends both fields, or null to remove them", () => {
        const base = { clientId: "c", eInvoice: undefined, invoiceNumber: "", issueDate: "2026-12-22", dueDate: "2027-01-05", lineItems: [] };
        const filled = buildInvoiceFormData({ ...base, skontoPercent: 2, skontoDays: 10 });
        assert.deepEqual([filled.skonto_percent, filled.skonto_days], [2, 10]);
        const empty = buildInvoiceFormData(base);
        assert.deepEqual([empty.skonto_percent, empty.skonto_days], [null, null]);
    });

    it("saving keeps, sets, removes and checks the Skonto", async () => {
        const { buildSkontoFields, InvoiceWriteError } = await import("../src/lib/server/invoiceWrite");
        const stored = { skontoPercent: 2, skontoDays: 10 };
        const body = (extra: object) => ({ client_id: "c", due_date: "2027-01-21", ...extra });
        assert.deepEqual(buildSkontoFields(body({ skonto_percent: 3, skonto_days: 8 }), null, "2026-12-22"), { skontoPercent: 3, skontoDays: 8 });
        // no Skonto: nothing is written, so an installation without the attributes keeps working
        assert.deepEqual(buildSkontoFields(body({ skonto_percent: null, skonto_days: null }), null, "2026-12-22"), {});
        // an app that does not know the fields yet does not remove them
        assert.deepEqual(buildSkontoFields(body({}), stored, "2026-12-22"), {});
        assert.deepEqual(buildSkontoFields(body({ skonto_percent: null, skonto_days: null }), stored, "2026-12-22"), { skontoPercent: null, skontoDays: null });
        assert.throws(() => buildSkontoFields(body({ skonto_percent: 3 }), null, "2026-12-22"), InvoiceWriteError);
        assert.throws(() => buildSkontoFields(body({ skonto_percent: 3, skonto_days: 60 }), null, "2026-12-22"), /Fälligkeitsdatum/);
    });

    it("a schema without the attributes refuses the invoice with a clear message instead of dropping the Skonto", async () => {
        const { createInvoiceRecord, SKONTO_SCHEMA_MESSAGE } = await import("../src/lib/server/invoiceWrite");
        const created: Array<Record<string, unknown>> = [];
        const db = {
            listDocuments: async () => ({ documents: [], total: 0 }),
            getDocument: async () => ({ $id: "c", userId: "u", name: "Kunde" }),
            createDocument: async (_d: string, collection: string, id: string, fields: Record<string, unknown>) => {
                if ("skontoPercent" in fields) throw Object.assign(new Error('Invalid document structure: Unknown attribute: "skontoPercent"'), { code: 400 });
                created.push({ collection, ...fields });
                return { $id: id, ...fields };
            },
            updateDocument: async () => ({}),
            deleteDocument: async () => ({}),
        } as unknown as Databases;
        const body = {
            client_id: "c", invoice_number: "RE-1", issue_date: "2026-12-22", due_date: "2027-01-21",
            items: [{ description: "A", quantity: 1, price: 100, tax_rate_percent: 19 }],
        };
        await assert.rejects(createInvoiceRecord(db, "u", { ...body, skonto_percent: 2, skonto_days: 10 }), (error: Error & { status?: number }) => {
            assert.equal(error.message, SKONTO_SCHEMA_MESSAGE);
            assert.equal(error.status, 422);
            return true;
        });
        assert.equal(created.length, 0);
        await createInvoiceRecord(db, "u", body);
        assert.ok(created.some((row) => row.collection === "invoices"));
    });
});

describe("a payment with Skonto", () => {
    const doc = { $id: "i", status: "sent", issueDate: "2026-12-22", totalGross: 1190, skontoPercent: 2, skontoDays: 10 };
    const save = async (from: Record<string, unknown>, status: "paid" | "sent", withSkonto?: boolean) => {
        const { writeInvoiceStatus } = await import("../src/lib/server/invoiceStatusWrite");
        let written: Record<string, unknown> = {};
        const db = { updateDocument: async (_d: string, _c: string, _i: string, fields: Record<string, unknown>) => { written = fields; } };
        await writeInvoiceStatus(db as never, from as never, status, undefined, withSkonto);
        return written;
    };
    it("stores the amount the invoice grants, not one from the request", async () => {
        assert.equal((await save(doc, "paid", true)).skontoTaken, 23.8);
        assert.equal("skontoTaken" in (await save(doc, "paid", false)), false);
        assert.equal("skontoTaken" in (await save(doc, "paid")), false);
    });
    it("goes away with the payment and can be corrected", async () => {
        const paid = { ...doc, status: "paid", skontoTaken: 23.8 };
        assert.equal((await save(paid, "sent")).skontoTaken, null);
        assert.equal((await save(paid, "paid", false)).skontoTaken, null);
        assert.equal("skontoTaken" in (await save(paid, "paid")), false, "left as it is");
    });
    it("stores nothing when the invoice grants none", async () => {
        assert.equal("skontoTaken" in (await save({ ...doc, skontoPercent: null }, "paid", true)), false);
    });
    it("the page shows the same values without loading again", () => {
        assert.deepEqual(paymentFields(invoice, "paid", { paid_at: "2026-12-23", with_skonto: true }), { paid_at: "2026-12-23", skonto_taken: 23.8 });
        assert.deepEqual(paymentFields(invoice, "paid", { paid_at: "2026-12-23" }), { paid_at: "2026-12-23", skonto_taken: undefined });
        assert.deepEqual(paymentFields(invoice, "sent", {}), { paid_at: undefined, skonto_taken: undefined });
        assert.equal(receivedAmount({ total_gross: 1190, skonto_taken: 23.8 }), 1166.2);
        assert.equal(receivedAmount({ total_gross: 1190 }), 1190);
    });
});

describe("bank matching", () => {
    const open = { ...invoice, id: "i", status: "sent", invoice_number: "RE-2026-0007" };
    const tx = (amount: number, description = "") => ({ amount, currency: "EUR", description });
    it("matches the reduced amount only together with the invoice number", () => {
        assert.equal(findAutoMatchInvoice(tx(1166.2, "RE-2026-0007 abzgl. Skonto"), [open])?.id, "i");
        assert.equal(findAutoMatchInvoice(tx(1166.2), [open]), undefined);
        assert.equal(findAutoMatchInvoice(tx(1150, "RE-2026-0007"), [open]), undefined);
    });
    it("tells a payment with Skonto from a full one", () => {
        assert.equal(paysWithSkonto(tx(1166.2), open), true);
        assert.equal(paysWithSkonto(tx(1190), open), false);
        assert.equal(paysWithSkonto(tx(1166.2), { ...open, skonto_percent: undefined }), false);
        // A cent-sized Skonto never turns a full payment into a reduced one.
        assert.equal(paysWithSkonto(tx(0.5), { ...open, total_gross: 0.5 }), false);
    });
});

describe("reports", () => {
    it("splits the Skonto over the VAT rates to the cent", () => {
        const parts = splitSkonto([{ tax_rate_percent: 19, net: 1000, tax: 190 }], 23.8);
        assert.deepEqual(parts, [{ tax_rate_percent: 19, net: 20, tax: 3.8 }]);
        const mixed = splitSkonto([
            { tax_rate_percent: 19, net: 100, tax: 19 }, { tax_rate_percent: 7, net: 33.33, tax: 2.33 }, { tax_rate_percent: 0, net: 10, tax: 0 },
        ], 4.94);
        assert.equal(mixed.length, 3);
        assert.equal(Math.round(mixed.reduce((sum, p) => sum + p.net + p.tax, 0) * 100), 494);
        assert.equal(mixed.find((p) => p.tax_rate_percent === 0)?.tax, 0);
        assert.deepEqual(splitSkonto([], 5), []);
    });

    it("lowers the VAT in the period of the payment, the income with its invoice", async () => {
        const { loadTaxReport } = await import("../src/lib/server/taxReportData");
        const rows: Record<string, unknown[]> = {
            invoices: [{ $id: "i", issueDate: "2026-11-20", status: "paid", paidAt: "2026-12-01", totalGross: 1190, skontoPercent: 2, skontoDays: 14, skontoTaken: 23.8 }],
            invoice_items: [{ $id: "l", invoiceId: "i", taxRatePercent: 19, subtotal: 1000, taxAmount: 190 }],
        };
        const db = { listDocuments: async (_d: string, c: string) => ({ documents: rows[c] ?? [], total: 0 }) } as never;
        const november = await loadTaxReport(db, "u", 2026, 11);
        const december = await loadTaxReport(db, "u", 2026, 12);
        assert.equal(november.ustva.kz81Tax, 190);
        assert.equal(december.ustva.kz81Tax, -3.8);
        assert.equal(november.euer.incomeByRate[0].net, 980);
    });

    it("counts only the money that arrived", () => {
        const flow = monthlyCashflow([{ status: "paid", issue_date: "2026-12-01", paid_at: "2026-12-05", total_gross: 1190, skonto_taken: 23.8 }], [], "2026-12-22");
        assert.equal(flow.income, 1166.2);
    });
});

describe("schema", () => {
    it("declares the attributes as optional and creates them in the migration", () => {
        const config = JSON.parse(readFileSync("appwrite.config.json", "utf8")) as { tables: Array<{ $id: string; columns: Array<{ key: string; type: string; required: boolean }> }> };
        const columns = config.tables.find((table) => table.$id === "invoices")!.columns;
        const script = readFileSync("scripts/migrate-skonto.mjs", "utf8");
        for (const [key, type] of [["skontoPercent", "double"], ["skontoDays", "integer"], ["skontoTaken", "double"]]) {
            const column = columns.find((c) => c.key === key);
            assert.equal(column?.type, type, key);
            assert.equal(column?.required, false, key);
            assert.match(script, new RegExp(`"${key}", "${type}"`));
        }
        // The others must exist before skontoPercent does.
        assert.ok(script.lastIndexOf('["skontoPercent"') > script.lastIndexOf('["skontoTaken"'));
    });
});
