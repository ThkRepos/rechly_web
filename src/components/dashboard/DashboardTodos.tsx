"use client";

import Link from "next/link";
import { CalendarClock, CircleAlert, CircleCheck, Clock, FilePen, Hourglass, Tags, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/currencyUtils";
import type { DashboardTodo } from "@/lib/dashboardTodos";
import { cn } from "@/lib/utils";

interface Row {
    key: string;
    href: string;
    icon: LucideIcon;
    tone: "urgent" | "soon" | "calm";
    title: string;
    detail: string;
    amount?: string;
}

/**
 * "Heute wichtig": the few things that need the owner today, each one a link
 * to the place where it is settled. Late money first, waiting things last.
 */
export default function DashboardTodos({ todos, className }: { todos: DashboardTodo[]; className?: string }) {
    const { language } = useLanguage();
    const de = language === "de";
    const money = (amount: number) => formatCurrency(amount, language);
    const plural = (count: number, one: string, many: string) => (count === 1 ? one : many).replace("{0}", String(count));
    const inDays = (days: number) =>
        days === 0 ? (de ? "heute" : "today") : days === 1 ? (de ? "morgen" : "tomorrow") : de ? `in ${days} Tagen` : `in ${days} days`;
    const fallbackClient = de ? "Unbekannter Kunde" : "Unknown client";

    const rows: Row[] = todos.map((todo): Row => {
        switch (todo.kind) {
            case "overdue":
                return {
                    key: `overdue-${todo.id}`,
                    href: `/dashboard/invoices/${todo.id}`,
                    icon: CircleAlert,
                    tone: "urgent",
                    title: todo.client || fallbackClient,
                    detail: `${todo.number} · ${plural(todo.days, de ? "{0} Tag überfällig" : "{0} day overdue", de ? "{0} Tage überfällig" : "{0} days overdue")}`,
                    amount: money(todo.amount),
                };
            case "moreOverdue":
                return {
                    key: "more-overdue",
                    href: "/dashboard/invoices?status=overdue",
                    icon: CircleAlert,
                    tone: "urgent",
                    title: plural(todo.count, de ? "{0} weitere überfällige Rechnung" : "{0} more overdue invoice", de ? "{0} weitere überfällige Rechnungen" : "{0} more overdue invoices"),
                    detail: de ? "Alle überfälligen anzeigen" : "Show all overdue invoices",
                    amount: money(todo.amount),
                };
            case "dueSoon":
                return {
                    key: `due-${todo.id}`,
                    href: `/dashboard/invoices/${todo.id}`,
                    icon: Hourglass,
                    tone: "soon",
                    title: todo.client || fallbackClient,
                    detail: `${todo.number} · ${de ? "fällig" : "due"} ${inDays(todo.days)}`,
                    amount: money(todo.amount),
                };
            case "offerExpiring":
                return {
                    key: `offer-${todo.id}`,
                    href: `/dashboard/offers/${todo.id}`,
                    icon: Tags,
                    tone: "soon",
                    title: todo.client || fallbackClient,
                    detail: `${todo.number} · ${de ? "Angebot läuft" : "quote expires"} ${inDays(todo.days)}${de ? " ab" : ""}`,
                    amount: money(todo.amount),
                };
            case "drafts":
                return {
                    key: "drafts",
                    href: "/dashboard/invoices?status=draft",
                    icon: FilePen,
                    tone: "calm",
                    title: plural(todo.count, de ? "{0} Rechnungsentwurf" : "{0} invoice draft", de ? "{0} Rechnungsentwürfe" : "{0} invoice drafts"),
                    detail: de ? "Fertigstellen und versenden" : "Finish and send",
                };
            case "offersWaiting":
                return {
                    key: "offers-waiting",
                    href: "/dashboard/offers",
                    icon: Tags,
                    tone: "calm",
                    title: plural(todo.count, de ? "{0} Angebot ohne Antwort" : "{0} quote without an answer", de ? "{0} Angebote ohne Antwort" : "{0} quotes without an answer"),
                    detail: de ? "Nachfassen oder Status setzen" : "Follow up or set the status",
                    amount: money(todo.amount),
                };
            case "bookingRequests":
                return {
                    key: "bookings",
                    href: "/dashboard/termine/buchungen",
                    icon: CalendarClock,
                    tone: "soon",
                    title: plural(todo.count, de ? "{0} Buchungsanfrage" : "{0} booking request", de ? "{0} Buchungsanfragen" : "{0} booking requests"),
                    detail: de ? "Bestätigen oder ablehnen" : "Confirm or decline",
                };
            case "unbilledTime":
                return {
                    key: "unbilled",
                    href: "/dashboard/workspace/time",
                    icon: Clock,
                    tone: "calm",
                    title: de ? "Zeit noch nicht abgerechnet" : "Time not billed yet",
                    detail: de ? "Zeiten auswählen und Rechnung erstellen" : "Pick the entries and create an invoice",
                    amount: money(todo.amount),
                };
        }
    });

    const toneClass: Record<Row["tone"], string> = {
        urgent: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
        soon: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
        calm: "bg-muted text-muted-foreground",
    };

    return (
        <Card className={cn("min-w-0", className)}>
            <CardHeader>
                <CardTitle className="text-base">{de ? "Heute wichtig" : "Needs attention"}</CardTitle>
                <CardDescription>
                    {rows.length === 0
                        ? de ? "Keine offenen Punkte" : "Nothing open"
                        : plural(rows.length, de ? "{0} offener Punkt" : "{0} open item", de ? "{0} offene Punkte" : "{0} open items")}
                </CardDescription>
            </CardHeader>
            <CardContent>
                {rows.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-6 text-center">
                        <span className="flex size-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            <CircleCheck className="size-5" />
                        </span>
                        <p className="text-sm font-medium">{de ? "Alles erledigt" : "All done"}</p>
                        <p className="max-w-60 text-xs text-muted-foreground">
                            {de ? "Keine überfälligen Rechnungen, keine offenen Entwürfe." : "No overdue invoices, no open drafts."}
                        </p>
                    </div>
                ) : (
                    <ul className="-my-1.5 flex flex-col">
                        {rows.map((row) => (
                            <li key={row.key}>
                                <Link
                                    href={row.href}
                                    className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                                >
                                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", toneClass[row.tone])}>
                                        <row.icon className="size-4" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-baseline gap-3">
                                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{row.title}</span>
                                            {row.amount && <span className="shrink-0 text-sm font-semibold tabular-nums">{row.amount}</span>}
                                        </span>
                                        <span className={cn("block truncate text-xs", row.tone === "urgent" ? "font-medium text-destructive" : "text-muted-foreground")}>{row.detail}</span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}
