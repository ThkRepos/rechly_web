"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import { monthlyCashflow, niceScale } from "@/lib/cashflow";
import { formatCurrency } from "@/lib/currencyUtils";
import { cn } from "@/lib/utils";
import type { Expense, Invoice } from "@/types";

const TICKS = 4;

/**
 * Money received and money spent per month for the last twelve months.
 * Two columns per month on one shared axis; the totals above name the two
 * colours, a pointer or finger on a month shows its figures, and the same
 * numbers are available as a table for screen readers.
 */
export default function CashflowChart({
    invoices,
    expenses,
    today,
    className,
}: {
    invoices: ReadonlyArray<Pick<Invoice, "status" | "issue_date" | "paid_at" | "total_gross" | "skonto_taken">>;
    expenses: ReadonlyArray<Pick<Expense, "date" | "amount_gross">>;
    today: string;
    className?: string;
}) {
    const { language } = useLanguage();
    const de = language === "de";
    const locale = de ? "de-DE" : "en-GB";
    const [active, setActive] = useState<number | null>(null);

    const flow = useMemo(() => monthlyCashflow(invoices, expenses, today, 12), [invoices, expenses, today]);
    const scale = useMemo(
        () => niceScale(Math.max(0, ...flow.months.map((m) => Math.max(m.income, m.expenses))), TICKS),
        [flow],
    );
    const money = (amount: number) => formatCurrency(amount, language);
    const axisLabel = (value: number) =>
        new Intl.NumberFormat(locale, scale.max >= 10_000 ? { notation: "compact", maximumFractionDigits: 1 } : {}).format(value);
    const monthDate = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1);
    const shortMonth = (month: string) => monthDate(month).toLocaleDateString(locale, { month: "short" }).replace(".", "");
    const longMonth = (month: string) => monthDate(month).toLocaleDateString(locale, { month: "long", year: "numeric" });
    const height = (value: number) => `${Math.max(0, Math.min(100, (value / scale.max) * 100))}%`;

    const empty = flow.income === 0 && flow.expenses === 0;
    const labels = {
        title: de ? "Einnahmen und Ausgaben" : "Income and expenses",
        period: de ? "Letzte 12 Monate, brutto" : "Last 12 months, gross",
        income: de ? "Einnahmen" : "Income",
        expenses: de ? "Ausgaben" : "Expenses",
        balance: de ? "Überschuss" : "Balance",
        month: de ? "Monat" : "Month",
        note: de
            ? "Einnahmen sind bezahlte Rechnungen im Monat des Zahlungseingangs."
            : "Income is paid invoices in the month the payment arrived.",
        empty: de ? "In diesem Zeitraum gibt es noch keine Zahlungen und Ausgaben." : "No payments or expenses in this period yet.",
    };

    return (
        <Card className={cn("cashflow min-w-0", className)}>
            <CardHeader>
                <CardTitle className="text-base">{labels.title}</CardTitle>
                <CardDescription>{labels.period}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
                <dl className="grid grid-cols-3 gap-3">
                    <div className="min-w-0">
                        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span aria-hidden className="cashflow-swatch cashflow-swatch-income" />
                            {labels.income}
                        </dt>
                        <dd className="mt-0.5 truncate text-base font-semibold tabular-nums sm:text-lg">{money(flow.income)}</dd>
                    </div>
                    <div className="min-w-0">
                        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span aria-hidden className="cashflow-swatch cashflow-swatch-expenses" />
                            {labels.expenses}
                        </dt>
                        <dd className="mt-0.5 truncate text-base font-semibold tabular-nums sm:text-lg">{money(flow.expenses)}</dd>
                    </div>
                    <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{labels.balance}</dt>
                        <dd className="mt-0.5 truncate text-base font-semibold tabular-nums sm:text-lg">{money(flow.balance)}</dd>
                    </div>
                </dl>

                <div className="cashflow-plot" aria-hidden onMouseLeave={() => setActive(null)}>
                    <div className="cashflow-axis">
                        {Array.from({ length: TICKS + 1 }, (_, i) => (
                            <span key={i} style={{ bottom: `${(i / TICKS) * 100}%` }}>{axisLabel(scale.step * i)}</span>
                        ))}
                    </div>
                    <div className="cashflow-area">
                        {Array.from({ length: TICKS + 1 }, (_, i) => (
                            <span key={i} className="cashflow-grid" style={{ bottom: `${(i / TICKS) * 100}%` }} />
                        ))}
                        <div className="cashflow-bands">
                            {flow.months.map((entry, index) => (
                                <button
                                    key={entry.month}
                                    type="button"
                                    tabIndex={-1}
                                    className={cn("cashflow-band", active === index && "is-active")}
                                    onMouseEnter={() => setActive(index)}
                                    onFocus={() => setActive(index)}
                                    onClick={() => setActive(active === index ? null : index)}
                                >
                                    <span className="cashflow-bar cashflow-bar-income" style={{ height: height(entry.income), animationDelay: `${index * 28}ms` }} />
                                    <span className="cashflow-bar cashflow-bar-expenses" style={{ height: height(entry.expenses), animationDelay: `${index * 28 + 40}ms` }} />
                                </button>
                            ))}
                        </div>
                        {active !== null && (
                            <div
                                className="cashflow-tooltip"
                                style={
                                    active < 3
                                        ? { left: `${(active / 12) * 100}%` }
                                        : active > 8
                                          ? { right: `${((11 - active) / 12) * 100}%` }
                                          : { left: `${((active + 0.5) / 12) * 100}%`, transform: "translateX(-50%)" }
                                }
                            >
                                <strong>{longMonth(flow.months[active].month)}</strong>
                                <span><i className="cashflow-swatch cashflow-swatch-income" />{labels.income}<b>{money(flow.months[active].income)}</b></span>
                                <span><i className="cashflow-swatch cashflow-swatch-expenses" />{labels.expenses}<b>{money(flow.months[active].expenses)}</b></span>
                                <span className="cashflow-tooltip-sum">{labels.balance}<b>{money(flow.months[active].income - flow.months[active].expenses)}</b></span>
                            </div>
                        )}
                    </div>
                    <div className="cashflow-months">
                        {flow.months.map((entry, index) => (
                            <span key={entry.month} className={cn(active === index && "is-active")}>
                                {shortMonth(entry.month)}
                                {(index === 0 || entry.month.endsWith("-01")) && <small>{entry.month.slice(0, 4)}</small>}
                            </span>
                        ))}
                    </div>
                </div>

                <p className="text-xs text-muted-foreground">{empty ? labels.empty : labels.note}</p>

                <div className="sr-only">
                    <table>
                        <caption>{labels.title} ({labels.period})</caption>
                        <thead>
                            <tr><th scope="col">{labels.month}</th><th scope="col">{labels.income}</th><th scope="col">{labels.expenses}</th></tr>
                        </thead>
                        <tbody>
                            {flow.months.map((entry) => (
                                <tr key={entry.month}>
                                    <th scope="row">{longMonth(entry.month)}</th>
                                    <td>{money(entry.income)}</td>
                                    <td>{money(entry.expenses)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </CardContent>
        </Card>
    );
}
