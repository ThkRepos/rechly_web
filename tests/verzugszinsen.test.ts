import test from "node:test";
import assert from "node:assert/strict";
import { calculateVerzugszinsen, getBaseRateOn } from "../src/lib/tools/verzugszinsen";

test("the base rate shown is the one in force on that day", () => {
    assert.equal(getBaseRateOn("2026-12-31").rate, 1.52);
    assert.equal(getBaseRateOn("2027-01-01").rate, 2.02);
    // Until the next value is published, the newest one stays in use.
    assert.equal(getBaseRateOn("2027-07-01").rate, 2.02);
});

test("30 days in January 2027 use 2.02 % + 9 points for business customers", () => {
    const r = calculateVerzugszinsen(2000, "2026-12-31", "2027-01-30", true);
    assert.equal(r.totalDays, 30);
    assert.equal(r.interestAmount, 18.12);
    assert.equal(r.totalAmountDue, 2058.12);
});

test("interest across the turn of the year is split between both rates", () => {
    const r = calculateVerzugszinsen(2000, "2026-12-16", "2027-01-15", true);
    assert.deepEqual(r.periodBreakdown.map(p => [p.applicableRate, p.days]), [[11.02, 15], [10.52, 15]]);
    assert.equal(r.totalDays, 30);
});
