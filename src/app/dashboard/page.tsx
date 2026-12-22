"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, CircleCheck, Clock, FolderKanban, Plus, Tags, Wallet } from "lucide-react";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useInvoiceStore, useClientStore } from "@/store";
import { useExpenseStore } from "@/store/expenseStore";
import { useOfferStore } from "@/store/offerStore";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCompanyInfo } from "@/lib/companyService";
import { getDashboardAnalytics } from "@/lib/analyticsService";
import { formatCurrency } from "@/lib/currencyUtils";
import { dashboardTodos } from "@/lib/dashboardTodos";
import { formatDateGerman } from "@/lib/dateUtils";
import { isTermineEnabled, isWorkspaceEnabled } from "@/lib/features";
import { daysOverdue, localDateISO, summarizeInvoices } from "@/lib/invoiceStatus";
import type { DashboardAnalytics, UserCompany } from "@/types";
import CashflowChart from "@/components/dashboard/CashflowChart";
import DashboardInsights from "@/components/dashboard/DashboardInsights";
import DashboardTodos from "@/components/dashboard/DashboardTodos";
import InvoiceStatusBadge from "@/components/dashboard/InvoiceStatusBadge";
import InvoiceSummaryTiles from "@/components/dashboard/InvoiceSummaryTiles";
import McpAnnouncement from "@/components/dashboard/McpAnnouncement";
import SmallBusinessMonitorCard from "@/components/dashboard/SmallBusinessMonitorCard";
import TermineAnnouncement from "@/components/dashboard/TermineAnnouncement";

/** Insights need some history before their numbers mean anything. */
const MIN_INVOICES_FOR_INSIGHTS = 5;

export default function DashboardPage() {
    const router = useRouter();
    const { t, language } = useLanguage();
    const [company, setCompany] = useState<UserCompany | null>(null);
    const [companyLoading, setCompanyLoading] = useState(true);
    const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
    const [opsSummary, setOpsSummary] = useState<{
        todayBookings: number;
        pendingBookings: number;
        nextBooking?: { customerName: string; serviceNameSnapshot: string; startUtc: string; businessTimezone?: string };
        openTasks: number;
        activeProjects: number;
        unbilledTimeValue: number;
        timerRunning?: string;
    }>({
        todayBookings: 0,
        pendingBookings: 0,
        openTasks: 0,
        activeProjects: 0,
        unbilledTimeValue: 0,
    });

    const { invoices, loading: invoicesLoading, fetchInvoices } = useInvoiceStore();
    const { clients, loading: clientsLoading, fetchClients } = useClientStore();
    // Expenses and quotes fill the chart and the to-do list; the page does not wait for them.
    const { expenses, fetchExpenses } = useExpenseStore();
    const { offers, fetchOffers } = useOfferStore();

    const loading = invoicesLoading || clientsLoading || companyLoading;
    const today = localDateISO();
    const summary = useMemo(() => summarizeInvoices(invoices, today), [invoices, today]);
    const recentInvoices = useMemo(
        () => [...invoices].sort((a, b) => (b.issue_date ?? "").localeCompare(a.issue_date ?? "")).slice(0, 6),
        [invoices],
    );
    const money = (amount: number) => formatCurrency(amount, language);
    const todos = useMemo(
        () => dashboardTodos({
            invoices,
            offers,
            pendingBookings: opsSummary.pendingBookings,
            unbilledTimeValue: opsSummary.unbilledTimeValue,
            today,
        }),
        [invoices, offers, opsSummary.pendingBookings, opsSummary.unbilledTimeValue, today],
    );
    const todayLabel = new Date().toLocaleDateString(language === "de" ? "de-DE" : "en-GB", {
        weekday: "long", day: "numeric", month: "long", year: "numeric",
    });

    useEffect(() => {
        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadData = async () => {
        void fetchExpenses();
        void fetchOffers();
        try {
            setCompanyLoading(true);
            await Promise.all([
                fetchInvoices(),
                fetchClients(),
                getCompanyInfo().then(setCompany),
                getDashboardAnalytics().then(setAnalytics),
            ]);
        } catch (error) {
            console.error("Error loading dashboard data:", error);
        } finally {
            setCompanyLoading(false);
        }
        // Non-blocking unified platform summary (Termine + Workspace)
        void (async () => {
            try {
                // From yesterday (UTC) so the local "today" is fully covered.
                const fromIso = new Date(Date.now() - 86_400_000).toISOString();
                const nowIso = new Date().toISOString();
                const [apptsRes, wsRes, workRes] = await Promise.all([
                    isTermineEnabled()
                        ? fetch(`/api/termine/appointments?from=${fromIso}`, {
                              cache: "no-store",
                          })
                              .then((r) => (r.ok ? r.json() : null))
                              .catch(() => null)
                        : Promise.resolve(null),
                    isWorkspaceEnabled()
                        ? fetch("/api/workspace", { cache: "no-store" })
                              .then((r) => (r.ok ? r.json() : null))
                              .catch(() => null)
                        : Promise.resolve(null),
                    isWorkspaceEnabled()
                        ? fetch("/api/workspace/work", { cache: "no-store" })
                              .then((r) => (r.ok ? r.json() : null))
                              .catch(() => null)
                        : Promise.resolve(null),
                ]);

                const appts: Array<{
                    customerName: string;
                    serviceNameSnapshot: string;
                    startUtc: string;
                    status: string;
                    businessTimezone?: string;
                }> = apptsRes?.appointments || [];
                // "Today" in the business time zone, not the UTC day.
                const dayIn = (iso: string, tz = "Europe/Berlin") =>
                    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
                const activeAppts = appts.filter(
                    (a) => a.status === "PENDING" || a.status === "CONFIRMED",
                );
                const todayBookings = activeAppts.filter(
                    (a) => dayIn(a.startUtc, a.businessTimezone) === dayIn(nowIso, a.businessTimezone),
                ).length;
                const pendingBookings = appts.filter((a) => a.status === "PENDING").length;
                const nextBooking = activeAppts.find((a) => a.startUtc >= nowIso);

                const tasks: Array<{ status: string }> = wsRes?.data?.tasks || [];
                const projects: Array<{ status: string }> = wsRes?.data?.projects || [];
                const reports: Array<{ unbilled: number }> = workRes?.reports || [];
                const unbilledTimeValue = reports.reduce((s, r) => s + (r.unbilled || 0), 0);

                setOpsSummary({
                    todayBookings,
                    pendingBookings,
                    nextBooking,
                    openTasks: tasks.filter((tk) => tk.status !== "done").length,
                    activeProjects: projects.filter((p) => p.status === "active").length,
                    unbilledTimeValue,
                    timerRunning: workRes?.timer?.description,
                });
            } catch {
                // Keep dashboard resilient if optional endpoints are unavailable
            }
        })();
    };

    if (loading) {
        return (
            <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-7 w-64" />
                    <Skeleton className="h-4 w-80 max-w-full" />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Card key={i}>
                            <CardContent className="flex flex-col gap-2">
                                <Skeleton className="h-4 w-24" />
                                <Skeleton className="h-7 w-28" />
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        );
    }

    const showTermine = isTermineEnabled();
    const showWorkspace = isWorkspaceEnabled();

    // Getting started: the next open step carries the one primary button.
    const companyDone = Boolean(company?.name);
    const clientDone = clients.length > 0;
    const stepsDone = Number(companyDone) + Number(clientDone);
    const nextStep = !companyDone ? 1 : !clientDone ? 2 : 3;

    return (
        <div className="flex flex-col gap-6">
            <section className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                    <h2 className="text-2xl font-semibold tracking-tight">
                        {company?.name ? `${t("dashboard.welcome")}, ${company.name}` : t("dashboard.welcomeDefault")}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">{invoices.length > 0 ? todayLabel : t("dashboard.subtitle")}</p>
                </div>
                {invoices.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Button asChild variant="outline" className="max-sm:hidden">
                            <Link href="/dashboard/expenses?new=1"><Wallet />{language === "de" ? "Ausgabe" : "Expense"}</Link>
                        </Button>
                        <Button asChild variant="outline" className="max-sm:hidden">
                            <Link href="/dashboard/offers/create"><Tags />{language === "de" ? "Angebot" : "Quote"}</Link>
                        </Button>
                        <Button type="button" onClick={() => router.push("/dashboard/invoices/create")}>
                            <Plus />
                            {t("dashboard.newInvoice")}
                        </Button>
                    </div>
                )}
            </section>

            {invoices.length === 0 ? (
                <section className="dashboard-getting-started" aria-label={t("dashboard.gettingStarted")}>
                    <div className="dashboard-getting-started-head">
                        <h2>{t("dashboard.gettingStartedTitle")}</h2>
                        <p>{t("dashboard.gettingStartedText")}</p>
                        <div className="mt-3 flex items-center gap-3">
                            <div
                                className="h-1.5 w-full max-w-56 overflow-hidden rounded-full bg-muted"
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={3}
                                aria-valuenow={stepsDone}
                                aria-label={t("dashboard.gettingStarted")}
                            >
                                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(stepsDone / 3) * 100}%` }} />
                            </div>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                {t("dashboard.stepsDone").replace("{0}", String(stepsDone))}
                            </span>
                        </div>
                    </div>
                    <ol className="dashboard-getting-started-list">
                        <li className={companyDone ? "is-done" : ""}>
                            <span className="dashboard-step-state">{companyDone ? <CircleCheck /> : "1"}</span>
                            <div>
                                <strong>{t("dashboard.stepCompany")}</strong>
                                <span>{t("dashboard.stepCompanyHint")}</span>
                            </div>
                            {!companyDone && (
                                <Button type="button" variant={nextStep === 1 ? "default" : "outline"} onClick={() => router.push("/onboarding")}>{t("dashboard.stepCompanyCta")}</Button>
                            )}
                        </li>
                        <li className={clientDone ? "is-done" : ""}>
                            <span className="dashboard-step-state">{clientDone ? <CircleCheck /> : "2"}</span>
                            <div>
                                <strong>{t("dashboard.stepClient")}</strong>
                                <span>{t("dashboard.stepClientHint")}</span>
                            </div>
                            {!clientDone && (
                                <Button type="button" variant={nextStep === 2 ? "default" : "outline"} onClick={() => router.push("/dashboard/clients?new=1")}>{t("dashboard.stepClientCta")}</Button>
                            )}
                        </li>
                        <li>
                            <span className="dashboard-step-state">3</span>
                            <div>
                                <strong>{t("dashboard.stepInvoice")}</strong>
                                <span>{t("dashboard.stepInvoiceHint")}</span>
                            </div>
                            <Button type="button" variant={nextStep === 3 ? "default" : "outline"} onClick={() => router.push("/dashboard/invoices/create")}>
                                {t("dashboard.createFirst")}
                            </Button>
                        </li>
                    </ol>
                </section>
            ) : (
                <InvoiceSummaryTiles summary={summary} onSelect={(key) => router.push(`/dashboard/invoices?status=${key}`)} />
            )}

            {company?.is_small_business && <SmallBusinessMonitorCard />}

            {invoices.length > 0 && (
                <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
                    <CashflowChart invoices={invoices} expenses={expenses} today={today} className="lg:col-span-2" />
                    <DashboardTodos todos={todos} />
                </div>
            )}

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
                {invoices.length > 0 && (
                    <Card className={showTermine || showWorkspace ? "min-w-0 lg:col-span-2" : "min-w-0 lg:col-span-3"}>
                        <CardHeader>
                            <CardTitle className="text-base">{t("dashboard.recentInvoices")}</CardTitle>
                            <CardAction>
                                <Button asChild variant="link" className="h-auto p-0 leading-none">
                                    <Link href="/dashboard/invoices">{t("dashboard.showAll")} <ArrowRight /></Link>
                                </Button>
                            </CardAction>
                        </CardHeader>
                        <CardContent>
                            <ul className="flex flex-col divide-y divide-border">
                                {recentInvoices.map((invoice) => {
                                    const overdue = daysOverdue(invoice, today);
                                    const overdueLabel = (days: number) =>
                                        (days === 1 ? t("invoices.dayOverdue") : t("invoices.daysOverdue")).replace("{0}", String(days));
                                    return (
                                        <li key={invoice.id}>
                                            <Link
                                                href={`/dashboard/invoices/${invoice.id}`}
                                                className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                                            >
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-medium">
                                                        {invoice.client?.name || t("dashboard.unknownClient")}
                                                    </span>
                                                    <span className="block truncate text-xs text-muted-foreground">
                                                        {invoice.invoice_number} · {formatDateGerman(invoice.issue_date)}
                                                        {overdue > 0 && (
                                                            <span className="font-medium text-destructive max-sm:hidden">
                                                                {" · "}
                                                                {overdueLabel(overdue)}
                                                            </span>
                                                        )}
                                                    </span>
                                                    {/* Phones: own line, so the hint is not cut off */}
                                                    {overdue > 0 && (
                                                        <span className="block text-xs font-medium text-destructive sm:hidden">{overdueLabel(overdue)}</span>
                                                    )}
                                                </span>
                                                <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-3">
                                                    <span className="text-sm font-semibold tabular-nums">{money(invoice.total_gross)}</span>
                                                    <InvoiceStatusBadge invoice={invoice} />
                                                </span>
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </CardContent>
                    </Card>
                )}

                {(showTermine || showWorkspace) && (
                    <div className={invoices.length > 0 ? "flex min-w-0 flex-col gap-4" : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-3"}>
                        {showTermine && (
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <CalendarDays className="size-4 text-muted-foreground" />
                                        {t("dashboard.appointments")}
                                    </CardTitle>
                                    <CardAction>
                                        <Button asChild variant="link" className="h-auto p-0 leading-none">
                                            <Link href="/dashboard/calendar" aria-label={t("dashboard.openCalendar")}><ArrowRight /></Link>
                                        </Button>
                                    </CardAction>
                                </CardHeader>
                                <CardContent className="flex flex-col gap-3">
                                    <dl className="grid grid-cols-2 gap-4">
                                        <div>
                                            <dt className="text-xs text-muted-foreground">{t("dashboard.appointmentsToday")}</dt>
                                            <dd className="text-xl font-semibold tabular-nums">{opsSummary.todayBookings}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-muted-foreground">{t("dashboard.appointmentsPending")}</dt>
                                            <dd className="text-xl font-semibold tabular-nums">{opsSummary.pendingBookings}</dd>
                                        </div>
                                    </dl>
                                    {opsSummary.nextBooking ? (
                                        <Link href="/dashboard/termine/buchungen" className="rounded-md bg-muted/60 px-3 py-2 text-sm hover:bg-accent">
                                            <span className="block text-xs text-muted-foreground">{t("dashboard.nextAppointment")}</span>
                                            <span className="font-medium">{opsSummary.nextBooking.customerName}</span>
                                            {" · "}{opsSummary.nextBooking.serviceNameSnapshot}{" · "}
                                            {new Date(opsSummary.nextBooking.startUtc).toLocaleString(
                                                language === "de" ? "de-DE" : "en-GB",
                                                {
                                                    timeZone: opsSummary.nextBooking.businessTimezone || "Europe/Berlin",
                                                    day: "2-digit",
                                                    month: "2-digit",
                                                    hour: "2-digit",
                                                    minute: "2-digit",
                                                },
                                            )}
                                        </Link>
                                    ) : (
                                        <p className="text-sm text-muted-foreground">{t("dashboard.noAppointments")}</p>
                                    )}
                                </CardContent>
                            </Card>
                        )}

                        {showWorkspace && (
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <FolderKanban className="size-4 text-muted-foreground" />
                                        {t("dashboard.projects")}
                                    </CardTitle>
                                    <CardAction>
                                        <Button asChild variant="link" className="h-auto p-0 leading-none">
                                            <Link href="/dashboard/workspace" aria-label={t("dashboard.openProjects")}><ArrowRight /></Link>
                                        </Button>
                                    </CardAction>
                                </CardHeader>
                                <CardContent className="flex flex-col gap-3">
                                    <dl className="grid grid-cols-2 gap-4">
                                        <div>
                                            <dt className="text-xs text-muted-foreground">{t("dashboard.openTasks")}</dt>
                                            <dd className="text-xl font-semibold tabular-nums">{opsSummary.openTasks}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-muted-foreground">{t("dashboard.unbilledTime")}</dt>
                                            <dd className="text-xl font-semibold tabular-nums">{money(opsSummary.unbilledTimeValue)}</dd>
                                        </div>
                                    </dl>
                                    {opsSummary.timerRunning ? (
                                        <Link href="/dashboard/workspace/time" className="flex items-center gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm hover:bg-accent">
                                            <Clock className="size-4 shrink-0 text-muted-foreground" />
                                            <span className="min-w-0 truncate">
                                                {t("dashboard.timerRunning")} <span className="font-medium">{opsSummary.timerRunning}</span>
                                            </span>
                                        </Link>
                                    ) : (
                                        <p className="text-sm text-muted-foreground">
                                            {(opsSummary.activeProjects === 1 ? t("dashboard.activeProjectsOne") : t("dashboard.activeProjectsMany")).replace("{0}", String(opsSummary.activeProjects))}
                                        </p>
                                    )}
                                </CardContent>
                            </Card>
                        )}
                    </div>
                )}
            </div>

            {analytics && invoices.length >= MIN_INVOICES_FOR_INSIGHTS && <DashboardInsights analytics={analytics} />}

            <TermineAnnouncement />
            <McpAnnouncement />
        </div>
    );
}
