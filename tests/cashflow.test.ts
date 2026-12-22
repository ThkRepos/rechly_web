import test from "node:test";
import assert from "node:assert/strict";
import { lastMonths, monthlyCashflow, niceScale } from "../src/lib/cashflow";

const today = "2026-12-22";

test("the last twelve months end with the current month and cross the year", () => {
    const months = lastMonths("2026-02-10", 12);
    assert.equal(months.length, 12);
    assert.equal(months[0], "2025-03");
    assert.equal(months[11], "2026-02");
    assert.deepEqual(lastMonths("2026-01-31", 3), ["2025-11", "2025-12", "2026-01"]);
});

test("a paid invoice counts in the month the money arrived", () => {
    const flow = monthlyCashflow(
        [{ status: "paid", issue_date: "2026-10-28", paid_at: "2026-11-05", total_gross: 1190 }],
        [],
        today,
    );
    assert.equal(flow.months.find((m) => m.month === "2026-10")?.income, 0);
    assert.equal(flow.months.find((m) => m.month === "2026-11")?.income, 1190);
    assert.equal(flow.income, 1190);
});

test("without a recorded payment day the invoice date stands in", () => {
    const flow = monthlyCashflow([{ status: "paid", issue_date: "2026-09-14", total_gross: 500 }], [], today);
    assert.equal(flow.months.find((m) => m.month === "2026-09")?.income, 500);
});

test("open, draft and cancelled invoices are not income", () => {
    const flow = monthlyCashflow(
        [
            { status: "sent", issue_date: "2026-12-01", total_gross: 100 },
            { status: "draft", issue_date: "2026-12-01", total_gross: 200 },
            { status: "cancelled", issue_date: "2026-12-01", total_gross: 300 },
        ],
        [],
        today,
    );
    assert.equal(flow.income, 0);
});

test("a paid credit note lowers its month", () => {
    const flow = monthlyCashflow(
        [
            { status: "paid", issue_date: "2026-12-02", paid_at: "2026-12-10", total_gross: 1000 },
            { status: "paid", issue_date: "2026-12-12", paid_at: "2026-12-12", total_gross: -250 },
        ],
        [],
        today,
    );
    assert.equal(flow.months.at(-1)?.income, 750);
});

test("expenses count by their date, gross, and the balance is income minus expenses", () => {
    const flow = monthlyCashflow(
        [{ status: "paid", issue_date: "2026-12-02", paid_at: "2026-12-10", total_gross: 1000 }],
        [
            { date: "2026-12-01", amount_gross: 952 },
            { date: "2026-11-17", amount_gross: 297.5 },
        ],
        today,
    );
    assert.equal(flow.months.at(-1)?.expenses, 952);
    assert.equal(flow.months.at(-2)?.expenses, 297.5);
    assert.equal(flow.expenses, 1249.5);
    assert.equal(flow.balance, -249.5);
});

test("money outside the window is left out", () => {
    const flow = monthlyCashflow(
        [{ status: "paid", issue_date: "2025-11-30", paid_at: "2025-12-31", total_gross: 99 }],
        [{ date: "2027-01-01", amount_gross: 10 }],
        today,
    );
    assert.equal(flow.income, 0);
    assert.equal(flow.expenses, 0);
});

test("cent sums do not drift", () => {
    const flow = monthlyCashflow(
        [0.1, 0.2, 0.3].map((total_gross) => ({ status: "paid" as const, issue_date: "2026-12-01", total_gross })),
        [],
        today,
    );
    assert.equal(flow.months.at(-1)?.income, 0.6);
});

test("the value axis ends on a round number", () => {
    assert.deepEqual(niceScale(7013.86), { max: 8000, step: 2000 });
    assert.deepEqual(niceScale(952), { max: 1000, step: 250 });
    assert.deepEqual(niceScale(0), { max: 400, step: 100 });
    assert.ok(niceScale(18977.7).max >= 18977.7);
});
