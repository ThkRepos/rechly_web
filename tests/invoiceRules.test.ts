import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canChangeInvoiceStatus, canDeleteInvoice } from "../src/lib/invoiceStatus";
import { calculateLineItemTotals, documentLineTotal } from "../src/lib/currencyUtils";
import { hasItemServicePeriod } from "../src/lib/invoiceForm";
import { addIsoDays, DEFAULT_PAYMENT_DAYS } from "../src/lib/localDate";

describe("issued invoices are locked", () => {
    it("only drafts can be deleted", () => {
        assert.equal(canDeleteInvoice("draft"), true);
        assert.equal(canDeleteInvoice(undefined), true);
        assert.equal(canDeleteInvoice("sent"), false);
        assert.equal(canDeleteInvoice("paid"), false);
        assert.equal(canDeleteInvoice("cancelled"), false);
    });

    it("a sent or paid invoice never goes back to draft", () => {
        assert.equal(canChangeInvoiceStatus("sent", "draft"), false);
        assert.equal(canChangeInvoiceStatus("paid", "draft"), false);
        assert.equal(canChangeInvoiceStatus("cancelled", "draft"), false);
    });

    it("allows the normal forward steps and undoing a wrong payment mark", () => {
        assert.equal(canChangeInvoiceStatus("draft", "sent"), true);
        assert.equal(canChangeInvoiceStatus("draft", "paid"), true);
        assert.equal(canChangeInvoiceStatus("sent", "paid"), true);
        assert.equal(canChangeInvoiceStatus("sent", "cancelled"), true);
        assert.equal(canChangeInvoiceStatus("paid", "sent"), true);
        assert.equal(canChangeInvoiceStatus("cancelled", "paid"), false);
        assert.equal(canChangeInvoiceStatus("paid", "paid"), true);
    });
});

describe("line totals on documents", () => {
    const item = { quantity: 3, price: 100, tax_rate_percent: 19, discount_percent: 0 };

    it("is net when prices are net, so the lines add up to the net amount", () => {
        assert.equal(documentLineTotal(item, "net"), 300);
        assert.equal(documentLineTotal(item, undefined), 300);
        assert.equal(documentLineTotal({ ...item, discount_percent: 10 }, "net"), 270);
    });

    it("is gross when prices are gross", () => {
        assert.equal(documentLineTotal(item, "gross"), calculateLineItemTotals(3, 100, 19, 0, "gross").total);
        assert.equal(documentLineTotal(item, "gross"), 357);
    });
});

describe("service date", () => {
    it("detects item service dates", () => {
        assert.equal(hasItemServicePeriod([]), false);
        assert.equal(hasItemServicePeriod(undefined), false);
        assert.equal(hasItemServicePeriod([{ service_date_start: null, service_date_end: null }]), false);
        assert.equal(hasItemServicePeriod([{ service_date_start: "2026-12-01", service_date_end: "2026-12-05" }]), true);
    });
});

describe("due date for invoices made from offers", () => {
    it("adds the default payment days across month and year ends", () => {
        assert.equal(DEFAULT_PAYMENT_DAYS, 14);
        assert.equal(addIsoDays("2026-12-15", 14), "2026-12-29");
        assert.equal(addIsoDays("2026-12-25", 14), "2027-01-08");
        assert.equal(addIsoDays("2028-02-20", 14), "2028-03-05");
        assert.equal(addIsoDays("2026-03-25", 14), "2026-04-08");
    });
});

describe("payment days from payment terms", () => {
    it("reads the days from common German and English texts", async () => {
        const { paymentDaysFromTerms } = await import("../src/lib/localDate");
        assert.equal(paymentDaysFromTerms("Zahlbar innerhalb von 30 Tagen ohne Abzug."), 30);
        assert.equal(paymentDaysFromTerms("Payable within 7 days without deduction."), 7);
        assert.equal(paymentDaysFromTerms("14"), 14);
        assert.equal(paymentDaysFromTerms("Zahlbar innerhalb von 14 Tagen, 2 % Skonto bei Zahlung innerhalb von 7 Tagen."), 14);
        assert.equal(paymentDaysFromTerms("Sofort zahlbar."), 0);
        assert.equal(paymentDaysFromTerms("Bitte überweisen Sie den Betrag."), null);
        assert.equal(paymentDaysFromTerms(""), null);
        assert.equal(paymentDaysFromTerms(undefined), null);
    });
});
