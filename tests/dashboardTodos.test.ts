import test from "node:test";
import assert from "node:assert/strict";
import { dashboardTodos } from "../src/lib/dashboardTodos";

const today = "2026-12-22";
const invoice = (over: Record<string, unknown>) => ({
    id: "i1",
    status: "sent" as const,
    due_date: "2026-12-30",
    invoice_number: "RE-2026-0001",
    total_gross: 100,
    client: { name: "Musterkunde GmbH" },
    ...over,
});
const offer = (over: Record<string, unknown>) => ({
    id: "o1",
    status: "sent" as const,
    valid_until: "2027-02-01",
    offer_number: "AN-2026-0001",
    total_gross: 500,
    client: { name: "Musterkunde GmbH" },
    ...over,
});

test("nothing open means nothing to do", () => {
    assert.deepEqual(dashboardTodos({ invoices: [], today }), []);
    assert.deepEqual(
        dashboardTodos({ invoices: [invoice({ status: "paid", due_date: "2026-01-01" }), invoice({ status: "cancelled" })], today }),
        [],
    );
});

test("overdue invoices come first, the longest overdue on top", () => {
    const todos = dashboardTodos({
        invoices: [
            invoice({ id: "a", due_date: "2026-12-03", invoice_number: "RE-9" }),
            invoice({ id: "b", due_date: "2026-11-17", invoice_number: "RE-8" }),
            invoice({ id: "c", status: "draft" }),
        ],
        today,
    });
    assert.deepEqual(todos.map((todo) => todo.kind), ["overdue", "overdue", "drafts"]);
    assert.deepEqual(todos[0], { kind: "overdue", id: "b", number: "RE-8", client: "Musterkunde GmbH", amount: 100, days: 35 });
    assert.equal(todos[1].kind === "overdue" && todos[1].days, 19);
});

test("more than three overdue invoices are summed up in one line", () => {
    const invoices = [1, 2, 3, 4, 5].map((n) => invoice({ id: `i${n}`, due_date: `2026-12-0${n}`, total_gross: 10.1 }));
    const todos = dashboardTodos({ invoices, today });
    assert.equal(todos.filter((todo) => todo.kind === "overdue").length, 3);
    assert.deepEqual(todos.find((todo) => todo.kind === "moreOverdue"), { kind: "moreOverdue", count: 2, amount: 20.2 });
});

test("an invoice due today or within a week is listed, a later one is not", () => {
    const todos = dashboardTodos({
        invoices: [
            invoice({ id: "today", due_date: "2026-12-22" }),
            invoice({ id: "week", due_date: "2026-12-29" }),
            invoice({ id: "later", due_date: "2026-12-30" }),
        ],
        today,
    });
    assert.deepEqual(todos.map((todo) => (todo.kind === "dueSoon" ? [todo.id, todo.days] : todo.kind)), [["today", 0], ["week", 7]]);
});

test("credit notes are never overdue or due", () => {
    const todos = dashboardTodos({
        invoices: [invoice({ correction_type: "credit_note", due_date: "2026-12-01" }), invoice({ correction_type: "credit_note", due_date: "2026-12-23" })],
        today,
    });
    assert.deepEqual(todos, []);
});

test("quotes: the ones about to lapse are named, the rest is counted", () => {
    const todos = dashboardTodos({
        invoices: [],
        offers: [
            offer({ id: "soon", valid_until: "2026-12-24", total_gross: 300 }),
            offer({ id: "open", total_gross: 1130.5 }),
            offer({ id: "lapsed", valid_until: "2026-12-01", total_gross: 50 }),
            offer({ id: "won", status: "accepted" }),
            offer({ id: "draft", status: "draft" }),
        ],
        today,
    });
    assert.deepEqual(todos, [
        { kind: "offerExpiring", id: "soon", number: "AN-2026-0001", client: "Musterkunde GmbH", amount: 300, days: 2 },
        { kind: "offersWaiting", count: 2, amount: 1180.5 },
    ]);
});

test("booking requests and unbilled time close the list", () => {
    const todos = dashboardTodos({ invoices: [invoice({ status: "draft" })], pendingBookings: 2, unbilledTimeValue: 2517.5, today });
    assert.deepEqual(todos, [
        { kind: "drafts", count: 1 },
        { kind: "bookingRequests", count: 2 },
        { kind: "unbilledTime", amount: 2517.5 },
    ]);
});

test("a missing customer name stays empty instead of breaking the list", () => {
    const todos = dashboardTodos({ invoices: [invoice({ client: null, due_date: "2026-12-01" })], today });
    assert.equal(todos[0].kind === "overdue" && todos[0].client, "");
});
