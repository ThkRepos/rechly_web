"use client";

import { useEffect, useState } from "react";
import { Download, Eye, FileWarning, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import EmptyState from "@/components/dashboard/EmptyState";
import { PackageDownloadError, downloadErrorKey, downloadPackage, monthBounds } from "@/components/advisor/PackageCard";
import { currentMonth } from "@/lib/advisorPackageRange";
import { KeepAccessBanner, RequestAccessCard, UseOwnBookkeeping, type AdviserMe } from "@/components/advisor/AdviserTools";
import { InboxRequestError, STATUS_BADGE, formatDay, formatMoney, inboxRequest, type InboxItem } from "@/components/inbox/inboxUi";
import { useLanguage } from "@/contexts/LanguageContext";
import type { AdvisorClient } from "@/lib/server/advisorAccess";
import type { EuerReport, UstvaReport } from "@/lib/taxReports";
import type { SmallBusinessReport } from "@/lib/server/smallBusinessMonitor";

const TABS = ["overview", "invoices", "offers", "expenses", "inbox", "clients", "reports"] as const;
type Tab = (typeof TABS)[number];

interface Row {
    id: string;
    [key: string]: unknown;
}
interface TabData {
    rows?: Row[];
    limit?: number;
    enabled?: boolean;
    owner?: { name: string };
    stats?: { total: number; draft: number; paid_amount: number; unpaid_amount: number };
    tax?: { ustva: UstvaReport; euer: EuerReport };
    smallBusiness?: SmallBusinessReport;
}
type Loaded = { key: string; data?: TabData; error?: "lost" | "failed" };

/** How often an open page asks the server again whether the access still exists. */
const RECHECK_MS = 60_000;

const text = (value: unknown) => (value === null || value === undefined || value === "" ? "–" : String(value));
const number = (value: unknown) => (typeof value === "number" ? value : null);

/** Read-only view of the accounts that invited the signed-in user as their tax adviser. */
export default function AdvisorClientsPage() {
    const { t, language } = useLanguage();
    const locale = language === "de" ? "de-DE" : "en-GB";
    const [clients, setClients] = useState<AdvisorClient[] | null>(null);
    const [me, setMe] = useState<AdviserMe>({ advisorOnly: false, hasPassword: true });
    const [clientsError, setClientsError] = useState<false | "failed" | "signedOut">(false);
    const [chosen, setChosen] = useState("");
    // The current month: that is where recent invoices and receipts are.
    const [month, setMonth] = useState(currentMonth);
    const [tab, setTab] = useState<Tab>("overview");
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [packaging, setPackaging] = useState(false);
    // Access can end at any time. The server checks it on every request; the
    // page asks again when the window gets focus, when the tab becomes visible
    // and once a minute, so data of a removed access does not stay on screen.
    const [check, setCheck] = useState(0);

    useEffect(() => {
        const recheck = () => {
            if (document.visibilityState === "visible") setCheck((value) => value + 1);
        };
        const timer = window.setInterval(recheck, RECHECK_MS);
        window.addEventListener("focus", recheck);
        document.addEventListener("visibilitychange", recheck);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("focus", recheck);
            document.removeEventListener("visibilitychange", recheck);
        };
    }, []);

    useEffect(() => {
        let active = true;
        inboxRequest<{ clients: AdvisorClient[]; me?: AdviserMe }>("/api/advisor/clients").then(
            (data) => {
                if (!active) return;
                setClients(data.clients);
                if (data.me) setMe(data.me);
                setClientsError(false);
            },
            (error) => active && setClientsError(error instanceof InboxRequestError && error.status === 401 ? "signedOut" : "failed"),
        );
        return () => {
            active = false;
        };
    }, [check]);

    const ownerId = chosen || clients?.[0]?.ownerId || "";
    const bounds = monthBounds(month);
    const periodic = tab === "invoices" || tab === "offers" || tab === "expenses" || tab === "inbox";
    const query =
        tab === "reports"
            ? `type=reports&year=${month.slice(0, 4)}&part=${Number(month.slice(5, 7)) || 1}`
            : `type=${tab}${periodic && bounds ? `&from=${bounds.from}&to=${bounds.to}` : ""}`;
    const key = ownerId ? `${ownerId}|${query}` : "";

    useEffect(() => {
        if (!key) return;
        let active = true;
        const [owner, search] = key.split("|");
        inboxRequest<TabData>(`/api/advisor/${encodeURIComponent(owner)}/data?${search}`).then(
            (data) => active && setLoaded({ key, data }),
            (error) => active && setLoaded({ key, error: error instanceof InboxRequestError && error.status === 404 ? "lost" : "failed" }),
        );
        return () => {
            active = false;
        };
    }, [key, check]);

    const current = loaded && loaded.key === key ? loaded : null;
    const fileUrl = (kind: "invoice" | "inbox" | "receipt", id: string) => `/api/advisor/${encodeURIComponent(ownerId)}/file?kind=${kind}&id=${encodeURIComponent(id)}`;
    const money = (value: unknown, currency?: unknown) => formatMoney(number(value), typeof currency === "string" ? currency : "EUR", locale);
    const fileLink = (href: string, label: string) => (
        <Button asChild variant="ghost" size="sm">
            <a href={href} download>
                <Download />
                {label}
            </a>
        </Button>
    );

    const getPackage = async () => {
        if (!bounds) return;
        setPackaging(true);
        try {
            const notes = await downloadPackage(`/api/advisor/${encodeURIComponent(ownerId)}/package?from=${bounds.from}&to=${bounds.to}`);
            toast.success(notes > 0 ? t("advisor.package.notes").replace("{0}", String(notes)) : t("advisor.package.done"));
        } catch (error) {
            if (error instanceof PackageDownloadError && error.code === "not_found") {
                toast.error(t("advisor.clients.accessLost"));
                setCheck((value) => value + 1);
            } else {
                toast.error(t(downloadErrorKey(error)));
            }
        } finally {
            setPackaging(false);
        }
    };

    if (clientsError === "signedOut") {
        // A removed access deletes an account without a password, which also ends its session.
        return (
            <Card>
                <CardContent className="flex flex-col items-center gap-3">
                    <EmptyState icon={FileWarning} title={t("advisor.clients.signedOutTitle")} text={t("advisor.clients.signedOutText")} />
                    <Button asChild><a href="/login?next=/dashboard/mandanten">{t("advisor.accept.login")}</a></Button>
                </CardContent>
            </Card>
        );
    }
    if (clientsError) return <Card><CardContent><EmptyState icon={FileWarning} title={t("advisor.clients.loadError")} /></CardContent></Card>;
    if (clients === null) return <p className="py-10 text-center text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />…</p>;
    // Shown above and below the client view, and on their own when there is no client yet.
    const accountTools = !me.hasPassword && <KeepAccessBanner onDone={() => setMe((value) => ({ ...value, hasPassword: true }))} />;
    const footer = (
        <>
            <RequestAccessCard />
            {me.advisorOnly && <UseOwnBookkeeping />}
        </>
    );
    if (clients.length === 0) {
        return (
            <div className="flex flex-col gap-4">
                {accountTools}
                <Card><CardContent><EmptyState icon={Users} title={t("advisor.clients.emptyTitle")} text={t("advisor.clients.emptyText")} /></CardContent></Card>
                {footer}
            </div>
        );
    }

    const rows = current?.data?.rows ?? [];
    const categoryLabel = (category: unknown) => {
        const key = `expenses.category.${String(category)}`;
        const label = t(key);
        return label === key ? text(category) : label;
    };
    const statusLabel = (status: unknown) =>
        ["draft", "sent", "paid", "cancelled"].includes(String(status)) ? t(`advisor.clients.status.${String(status)}`) : text(status);

    const table = (head: string[], body: React.ReactNode[][], rightAligned: number[] = []) => (
        <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                    <TableRow>
                        {head.map((label, index) => <TableHead key={label} className={rightAligned.includes(index) ? "text-right" : undefined}>{label}</TableHead>)}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {body.map((cells, rowIndex) => (
                        <TableRow key={rows[rowIndex]?.id ?? rowIndex}>
                            {cells.map((cell, index) => (
                                <TableCell key={index} className={rightAligned.includes(index) ? "whitespace-nowrap text-right font-medium" : undefined}>{cell}</TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );

    const figures = (title: string, entries: Array<[string, number]>) => (
        <div>
            <h3 className="mb-2 font-semibold">{title}</h3>
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {entries.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4 border-b py-1.5">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-medium tabular-nums">{money(value)}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );

    const c = (name: string) => t(`advisor.clients.col.${name}`);
    let content: React.ReactNode;
    if (!current) {
        content = <p className="py-10 text-center text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />…</p>;
    } else if (current.error) {
        content = <EmptyState icon={FileWarning} title={t(current.error === "lost" ? "advisor.clients.accessLost" : "advisor.clients.loadError")} />;
    } else if (tab === "overview") {
        const stats = current.data?.stats;
        content = stats ? (
            <div className="flex flex-col gap-4 p-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {([
                        [t("advisor.clients.stats.total"), String(stats.total)],
                        [t("advisor.clients.stats.drafts"), String(stats.draft)],
                        [t("advisor.clients.stats.open"), money(stats.unpaid_amount)],
                        [t("advisor.clients.stats.paid"), money(stats.paid_amount)],
                    ] as Array<[string, string]>).map(([label, value]) => (
                        <div key={label} className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground">{label}</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
                        </div>
                    ))}
                </div>
                <p className="text-sm text-muted-foreground">{t("advisor.clients.packageHint")}</p>
            </div>
        ) : null;
    } else if (tab === "reports") {
        const tax = current.data?.tax;
        const monitor = current.data?.smallBusiness?.enabled ? current.data.smallBusiness.monitor : undefined;
        content = tax ? (
            <div className="flex flex-col gap-6 p-4">
                {figures(t("advisor.clients.reports.ustva").replace("{0}", `${formatDay(tax.ustva.period.from, locale)} – ${formatDay(tax.ustva.period.to, locale)}`), [
                    [t("advisor.clients.reports.kz81"), tax.ustva.kz81Net],
                    [t("advisor.clients.reports.kz86"), tax.ustva.kz86Net],
                    [t("advisor.clients.reports.taxFree"), tax.ustva.taxFreeNet],
                    [t("advisor.clients.reports.vat"), tax.ustva.kz81Tax + tax.ustva.kz86Tax],
                    [t("advisor.clients.reports.inputTax"), tax.ustva.kz66Vorsteuer],
                    [t("advisor.clients.reports.payable"), tax.ustva.kz83Zahllast],
                ])}
                {figures(t("advisor.clients.reports.euer").replace("{0}", String(tax.euer.year)), [
                    [t("advisor.clients.reports.income"), tax.euer.totalIncome],
                    [t("advisor.clients.reports.expenses"), tax.euer.totalExpenses],
                    [t("advisor.clients.reports.profit"), tax.euer.profit],
                ])}
                {monitor &&
                    figures(`${t("advisor.clients.reports.smallBusiness")} ${monitor.year}`, [
                        [t("advisor.clients.reports.priorYear"), monitor.priorYear.amount],
                        [t("advisor.clients.reports.currentYear"), monitor.currentYear.amount],
                    ])}
                <p className="text-xs text-muted-foreground">{t("advisor.clients.reports.disclaimer")}</p>
            </div>
        ) : null;
    } else if (tab === "inbox" && current.data?.enabled === false) {
        content = <p className="py-10 text-center text-sm text-muted-foreground">{t("advisor.clients.inboxOff")}</p>;
    } else if (rows.length === 0) {
        content = <p className="py-10 text-center text-sm text-muted-foreground">{t(tab === "clients" ? "advisor.clients.noRowsAll" : "advisor.clients.noRows")}</p>;
    } else if (tab === "invoices") {
        content = table(
            [c("date"), c("number"), c("client"), c("status"), c("vat"), c("gross"), c("file")],
            rows.map((row) => [
                formatDay(String(row.issue_date ?? ""), locale), text(row.invoice_number), text(row.client), statusLabel(row.status), money(row.total_vat), money(row.total_gross),
                row.status === "draft" ? "–" : fileLink(fileUrl("invoice", row.id), t("advisor.clients.pdf")),
            ]),
            [4, 5],
        );
    } else if (tab === "offers") {
        content = table(
            [c("date"), c("number"), c("client"), c("status"), c("validUntil"), c("gross")],
            rows.map((row) => [formatDay(String(row.issue_date ?? ""), locale), text(row.offer_number), text(row.client), text(row.status), formatDay(row.valid_until as string | null, locale), money(row.total_gross)]),
            [5],
        );
    } else if (tab === "expenses") {
        content = table(
            [c("date"), c("vendor"), c("category"), c("net"), c("gross"), c("file")],
            rows.map((row) => [
                formatDay(String(row.date ?? ""), locale), text(row.vendor), categoryLabel(row.category), money(row.amount_net), money(row.amount_gross),
                row.has_receipt ? fileLink(fileUrl("receipt", row.id), t("advisor.clients.receipt")) : "–",
            ]),
            [3, 4],
        );
    } else if (tab === "inbox") {
        content = table(
            [c("received"), c("seller"), c("number"), c("status"), c("gross"), c("file")],
            (rows as unknown as InboxItem[]).map((item) => [
                formatDay(item.receivedAt, locale), item.sellerName ?? item.fileName, text(item.invoiceNumber),
                <Badge key="status" className={STATUS_BADGE[item.status]}>{t(`inbox.status.${item.status}`)}</Badge>,
                money(item.totalGross, item.currency), fileLink(fileUrl("inbox", item.id), t("advisor.clients.original")),
            ]),
            [4],
        );
    } else {
        content = table(
            [c("name"), c("city"), c("vatId"), c("email")],
            rows.map((row) => [text(row.name), text([row.postal_code, row.city].filter(Boolean).join(" ")), text(row.vat_id), text(row.email)]),
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{t("advisor.clients.subtitle")}</p>
            {accountTools}
            {!me.advisorOnly && <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">{t("advisor.clients.ownAccountNote")}</p>}
            <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="adviser-client">{t("advisor.clients.select")}</Label>
                    <Select value={ownerId} onValueChange={setChosen}>
                        <SelectTrigger id="adviser-client" className="w-[260px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {clients.map((client) => <SelectItem key={client.ownerId} value={client.ownerId}>{client.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="adviser-month">{t("advisor.clients.month")}</Label>
                    <Input id="adviser-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="w-[170px]" />
                </div>
                <Button type="button" onClick={getPackage} disabled={packaging || !bounds}>
                    {packaging ? <Loader2 className="animate-spin" /> : <Download />}
                    {packaging ? t("advisor.package.building") : t("advisor.package.download")}
                </Button>
                <Badge variant="outline" className="mb-2 gap-1"><Eye className="size-3.5" aria-hidden />{t("advisor.clients.readOnly")}</Badge>
                {(() => {
                    const until = clients.find((client) => client.ownerId === ownerId)?.accessUntil;
                    return until ? <span className="mb-2 text-xs text-muted-foreground">{t("advisor.clients.accessUntil").replace("{0}", formatDay(until, locale))}</span> : null;
                })()}
            </div>

            <Tabs value={tab} onValueChange={(value) => setTab(TABS.includes(value as Tab) ? (value as Tab) : "overview")}>
                <TabsList className="h-auto flex-wrap justify-start">
                    {TABS.map((name) => <TabsTrigger key={name} value={name}>{t(`advisor.clients.tab.${name}`)}</TabsTrigger>)}
                </TabsList>
            </Tabs>

            <Card>
                <CardContent className="p-0">{content}</CardContent>
            </Card>
            {current?.data?.limit !== undefined && rows.length >= current.data.limit && (
                <p className="text-xs text-muted-foreground">{t("advisor.clients.limitNote").replace("{0}", String(current.data.limit))}</p>
            )}
            {footer}
        </div>
    );
}
