import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import type { Databases } from "node-appwrite";
import {
    calculateInvoiceTotals,
    calculateLineItemTotals,
    documentRounding,
    roundCurrency,
    type PriceMode,
} from "../src/lib/currencyUtils";
import { formatInvoiceNumber } from "../src/lib/invoiceNumbering";
import { generateXRechnungXML, validateXRechnung } from "../src/lib/eRechnung/xrechnung";
import { buildVatSummaryRows } from "../src/lib/eRechnung/zugferdLayout";
import type { InvoiceWithDetails } from "../src/types";
import { invoice as baseInvoice, company } from "./fixtures/identifier-invoice";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.RECHLY_DATA_DIR ??= mkdtempSync(join(tmpdir(), "rechly-rounding-"));

const DB = "rechly-db";

afterEach(() => mock.timers.reset());

describe("roundCurrency (kaufmännisch: half a cent rounds away from zero)", () => {
    it("rounds half cents up for positive amounts, also where binary floats land just below", () => {
        // 1.50 € net at 19 % is 0.285 € VAT; 42.50 € is 8.075 €. Both are stored a hair below .5 cent.
        assert.equal(roundCurrency((1.5 * 19) / 100), 0.29);
        assert.equal(roundCurrency((42.5 * 19) / 100), 8.08);
        assert.equal(roundCurrency(1.005), 1.01);
        assert.equal(roundCurrency(2.675), 2.68);
        assert.equal(roundCurrency(0.125), 0.13);
    });

    it("mirrors positive amounts exactly for negative ones", () => {
        assert.equal(roundCurrency(-1.995), -2);
        assert.equal(roundCurrency(-0.285), -0.29);
        assert.equal(roundCurrency(-1.005), -1.01);
        assert.equal(roundCurrency(-0.004), -0);
        assert.equal(roundCurrency(-0.006), -0.01);
    });

    it("leaves amounts that are not on a half cent alone", () => {
        assert.equal(roundCurrency(1.994), 1.99);
        assert.equal(roundCurrency(1.9951), 2);
        assert.equal(roundCurrency(1234567.891), 1234567.89);
        assert.equal(roundCurrency(0), 0);
    });
});

describe("line VAT (D1: credit note one cent off)", () => {
    it("computes 8.08 € VAT on 42.50 € net, not 8.07 €", () => {
        const line = calculateLineItemTotals(1, 42.5, 19);
        assert.equal(line.taxAmount, 8.08);
        assert.equal(line.total, 50.58);
    });

    it("a negated line is the exact mirror of the line, in both price modes", () => {
        const modes: PriceMode[] = ["net", "gross"];
        for (const mode of modes) {
            for (let cents = 1; cents <= 20000; cents += 7) {
                for (const [quantity, rate, discount] of [[1, 19, 0], [3, 7, 0], [1.5, 19, 10], [2, 19, 2.5]] as const) {
                    const price = cents / 100;
                    const plus = calculateLineItemTotals(quantity, price, rate, discount, mode);
                    const minus = calculateLineItemTotals(-quantity, price, rate, discount, mode);
                    for (const key of ["subtotal", "discountAmount", "netAfterDiscount", "taxAmount", "total"] as const) {
                        assert.equal(minus[key] + plus[key], 0, `${mode} ${quantity} × ${price} @ ${rate} %: ${key} ${plus[key]} / ${minus[key]}`);
                    }
                }
            }
        }
    });

    it("a full credit note of 10.50 € net @ 19 % totals -12.50 €, like the invoice", () => {
        const invoice = calculateInvoiceTotals([{ quantity: 1, price: 10.5, tax_rate_percent: 19, discount_percent: 0 }]);
        const credit = calculateInvoiceTotals([{ quantity: -1, price: 10.5, tax_rate_percent: 19, discount_percent: 0 }]);
        assert.equal(invoice.totalGross, 12.5);
        assert.equal(credit.totalGross, -12.5);
        assert.equal(credit.totalVAT, -2);
    });
});

/** An invoice saved before the rounding fix: totals as the old rule stored them. */
function oldInvoice(): InvoiceWithDetails {
    return {
        ...baseInvoice,
        status: "sent",
        subtotal: 42.5,
        total_vat: 8.07,
        total_gross: 50.57,
        items: [{ ...baseInvoice.items[0], quantity: 1, price: 42.5, subtotal: 42.5, tax_amount: 8.07, total: 50.57 }],
    };
}

const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true });
const taxOf = (xml: string) => {
    const settlement = parser.parse(xml).CrossIndustryInvoice.SupplyChainTradeTransaction.ApplicableHeaderTradeSettlement;
    const taxes = [settlement.ApplicableTradeTax].flat();
    const total = settlement.SpecifiedTradeSettlementHeaderMonetarySummation.TaxTotalAmount;
    return {
        breakdown: taxes.map((t: { CalculatedAmount: number }) => Number(t.CalculatedAmount)),
        total: Number(typeof total === "object" ? total["#text"] : total),
    };
};

describe("documents saved before the fix keep their amounts", () => {
    it("recognises the old rounding from the stored totals", () => {
        const old = oldInvoice();
        assert.equal(documentRounding(old.items, old, "net"), "legacy");
        const fresh = { ...old, total_vat: 8.08, total_gross: 50.58 };
        assert.equal(documentRounding(fresh.items, fresh, "net"), "commercial");
        // Most documents never hit a half cent: both rules agree, the new one is used.
        assert.equal(documentRounding(baseInvoice.items, baseInvoice, "net"), "commercial");
    });

    it("XRechnung of an old invoice still adds up to its stored VAT (BR-CO-14)", () => {
        const xml = generateXRechnungXML(oldInvoice(), company, "xrechnung");
        const tax = taxOf(xml);
        assert.deepEqual(tax.breakdown, [8.07]);
        assert.equal(tax.total, 8.07);
        assert.deepEqual(validateXRechnung(oldInvoice(), company), []);
    });

    it("XRechnung of a new invoice uses the corrected VAT", () => {
        const fresh = { ...oldInvoice(), total_vat: 8.08, total_gross: 50.58 };
        const tax = taxOf(generateXRechnungXML(fresh, company, "xrechnung"));
        assert.deepEqual(tax.breakdown, [8.08]);
        assert.equal(tax.total, 8.08);
    });
});

describe("VAT per rate on the PDF (D15)", () => {
    // Three lines of 10.02 € @ 19 % and one of 10.00 € @ 7 %: VAT per line is 1.90 € each.
    const items = [
        ...Array.from({ length: 3 }, () => ({ quantity: 1, price: 10.02, tax_rate_percent: 19, discount_percent: 0 })),
        { quantity: 1, price: 10, tax_rate_percent: 7, discount_percent: 0 },
    ];

    it("rows add up to the stored VAT total, like the XML breakdown", () => {
        const totals = calculateInvoiceTotals(items);
        assert.equal(totals.totalVAT, 6.4);
        const rows = buildVatSummaryRows(items, totals.totalVAT, false, "net");
        assert.deepEqual(rows.map((row) => row.amount), [5.7, 0.7]);
        assert.equal(roundCurrency(rows.reduce((sum, row) => sum + row.amount, 0)), totals.totalVAT);
    });
});

describe("invoice numbers use the German date (D18)", () => {
    it("formatInvoiceNumber without a date takes today in Berlin, not in UTC", () => {
        // 00:30 on 1 January 2027 in Berlin is still 31 December 2026 in UTC.
        mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-31T23:30:00Z") });
        assert.equal(formatInvoiceNumber({ pattern: "RE-{YYYY}-{MM}-{NUM:3}", prefix: "", seq: 1 }), "RE-2027-01-001");
    });
});

describe("credit notes in the database", () => {
    let owners = 0;
    async function owner() {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        const db = getDesktopClients().databases as unknown as Databases;
        const userId = `rounding-owner-${++owners}`;
        await db.createDocument(DB, "user_company", `${userId}-company`, {
            userId, name: "Musterfirma GmbH", addressLine1: "Musterstraße 1", postalCode: "12345", city: "Musterstadt",
            country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000",
        });
        await db.createDocument(DB, "clients", `${userId}-client`, {
            userId, name: "Kunde AG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
        });
        return { db, userId };
    }
    async function sentInvoice(o: Awaited<ReturnType<typeof owner>>, price: number) {
        const { createInvoiceRecord } = await import("../src/lib/server/invoiceWrite");
        const created = await createInvoiceRecord(o.db, o.userId, {
            client_id: `${o.userId}-client`,
            items: [{ description: "Beratung", quantity: 1, price, tax_rate_percent: 19 }],
        });
        await o.db.updateDocument(DB, "invoices", created.id, { status: "sent" });
        return created.id;
    }

    it("a full credit note of 10.50 € net is -12.50 €, the invoice total", async () => {
        const { createCorrectionRecord } = await import("../src/lib/server/invoiceCorrection");
        const o = await owner();
        const id = await sentInvoice(o, 10.5);
        const invoice = await o.db.getDocument(DB, "invoices", id);
        assert.equal(invoice.totalGross, 12.5);
        const note = await createCorrectionRecord(o.db, o.userId, id, "credit_note");
        assert.equal(note.totalVat, -2);
        assert.equal(note.totalGross, -12.5);
    });

    it("a credit note of an invoice saved before the fix mirrors its stored amounts", async () => {
        const { createCorrectionRecord } = await import("../src/lib/server/invoiceCorrection");
        const o = await owner();
        const id = await sentInvoice(o, 42.5);
        // As stored by the old rule.
        await o.db.updateDocument(DB, "invoices", id, { subtotal: 42.5, totalVat: 8.07, totalGross: 50.57 });
        const note = await createCorrectionRecord(o.db, o.userId, id, "credit_note");
        assert.equal(note.totalVat, -8.07);
        assert.equal(note.totalGross, -50.57);
    });
});
