import test from "node:test";
import assert from "node:assert/strict";
import { XMLParser } from "fast-xml-parser";
import {
    calculateInvoiceTotals,
    calculateLineItemTotals,
    displayUnitPrice,
    grossUnitPrice,
    normalizePriceMode,
    storedUnitPrice,
} from "../src/lib/currencyUtils";
import { buildInvoiceFormData, retaxLinePrice, type InvoiceLineItem } from "../src/lib/invoiceForm";
import { generateXRechnungXML, validateXRechnung } from "../src/lib/eRechnung/xrechnung";
import { buildVatSummaryRows } from "../src/lib/eRechnung/zugferdLayout";
import type { InvoiceItem, InvoiceWithDetails } from "../src/types";
import { invoice as baseInvoice, company } from "./fixtures/identifier-invoice";

// invoiceWrite imports the Appwrite server config, which validates these on load.
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://localhost/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";
const writeLib = import("../src/lib/server/invoiceWrite");

const cents = (n: number) => Math.round(n * 100);

/**
 * Gross line total in cents, rounded kaufmännisch in whole-cent integers
 * (2.5 × 33.33 € = 83.325 € -> 83.33 €; float math would give 83.32 €).
 */
const lineCents = (l: { quantity: number; gross: number }) => Math.round(l.quantity * Math.round(l.gross * 100));

/** Gross unit prices a user would type, with awkward VAT fractions. */
const grossLines = [
    { quantity: 3, gross: 10, rate: 19 },
    { quantity: 1, gross: 9.99, rate: 19 },
    { quantity: 7, gross: 2.49, rate: 7 },
    { quantity: 2.5, gross: 33.33, rate: 19 },
    { quantity: 1, gross: 50, rate: 0 },
];
const asItems = () =>
    grossLines.map((l) => ({
        quantity: l.quantity,
        price: storedUnitPrice(l.gross, l.rate, "gross"),
        tax_rate_percent: l.rate,
        discount_percent: 0,
    }));

test("normalizePriceMode defaults everything but 'gross' to net", () => {
    assert.equal(normalizePriceMode("gross"), "gross");
    for (const v of ["net", undefined, null, "", "GROSS", 1]) assert.equal(normalizePriceMode(v), "net");
});

test("entered gross prices survive the net storage round trip exactly", () => {
    for (const rate of [0, 7, 19]) {
        for (let c = 1; c <= 100_000; c += 37) {
            const gross = c / 100;
            const net = storedUnitPrice(gross, rate, "gross");
            assert.equal(grossUnitPrice(net, rate), gross, `${gross} @ ${rate}%`);
            assert.equal(displayUnitPrice(net, rate, "gross"), gross);
        }
    }
    assert.equal(displayUnitPrice(12.5, 19, "net"), 12.5);
    assert.equal(storedUnitPrice(12.5, 19, "net"), 12.5);
});

test("gross line: total is qty × gross price, net and VAT add up to it", () => {
    const line = calculateLineItemTotals(3, storedUnitPrice(10, 19, "gross"), 19, 0, "gross");
    assert.equal(line.total, 30);
    assert.equal(line.netAfterDiscount, 25.21);
    assert.equal(line.taxAmount, 4.79);
    assert.equal(line.displayUnitPrice, 10);
    assert.equal(line.displayTotal, 30);

    const discounted = calculateLineItemTotals(2, storedUnitPrice(59.5, 19, "gross"), 19, 10, "gross");
    assert.equal(discounted.total, 107.1); // 119 − 10 %
    assert.equal(cents(discounted.netAfterDiscount) + cents(discounted.taxAmount), cents(discounted.total));
    assert.equal(cents(discounted.subtotal) - cents(discounted.discountAmount), cents(discounted.netAfterDiscount));
});

test("net mode keeps the previous rounding", () => {
    const line = calculateLineItemTotals(3, 8.4, 19, 0);
    assert.deepEqual(
        { subtotal: line.subtotal, net: line.netAfterDiscount, tax: line.taxAmount, total: line.total },
        { subtotal: 25.2, net: 25.2, tax: 4.79, total: 29.99 },
    );
    assert.equal(line.displayTotal, 25.2);
});

test("gross document total equals the sum of entered gross line totals", () => {
    const totals = calculateInvoiceTotals(asItems(), "gross");
    const expected = grossLines.reduce((sum, l) => sum + lineCents(l), 0);
    assert.equal(cents(totals.totalGross), expected);
    assert.equal(cents(totals.netAfterDiscount) + cents(totals.totalVAT), cents(totals.totalGross));
    const breakdownVat = totals.vatBreakdown.reduce((s, b) => s + cents(b.amount), 0);
    assert.equal(breakdownVat, cents(totals.totalVAT));
    const breakdownNet = totals.vatBreakdown.reduce((s, b) => s + cents(b.net), 0);
    assert.equal(breakdownNet, cents(totals.netAfterDiscount));
});

test("changing the VAT rate keeps the gross price in gross mode", () => {
    const net = storedUnitPrice(11.9, 19, "gross");
    const retaxed = retaxLinePrice(net, 19, 7, "gross");
    assert.equal(grossUnitPrice(retaxed, 7), 11.9);
    assert.equal(retaxLinePrice(10, 19, 7, "net"), 10);
});

test("form payload carries the price mode; prices stay net", () => {
    const lineItems: InvoiceLineItem[] = [{
        key: "a", description: "Beratung", quantity: 1, unit_of_measure: "Stück",
        price: storedUnitPrice(119, 19, "gross"), tax_rate_percent: 19, discount_percent: 0,
    }];
    const args = { clientId: "c", eInvoice: undefined, invoiceNumber: "", issueDate: "2026-12-10", dueDate: "2026-12-24", lineItems };
    assert.equal(buildInvoiceFormData(args).price_mode, "net");
    const data = buildInvoiceFormData({ ...args, priceMode: "gross" });
    assert.equal(data.price_mode, "gross");
    assert.ok(Math.abs(data.items[0].price - 100) < 1e-9);
});

test("server write stores gross totals and priceMode only for gross", async () => {
    const { buildInvoiceContent, buildItemDocuments } = await writeLib;
    const items = asItems().map((i) => ({ ...i, description: "x" }));
    const gross = buildInvoiceContent({ client_id: "c", price_mode: "gross", items }, items, {});
    assert.equal(gross.priceMode, "gross");
    assert.equal(gross.fields.priceMode, "gross");
    assert.equal(gross.fields.totalGross, calculateInvoiceTotals(asItems(), "gross").totalGross);

    const net = buildInvoiceContent({ client_id: "c", items }, items, {});
    assert.equal(net.priceMode, "net");
    assert.equal("priceMode" in net.fields, false, "net never writes priceMode (older schemas)");

    const docs = buildItemDocuments("inv", items, "gross");
    assert.equal(docs[0].total, 30);
    assert.ok(Math.abs((docs[0].price as number) - 10 / 1.19) < 1e-12, "stored price is net");
});

function grossInvoice(): InvoiceWithDetails {
    const totals = calculateInvoiceTotals(asItems(), "gross");
    const items: InvoiceItem[] = asItems().map((i, idx) => {
        const calc = calculateLineItemTotals(i.quantity, i.price, i.tax_rate_percent, 0, "gross");
        return {
            invoice_id: "test", description: `Pos ${idx + 1}`, unit_of_measure: "Stück", ...i,
            subtotal: calc.subtotal, tax_amount: calc.taxAmount, total: calc.total,
        };
    });
    return {
        ...baseInvoice,
        price_mode: "gross",
        subtotal: totals.netAfterDiscount,
        total_vat: totals.totalVAT,
        total_gross: totals.totalGross,
        items,
    };
}

test("XRechnung for a gross invoice contains only net amounts that add up (BR-CO-10/14, BR-S-08)", () => {
    const invoice = grossInvoice();
    assert.deepEqual(validateXRechnung(invoice, { ...company }), []);
    const xml = generateXRechnungXML(invoice, company, "xrechnung");
    const doc = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true }).parse(xml);
    const tx = doc.CrossIndustryInvoice.SupplyChainTradeTransaction;
    const lines = [tx.IncludedSupplyChainTradeLineItem].flat();
    const settlement = tx.ApplicableHeaderTradeSettlement;
    const sum = settlement.SpecifiedTradeSettlementHeaderMonetarySummation;
    const taxes = [settlement.ApplicableTradeTax].flat();

    const lineNets = lines.map((l) => Number(l.SpecifiedLineTradeSettlement.SpecifiedTradeSettlementLineMonetarySummation.LineTotalAmount));
    // Line net amounts, not gross: 3 × 10,00 € brutto → 25,21 € netto.
    assert.equal(lineNets[0], 25.21);
    const chargeAmount = Number(lines[0].SpecifiedLineTradeAgreement.NetPriceProductTradePrice.ChargeAmount);
    assert.equal(chargeAmount, 8.4034);

    const total = (x: unknown) => cents(Number(typeof x === "object" && x !== null ? (x as { "#text": unknown })["#text"] : x));
    assert.equal(lineNets.reduce((s, n) => s + cents(n), 0), total(sum.LineTotalAmount), "BR-CO-10");
    assert.equal(taxes.reduce((s, t) => s + cents(Number(t.CalculatedAmount)), 0), total(sum.TaxTotalAmount), "BR-CO-14");
    assert.equal(total(sum.GrandTotalAmount), cents(invoice.total_gross));
    assert.equal(total(sum.GrandTotalAmount), grossLines.reduce((s, l) => s + lineCents(l), 0));
    for (const t of taxes) {
        const rate = Number(t.RateApplicablePercent);
        const lineSum = lines
            .filter((l) => Number(l.SpecifiedLineTradeSettlement.ApplicableTradeTax.RateApplicablePercent) === rate)
            .reduce((s, l) => s + cents(Number(l.SpecifiedLineTradeSettlement.SpecifiedTradeSettlementLineMonetarySummation.LineTotalAmount)), 0);
        assert.equal(cents(Number(t.BasisAmount)), lineSum, `BR-S-08 @ ${rate}%`);
        // BR-CO-17 tolerance: VAT stays within one currency unit of basis × rate.
        assert.ok(Math.abs(Number(t.CalculatedAmount) - Number(t.BasisAmount) * rate / 100) < 1, `BR-CO-17 @ ${rate}%`);
    }
});

test("PDF VAT rows for a gross invoice use the stored per-rate VAT", () => {
    const invoice = grossInvoice();
    const rows = buildVatSummaryRows(invoice.items, invoice.total_vat, false, "gross");
    const sum = rows.reduce((s, r) => s + cents(r.amount), 0);
    assert.equal(sum, cents(invoice.total_vat));
});
