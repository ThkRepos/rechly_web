import type { Expense, Invoice } from "@/types";
import { receivedAmount } from "@/lib/skonto";

/** One calendar month of money in and money out. */
export interface CashflowMonth {
    /** YYYY-MM */
    month: string;
    income: number;
    expenses: number;
}

export interface Cashflow {
    months: CashflowMonth[];
    income: number;
    expenses: number;
    /** income − expenses */
    balance: number;
}

type InvoiceInput = Pick<Invoice, "status" | "issue_date" | "paid_at" | "total_gross" | "skonto_taken">;
type ExpenseInput = Pick<Expense, "date" | "amount_gross">;

const round2 = (value: number): number => Math.round(value * 100) / 100;

const monthOf = (day: string | undefined | null): string | null =>
    typeof day === "string" && /^\d{4}-\d{2}/.test(day) ? day.slice(0, 7) : null;

/** The last `count` calendar months up to and including the month of `today` (YYYY-MM-DD), oldest first. */
export function lastMonths(today: string, count: number): string[] {
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    const months: string[] = [];
    for (let i = count - 1; i >= 0; i -= 1) {
        const index = year * 12 + (month - 1) - i;
        months.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`);
    }
    return months;
}

/**
 * Money received and money spent per month, gross.
 *
 * Income is what customers have paid: paid invoices count in the month the money
 * arrived (`paid_at`). Where that day was never recorded, the invoice date stands
 * in. A Skonto the customer deducted is not income. Open, draft and cancelled invoices are not income. A paid credit note has a
 * negative total and lowers the month it belongs to. Expenses count by their date.
 */
export function monthlyCashflow(
    invoices: ReadonlyArray<InvoiceInput>,
    expenses: ReadonlyArray<ExpenseInput>,
    today: string,
    count = 12,
): Cashflow {
    const months = lastMonths(today, count).map((month) => ({ month, income: 0, expenses: 0 }));
    const byMonth = new Map(months.map((entry) => [entry.month, entry]));

    for (const invoice of invoices) {
        if (invoice.status !== "paid") continue;
        const entry = byMonth.get(monthOf(invoice.paid_at) ?? monthOf(invoice.issue_date) ?? "");
        if (entry && Number.isFinite(invoice.total_gross)) entry.income += receivedAmount(invoice);
    }
    for (const expense of expenses) {
        const entry = byMonth.get(monthOf(expense.date) ?? "");
        if (entry && Number.isFinite(expense.amount_gross)) entry.expenses += expense.amount_gross;
    }

    let income = 0;
    let spent = 0;
    for (const entry of months) {
        entry.income = round2(entry.income);
        entry.expenses = round2(entry.expenses);
        income += entry.income;
        spent += entry.expenses;
    }
    return { months, income: round2(income), expenses: round2(spent), balance: round2(income - spent) };
}

/**
 * A round upper end for the value axis and its tick step, so the labels read
 * 0 / 2.000 / 4.000 instead of 0 / 1.837 / 3.674.
 */
export function niceScale(maxValue: number, ticks = 4): { max: number; step: number } {
    if (!Number.isFinite(maxValue) || maxValue <= 0) return { max: 100 * ticks, step: 100 };
    const rough = maxValue / ticks;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= rough) ?? 10) * magnitude;
    return { max: step * ticks, step };
}
