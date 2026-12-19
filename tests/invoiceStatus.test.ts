import test from "node:test";
import assert from "node:assert/strict";
import {
    daysOverdue,
    invoiceDisplayStatus,
    isInvoiceOverdue,
    isoDayOrNull,
    localDateISO,
    resolvePaidDate,
    summarizeInvoices,
} from "../src/lib/invoiceStatus";

const today = "2026-03-15";

test("a sent invoice becomes overdue the day after its due date", () => {
    assert.equal(isInvoiceOverdue({ status: "sent", due_date: "2026-03-14" }, today), true);
    assert.equal(isInvoiceOverdue({ status: "sent", due_date: "2026-03-15" }, today), false);
    assert.equal(isInvoiceOverdue({ status: "sent", due_date: "2026-03-16" }, today), false);
});

test("drafts, paid and cancelled invoices are never overdue", () => {
    for (const status of ["draft", "paid", "cancelled"] as const) {
        assert.equal(isInvoiceOverdue({ status, due_date: "2026-01-01" }, today), false);
    }
});

test("invoices without a due date and credit notes are never overdue", () => {
    assert.equal(isInvoiceOverdue({ status: "sent" }, today), false);
    assert.equal(isInvoiceOverdue({ status: "sent", due_date: "" }, today), false);
    assert.equal(
        isInvoiceOverdue({ status: "sent", due_date: "2026-01-01", correction_type: "credit_note" }, today),
        false,
    );
});

test("due dates stored with a time part compare by calendar day", () => {
    assert.equal(isInvoiceOverdue({ status: "sent", due_date: "2026-03-15T00:00:00.000Z" }, today), false);
    assert.equal(isInvoiceOverdue({ status: "sent", due_date: "2026-03-14T23:59:59.000Z" }, today), true);
});

test("daysOverdue counts whole days across month and DST boundaries", () => {
    assert.equal(daysOverdue({ status: "sent", due_date: "2026-03-14" }, today), 1);
    assert.equal(daysOverdue({ status: "sent", due_date: "2026-02-13" }, today), 30);
    assert.equal(daysOverdue({ status: "sent", due_date: "2026-03-28" }, "2026-03-30"), 2);
    assert.equal(daysOverdue({ status: "sent", due_date: "2026-03-15" }, today), 0);
    assert.equal(daysOverdue({ status: "paid", due_date: "2026-01-01" }, today), 0);
});

test("invoiceDisplayStatus only replaces the status of overdue invoices", () => {
    assert.equal(invoiceDisplayStatus({ status: "sent", due_date: "2026-03-01" }, today), "overdue");
    assert.equal(invoiceDisplayStatus({ status: "sent", due_date: "2026-04-01" }, today), "sent");
    assert.equal(invoiceDisplayStatus({ status: "paid", due_date: "2026-03-01" }, today), "paid");
});

test("localDateISO uses the local calendar day", () => {
    assert.equal(localDateISO(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
    assert.equal(localDateISO(new Date(2026, 11, 31, 0, 1)), "2026-12-31");
});

test("summarizeInvoices counts sent invoices as open and leaves drafts out of the money totals", () => {
    const summary = summarizeInvoices(
        [
            { status: "draft", total_gross: 500, due_date: "2026-01-01" },
            { status: "sent", total_gross: 100.1, due_date: "2026-03-01" },
            { status: "sent", total_gross: 200.2, due_date: "2026-04-01" },
            { status: "paid", total_gross: 50, due_date: "2026-01-01" },
            { status: "cancelled", total_gross: 999, due_date: "2026-01-01" },
        ],
        today,
    );
    assert.deepEqual(summary, {
        openAmount: 300.3,
        openCount: 2,
        overdueAmount: 100.1,
        overdueCount: 1,
        paidAmount: 50,
        paidCount: 1,
        draftCount: 1,
    });
});

test("isoDayOrNull accepts calendar days, also with a time part, and nothing else", () => {
    assert.equal(isoDayOrNull("2026-12-14"), "2026-12-14");
    assert.equal(isoDayOrNull("2026-12-14T00:00:00.000Z"), "2026-12-14");
    for (const bad of ["2026-02-30", "2026-13-01", "14.12.2026", "2026-12-1", "2026-12-14 und mehr", "", null, undefined, 20261214]) {
        assert.equal(isoDayOrNull(bad), null, String(bad));
    }
});

test("the paid date: the day sent, otherwise the stored day of a paid invoice, otherwise today", () => {
    const base = { today: "2026-12-15", latest: "2026-12-16" };
    // marked as paid without a day: today
    assert.equal(resolvePaidDate({ ...base, status: "paid", current: { status: "sent" } }), "2026-12-15");
    // with the day the money arrived
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: "2026-12-10", current: { status: "sent" } }), "2026-12-10");
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: "2026-12-10T08:00:00.000Z" }), "2026-12-10");
    // already paid and no day sent: the stored day stays
    assert.equal(resolvePaidDate({ ...base, status: "paid", current: { status: "paid", paidAt: "2026-12-01" } }), "2026-12-01");
    // already paid, a new day corrects it
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: "2026-12-14", current: { status: "paid", paidAt: "2026-12-01" } }), "2026-12-14");
    // a stale day on an invoice that is not paid is not reused
    assert.equal(resolvePaidDate({ ...base, status: "paid", current: { status: "sent", paidAt: "2026-11-01" } }), "2026-12-15");
    // paid before the migration: no stored day, today
    assert.equal(resolvePaidDate({ ...base, status: "paid", current: { status: "paid" } }), "2026-12-15");
});

test("the paid date: tomorrow is the last day accepted, other states have none", () => {
    const base = { today: "2026-12-15", latest: "2026-12-16" };
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: "2026-12-16" }), "2026-12-16");
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: "2026-12-17" }), undefined);
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: "gestern" }), undefined);
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: 20261214 }), undefined);
    // empty means "not sent"
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: "" }), "2026-12-15");
    assert.equal(resolvePaidDate({ ...base, status: "paid", requested: null }), "2026-12-15");
    // taking "paid" back removes the day, whatever was sent
    for (const status of ["draft", "sent", "cancelled"] as const) {
        assert.equal(resolvePaidDate({ ...base, status, requested: "2026-12-10", current: { status: "paid", paidAt: "2026-12-01" } }), null);
    }
});
