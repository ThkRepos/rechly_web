import test from "node:test";
import assert from "node:assert/strict";
import { computeAnalytics, type InvoiceDoc } from "../src/lib/analytics/insights";

const clients = [{ $id: "c1", name: "Musterkunde GmbH" }];
const paid = (over: Partial<InvoiceDoc>): InvoiceDoc => ({
    $id: Math.random().toString(36).slice(2),
    clientId: "c1",
    invoiceNumber: "RE-1",
    issueDate: "2026-06-01",
    dueDate: "2026-06-15",
    totalGross: 1000,
    status: "paid",
    $createdAt: "2026-06-01T08:00:00.000Z",
    $updatedAt: "2026-12-20T08:00:00.000Z",
    ...over,
});

test("a payment recorded before the due date is on time, however late the record was last edited", () => {
    const analytics = computeAnalytics(
        [1, 2, 3].map((n) => paid({ $id: `i${n}`, paidAt: "2026-06-10" })),
        clients,
    );
    const risk = analytics.latePaymentRisk.find((entry) => entry.clientId === "c1");
    assert.ok(risk, "client is rated");
    assert.equal(risk.lateRate, 0);
    assert.equal(risk.averageDaysLate, 0);
});

test("without a recorded payment day the last change of the record still stands in", () => {
    const analytics = computeAnalytics([1, 2, 3].map((n) => paid({ $id: `i${n}` })), clients);
    const risk = analytics.latePaymentRisk.find((entry) => entry.clientId === "c1");
    assert.ok(risk, "client is rated");
    assert.equal(risk.lateRate, 100);
});

test("a payment recorded after the due date counts as late by the recorded days", () => {
    const analytics = computeAnalytics([1, 2, 3].map((n) => paid({ $id: `i${n}`, paidAt: "2026-06-25" })), clients);
    const risk = analytics.latePaymentRisk.find((entry) => entry.clientId === "c1");
    assert.ok(risk, "client is rated");
    assert.equal(risk.lateRate, 100);
    assert.equal(risk.averageDaysLate, 10);
});

test("the average payment time counts from the invoice date to the recorded payment day", () => {
    const analytics = computeAnalytics([1, 2, 3].map((n) => paid({ $id: `i${n}`, paidAt: "2026-06-10" })), clients);
    const cycle = analytics.kpiInsights.map((insight) => insight.params?.days).find((days) => typeof days === "number");
    assert.equal(cycle, 9);
});
