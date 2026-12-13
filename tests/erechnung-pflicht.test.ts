import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    E_INVOICE_ISSUE_FROM_ABOVE_LIMIT,
    E_INVOICE_ISSUE_FROM_ALL,
    E_INVOICE_RECEIVE_SINCE,
    E_INVOICE_TURNOVER_LIMIT_EUR,
    evaluateEInvoiceDuty,
} from "../src/lib/tools/eRechnungPflicht";
import {
    SMALL_BUSINESS_CURRENT_YEAR_LIMIT_EUR,
    SMALL_BUSINESS_PRIOR_YEAR_LIMIT_EUR,
    checkCrossing,
    evaluateSmallBusiness,
    limitStatus,
    turnoverByYear,
} from "../src/lib/kleinunternehmer";

describe("E-Rechnungspflicht check", () => {
    const duty = (turnover2026: number, isSmallBusiness = false, customers: "b2b" | "b2c" | "both" = "b2b") =>
        evaluateEInvoiceDuty({ turnover2026, isSmallBusiness, customers });

    it("uses the statutory constants", () => {
        assert.equal(E_INVOICE_TURNOVER_LIMIT_EUR, 800_000);
        assert.equal(E_INVOICE_RECEIVE_SINCE, "2025-01-01");
        assert.equal(E_INVOICE_ISSUE_FROM_ABOVE_LIMIT, "2027-01-01");
        assert.equal(E_INVOICE_ISSUE_FROM_ALL, "2028-01-01");
    });

    it("boundary at 800.000 €: only turnover above the limit starts in 2027", () => {
        assert.equal(duty(799_999.99).issueFrom, "2028-01-01");
        assert.equal(duty(800_000).issueFrom, "2028-01-01");
        assert.equal(duty(800_000).aboveTurnoverLimit, false);
        assert.equal(duty(800_000.01).issueFrom, "2027-01-01");
        assert.equal(duty(800_000.01).aboveTurnoverLimit, true);
        assert.equal(duty(0).issueFrom, "2028-01-01");
    });

    it("Kleinunternehmer never have to issue, whatever the turnover", () => {
        for (const turnover of [0, 25_000, 100_000, 900_000]) {
            const result = duty(turnover, true);
            assert.equal(result.issueDuty, "exempt_small_business");
            assert.equal(result.issueFrom, null);
            assert.equal(result.receiveSince, "2025-01-01");
        }
    });

    it("B2C-only businesses have no issuing duty; mixed customers do", () => {
        assert.equal(duty(900_000, false, "b2c").issueDuty, "not_applicable_b2c");
        assert.equal(duty(900_000, false, "b2c").issueFrom, null);
        assert.equal(duty(900_000, false, "both").issueFrom, "2027-01-01");
        assert.equal(duty(100_000, false, "both").issueFrom, "2028-01-01");
    });

    it("everyone must receive since 1 January 2025; bad input counts as 0", () => {
        assert.equal(duty(Number.NaN).issueFrom, "2028-01-01");
        assert.equal(duty(-5).aboveTurnoverLimit, false);
        assert.equal(duty(5, false, "b2c").receiveSince, "2025-01-01");
    });
});

describe("Kleinunternehmer monitor", () => {
    it("uses the statutory limits", () => {
        assert.equal(SMALL_BUSINESS_PRIOR_YEAR_LIMIT_EUR, 25_000);
        assert.equal(SMALL_BUSINESS_CURRENT_YEAR_LIMIT_EUR, 100_000);
    });

    it("boundary at 25.000 € (previous year)", () => {
        assert.equal(limitStatus(24_999.99, 25_000).level, "warn90");
        assert.equal(limitStatus(25_000, 25_000).level, "warn90");
        assert.equal(limitStatus(25_000.01, 25_000).level, "exceeded");
        assert.equal(evaluateSmallBusiness(25_000, 0, "2026-06-30").eligible, true);
        assert.equal(evaluateSmallBusiness(25_000.01, 0, "2026-06-30").eligible, false);
    });

    it("boundary at 100.000 € (current year) and warning levels at 80 % and 90 %", () => {
        const level = (amount: number) => limitStatus(amount, 100_000).level;
        assert.equal(level(79_999.99), "ok");
        assert.equal(level(80_000), "warn80");
        assert.equal(level(89_999.99), "warn80");
        assert.equal(level(90_000), "warn90");
        assert.equal(level(100_000), "warn90");
        assert.equal(level(100_000.01), "exceeded");
        assert.equal(limitStatus(100_000, 100_000).remaining, 0);
        assert.equal(limitStatus(60_000, 100_000).remaining, 40_000);
        assert.equal(evaluateSmallBusiness(0, 100_000, "2026-12-31").eligible, true);
        assert.equal(evaluateSmallBusiness(0, 100_000.01, "2026-12-31").eligible, false);
    });

    it("projects the year-end turnover linearly", () => {
        // 2026 has 365 days; 30 June is day 181.
        const half = evaluateSmallBusiness(10_000, 50_000, "2026-06-30");
        assert.equal(half.projection.yearEnd, Math.round((50_000 / 181) * 365 * 100) / 100);
        assert.equal(half.projection.exceeds, true);
        const end = evaluateSmallBusiness(0, 40_000, "2026-12-31");
        assert.equal(end.projection.yearEnd, 40_000);
        assert.equal(end.projection.exceeds, false);
        // Leap year: 2028 has 366 days.
        assert.equal(evaluateSmallBusiness(0, 366, "2028-01-01").projection.yearEnd, 366 * 366);
    });

    it("warns when an invoice would cross the 100.000 € cap", () => {
        assert.deepEqual(checkCrossing(99_000, 1_000), { after: 100_000, alreadyExceeded: false, crosses: false });
        assert.deepEqual(checkCrossing(99_000, 1_000.01), { after: 100_000.01, alreadyExceeded: false, crosses: true });
        assert.deepEqual(checkCrossing(100_500, 100), { after: 100_600, alreadyExceeded: true, crosses: false });
        assert.equal(checkCrossing(0, 100_000.01).crosses, true);
    });

    it("sums issued invoices per year and ignores drafts and cancelled ones", () => {
        const sums = turnoverByYear(
            [
                { status: "sent", issue_date: "2026-03-01", net: 1000 },
                { status: "paid", issue_date: "2026-12-31", net: 500.5 },
                { status: "paid", issue_date: "2026-05-05", net: -200 },
                { status: "draft", issue_date: "2026-04-01", net: 9999 },
                { status: "cancelled", issue_date: "2026-04-02", net: 9999 },
                { status: "paid", issue_date: "2025-01-01", net: 24_000 },
                { status: "paid", issue_date: "2024-12-31", net: 7777 },
            ],
            2026,
        );
        assert.deepEqual(sums, { prior: 24_000, current: 1300.5 });
    });
});
