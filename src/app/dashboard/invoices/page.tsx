"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    ArrowDown, ArrowUp, Bot, CheckCircle2, ChevronLeft, ChevronRight, Copy, EllipsisVertical, Eye, FileText,
    FileDown, Loader2, Mail, Pencil, Plus, Search, Send, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useInvoiceStore } from "@/store";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/currencyUtils";
import { formatDateGerman } from "@/lib/dateUtils";
import { runInvoiceAssistant } from "@/lib/aiService";
import { getCompanyInfo } from "@/lib/companyService";
import { downloadInvoiceWithFeedback } from "@/components/dashboard/eInvoiceDownloadModal";
import InvoiceStatusBadge from "@/components/dashboard/InvoiceStatusBadge";
import InvoiceSummaryTiles from "@/components/dashboard/InvoiceSummaryTiles";
import { daysOverdue, isInvoiceOverdue, localDateISO, summarizeInvoices, canDeleteInvoice } from "@/lib/invoiceStatus";
import type { InvoiceWithClient, Invoice } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/apiClient";
import { invoiceSkonto, type PaymentInput } from "@/lib/skonto";
import { PaymentDialog } from "@/components/dashboard/PaymentDialog";

type SortKey = "invoice_number" | "issue_date" | "due_date" | "total_gross";
type StatusFilter = "all" | "draft" | "sent" | "overdue" | "paid" | "cancelled";
const statusFilters: StatusFilter[] = ["all", "draft", "sent", "overdue", "paid", "cancelled"];

export default function InvoicesPage() {
    return (
        <Suspense fallback={null}>
            <InvoicesPageContent />
        </Suspense>
    );
}

function InvoicesPageContent() {
    const router = useRouter();
    // Other pages link here with a preset filter, e.g. /dashboard/invoices?status=overdue
    const requestedStatus = useSearchParams().get("status") as StatusFilter | null;
    const { t, language } = useLanguage();
    const [searchText, setSearchText] = useState("");
    const [companyName, setCompanyName] = useState<string | undefined>();
    const [draftingInvoiceId, setDraftingInvoiceId] = useState<string | null>(null);
    const [reminderModalOpen, setReminderModalOpen] = useState(false);
    const [reminderDraft, setReminderDraft] = useState("");
    const [selectedInvoice, setSelectedInvoice] = useState<InvoiceWithClient | null>(null);
    // Invoices with a Skonto ask which amount arrived.
    const [paymentTarget, setPaymentTarget] = useState<InvoiceWithClient | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>(
        requestedStatus && statusFilters.includes(requestedStatus) ? requestedStatus : "all",
    );
    const [sortKey, setSortKey] = useState<SortKey>("issue_date");
    const [sortAsc, setSortAsc] = useState(false);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const {
        invoices,
        loading,
        fetchInvoices,
        updateStatus,
        removeInvoice,
    } = useInvoiceStore();

    const today = localDateISO();
    const summary = useMemo(() => summarizeInvoices(invoices, today), [invoices, today]);

    const filteredInvoices = useMemo(() => {
        const query = searchText.trim().toLowerCase();
        const filtered = invoices.filter((invoice) => {
            const matchesStatus =
                statusFilter === "all" ||
                (statusFilter === "overdue" ? isInvoiceOverdue(invoice, today) : invoice.status === statusFilter);
            const matchesSearch =
                !query ||
                invoice.invoice_number.toLowerCase().includes(query) ||
                !!invoice.client?.name?.toLowerCase().includes(query);
            return matchesStatus && matchesSearch;
        });
        return [...filtered].sort((a, b) => {
            const cmp =
                sortKey === "invoice_number"
                    ? a.invoice_number.localeCompare(b.invoice_number)
                    : sortKey === "total_gross"
                      ? a.total_gross - b.total_gross
                      : (a[sortKey] ?? "").localeCompare(b[sortKey] ?? "");
            return sortAsc ? cmp : -cmp;
        });
    }, [invoices, searchText, statusFilter, sortKey, sortAsc, today]);

    const pageCount = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
    const safePage = Math.min(page, pageCount);
    const pageInvoices = filteredInvoices.slice((safePage - 1) * pageSize, safePage * pageSize);

    useEffect(() => {
        fetchInvoices();
        void loadCompanyInfo();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadCompanyInfo = async () => {
        try {
            const company = await getCompanyInfo();
            setCompanyName(company?.name);
        } catch (error) {
            console.error("Error loading company info for AI reminder:", error);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await removeInvoice(deleteTarget);
            toast.success(t("invoices.deleted"));
        } catch (error) {
            console.error("Error deleting invoice:", error);
            toast.error(t("invoices.deleteError"));
        } finally {
            setDeleteTarget(null);
        }
    };

    const handleStatusChange = async (id: string, status: Invoice["status"], payment?: PaymentInput): Promise<boolean> => {
        try {
            await updateStatus(id, status, payment);
            toast.success(t("invoices.statusUpdated"));
            return true;
        } catch (error) {
            console.error("Error updating status:", error);
            toast.error(error instanceof ApiError && error.status === 400 ? error.message : t("invoices.updateError"));
            return false;
        }
    };

    const handleDraftReminder = async (invoice: InvoiceWithClient) => {
        setDraftingInvoiceId(invoice.id || null);
        try {
            const result = await runInvoiceAssistant({
                action: "payment_reminder",
                companyName,
                clientName: invoice.client?.name,
                clientEmail: invoice.client?.email,
                invoiceNumber: invoice.invoice_number,
                issueDate: invoice.issue_date,
                dueDate: invoice.due_date,
                totalGross: invoice.total_gross,
                currency: "EUR",
                notes: invoice.notes,
                paymentTerms: invoice.payment_terms,
            });
            setSelectedInvoice(invoice);
            setReminderDraft(result.content);
            setReminderModalOpen(true);
            toast.success(t("invoices.aiReminderSuccess"));
        } catch (error) {
            console.error("Error drafting invoice reminder:", error);
            toast.error(error instanceof Error ? error.message : t("invoices.aiReminderError"));
        } finally {
            setDraftingInvoiceId(null);
        }
    };

    const handleCopyReminderDraft = async () => {
        try {
            await navigator.clipboard.writeText(reminderDraft);
            toast.success(t("invoices.aiCopySuccess"));
        } catch (error) {
            console.error("Error copying invoice reminder draft:", error);
            toast.error(t("invoices.aiCopyError"));
        }
    };

    const handleOpenReminderEmail = () => {
        if (!selectedInvoice?.client?.email || !reminderDraft) {
            toast.warning(t("invoices.aiEmailMissing"));
            return;
        }

        const lines = reminderDraft.split("\n");
        const subjectLine = lines.find((line) => line.toLowerCase().startsWith("betreff:"));
        const subject = subjectLine
            ? subjectLine.replace(/^Betreff:\s*/i, "").trim()
            : t("invoices.aiMailSubjectFallback");
        const body = reminderDraft.replace(/^Betreff:\s*.*$/im, "").trim();

        window.open(
            `mailto:${selectedInvoice.client.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
            "_blank",
        );
    };

    const toggleSort = (key: SortKey) => {
        if (sortKey === key) setSortAsc((v) => !v);
        else {
            setSortKey(key);
            setSortAsc(key === "invoice_number" || key === "due_date");
        }
    };

    const money = (amount: number) => formatCurrency(amount, language);
    const applyFilter = (next: StatusFilter) => {
        setStatusFilter((current) => (current === next ? "all" : next));
        setPage(1);
    };
    const dueHint = (invoice: InvoiceWithClient) => {
        const days = daysOverdue(invoice, today);
        if (days > 0) return (days === 1 ? t("invoices.dayOverdue") : t("invoices.daysOverdue")).replace("{0}", String(days));
        if (invoice.status === "sent" && invoice.due_date?.slice(0, 10) === today) return t("invoices.dueToday");
        return null;
    };

    const sortHeader = (key: SortKey, label: string, alignRight = false) => (
        <TableHead
            className={alignRight ? "text-right" : undefined}
            aria-sort={sortKey === key ? (sortAsc ? "ascending" : "descending") : "none"}
        >
            <button
                type="button"
                className={cn("inline-flex items-center gap-1 font-medium hover:text-foreground", sortKey === key && "text-foreground")}
                onClick={() => toggleSort(key)}
            >
                {label}
                {sortKey === key && (sortAsc ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />)}
            </button>
        </TableHead>
    );

    const rowActions = (record: InvoiceWithClient) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" aria-label={`${t("invoices.actions")}: ${record.invoice_number}`}>
                    {draftingInvoiceId === record.id ? <Loader2 className="animate-spin" /> : <EllipsisVertical />}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onClick={() => router.push(`/dashboard/invoices/${record.id}`)}>
                    <Eye />{t("invoices.view")}
                </DropdownMenuItem>
                {record.status === "draft" && (
                    <DropdownMenuItem onClick={() => router.push(`/dashboard/invoices/${record.id}/edit`)}>
                        <Pencil />{t("invoices.edit")}
                    </DropdownMenuItem>
                )}
                {record.status === "draft" && (
                    <DropdownMenuItem onClick={() => void handleStatusChange(record.id!, "sent")}>
                        <Send />{t("invoices.markSent")}
                    </DropdownMenuItem>
                )}
                {record.status === "sent" && (
                    <DropdownMenuItem onClick={() => invoiceSkonto(record) ? setPaymentTarget(record) : void handleStatusChange(record.id!, "paid")}>
                        <CheckCircle2 />{t("invoices.markPaid")}
                    </DropdownMenuItem>
                )}
                {record.status === "sent" && (
                    <DropdownMenuItem disabled={!record.client?.email} onClick={() => void handleDraftReminder(record)}>
                        <Bot />{t("invoices.aiReminder")}
                    </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push(`/dashboard/invoices/${record.id}/pdf`)}>
                    <FileDown />{t("invoices.downloadPdf")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => {
                    if (!record.id) return;
                    void downloadInvoiceWithFeedback({
                        invoiceId: record.id,
                        invoiceNumber: record.invoice_number,
                        format: "zugferd",
                        t,
                        onNavigate: (path) => router.push(path),
                    });
                }}>
                    <FileDown />{t("erechnung.downloadZUGFeRDBtn")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => {
                    if (!record.id) return;
                    void downloadInvoiceWithFeedback({
                        invoiceId: record.id,
                        invoiceNumber: record.invoice_number,
                        format: "xrechnung",
                        t,
                        onNavigate: (path) => router.push(path),
                    });
                }}>
                    <FileText />{t("erechnung.downloadXRechnungBtn")}
                </DropdownMenuItem>
                {canDeleteInvoice(record.status) && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => setDeleteTarget(record.id!)}>
                            <Trash2 />{t("invoices.delete")}
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );

    const isFirstLoad = loading && invoices.length === 0;
    const hasNoInvoices = !loading && invoices.length === 0;
    const filtersActive = statusFilter !== "all" || searchText.trim() !== "";

    return (
        <div className="flex flex-col gap-4">
            {/* Money overview; each tile filters the list */}
            {!hasNoInvoices && (
                <InvoiceSummaryTiles
                    summary={summary}
                    activeKey={statusFilter === "all" || statusFilter === "cancelled" ? null : statusFilter}
                    onSelect={applyFilter}
                />
            )}

            {hasNoInvoices ? (
                <Card>
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                        <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                            <FileText className="size-6 text-muted-foreground" />
                        </div>
                        <div>
                            <p className="font-semibold">{t("invoices.emptyTitle")}</p>
                            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{t("invoices.emptyText")}</p>
                        </div>
                        <Button type="button" onClick={() => router.push("/dashboard/invoices/create")}>
                            <Plus />
                            {t("invoices.new")}
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <>
                    {/* Toolbar */}
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-full sm:max-w-md sm:flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                placeholder={t("invoices.searchPlaceholder")}
                                value={searchText}
                                onChange={(e) => { setSearchText(e.target.value); setPage(1); }}
                                className="pl-9"
                                aria-label={t("invoices.searchPlaceholder")}
                            />
                        </div>
                        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as StatusFilter); setPage(1); }}>
                            <SelectTrigger className="min-w-0 flex-1 sm:w-44 sm:flex-none" aria-label={t("invoices.status")}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">{t("invoices.allStatuses")}</SelectItem>
                                <SelectItem value="draft">{t("status.draft")}</SelectItem>
                                <SelectItem value="sent">{t("status.sent")}</SelectItem>
                                <SelectItem value="overdue">{t("invoices.overdue")}</SelectItem>
                                <SelectItem value="paid">{t("status.paid")}</SelectItem>
                                <SelectItem value="cancelled">{t("status.cancelled")}</SelectItem>
                            </SelectContent>
                        </Select>
                        <div className="sm:ml-auto">
                            <Button type="button" onClick={() => router.push("/dashboard/invoices/create")}>
                                <Plus />
                                {t("invoices.new")}
                            </Button>
                        </div>
                    </div>

                    <Card className="gap-0 py-0">
                        {isFirstLoad ? (
                            <p className="py-10 text-center text-sm text-muted-foreground">
                                <Loader2 className="mr-2 inline size-4 animate-spin" />
                                {t("invoices.loading")}
                            </p>
                        ) : pageInvoices.length === 0 ? (
                            <div className="flex flex-col items-center gap-3 py-10 text-center">
                                <p className="text-sm text-muted-foreground">{t("invoices.noMatches")}</p>
                                {filtersActive && (
                                    <Button type="button" variant="outline" size="sm" onClick={() => { setStatusFilter("all"); setSearchText(""); setPage(1); }}>
                                        {t("invoices.resetFilters")}
                                    </Button>
                                )}
                            </div>
                        ) : (
                            <>
                                {/* Phones: one compact row per invoice instead of a wide table */}
                                <ul className="divide-y divide-border md:hidden">
                                    {pageInvoices.map((record) => {
                                        const hint = dueHint(record);
                                        return (
                                            <li key={record.id} className="flex items-start gap-1 py-3 pr-1 pl-4">
                                                <button
                                                    type="button"
                                                    className="flex min-w-0 flex-1 flex-col gap-1 text-left"
                                                    onClick={() => router.push(`/dashboard/invoices/${record.id}`)}
                                                >
                                                    <span className="flex items-center justify-between gap-3">
                                                        <span className="truncate font-medium">{record.client?.name || "—"}</span>
                                                        <span className="shrink-0 font-semibold tabular-nums">{money(record.total_gross)}</span>
                                                    </span>
                                                    <span className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                                                        <span className="truncate">{record.invoice_number} · {formatDateGerman(record.issue_date)}</span>
                                                        <InvoiceStatusBadge invoice={record} />
                                                    </span>
                                                    {(hint || (record.status === "sent" && record.due_date)) && (
                                                        <span className={cn("text-xs", hint && isInvoiceOverdue(record, today) ? "font-medium text-destructive" : "text-muted-foreground")}>
                                                            {hint ?? `${t("invoices.dueDate")} ${formatDateGerman(record.due_date!)}`}
                                                        </span>
                                                    )}
                                                </button>
                                                {rowActions(record)}
                                            </li>
                                        );
                                    })}
                                </ul>

                                <div className="hidden overflow-x-auto md:block">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                {sortHeader("invoice_number", t("invoices.number"))}
                                                <TableHead>{t("invoices.client")}</TableHead>
                                                {sortHeader("issue_date", t("invoices.date"))}
                                                {sortHeader("due_date", t("invoices.dueDate"))}
                                                {sortHeader("total_gross", t("invoices.amount"), true)}
                                                <TableHead>{t("invoices.status")}</TableHead>
                                                <TableHead className="w-[50px]"><span className="sr-only">{t("invoices.actions")}</span></TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {pageInvoices.map((record) => {
                                                const hint = dueHint(record);
                                                const overdue = isInvoiceOverdue(record, today);
                                                return (
                                                    <TableRow
                                                        key={record.id}
                                                        className="cursor-pointer"
                                                        onClick={() => router.push(`/dashboard/invoices/${record.id}`)}
                                                    >
                                                        <TableCell className="font-medium">{record.invoice_number}</TableCell>
                                                        <TableCell className="max-w-[280px] truncate">{record.client?.name || "—"}</TableCell>
                                                        <TableCell>{formatDateGerman(record.issue_date)}</TableCell>
                                                        <TableCell>
                                                            {record.due_date ? formatDateGerman(record.due_date) : "—"}
                                                            {hint && (
                                                                <span className={cn("block text-xs", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>{hint}</span>
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="text-right tabular-nums">{money(record.total_gross)}</TableCell>
                                                        <TableCell><InvoiceStatusBadge invoice={record} /></TableCell>
                                                        <TableCell onClick={(e) => e.stopPropagation()}>{rowActions(record)}</TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            </>
                        )}

                        {filteredInvoices.length > 10 && (
                            <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row">
                                <p className="text-sm text-muted-foreground">
                                    {t("invoices.pagination")
                                        .replace("{0}", String((safePage - 1) * pageSize + 1))
                                        .replace("{1}", String(Math.min(safePage * pageSize, filteredInvoices.length)))
                                        .replace("{2}", String(filteredInvoices.length))}
                                </p>
                                <div className="flex items-center gap-2">
                                    <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
                                        <SelectTrigger className="h-9 w-[76px]" aria-label={t("invoices.pageSize")}><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {[10, 20, 50].map((size) => (
                                                <SelectItem key={size} value={String(size)}>{size}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <Button type="button" variant="outline" size="icon" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label={t("invoices.previousPage")}>
                                        <ChevronLeft className="size-4" />
                                    </Button>
                                    <span className="text-sm tabular-nums">{safePage} / {pageCount}</span>
                                    <Button type="button" variant="outline" size="icon" disabled={safePage >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))} aria-label={t("invoices.nextPage")}>
                                        <ChevronRight className="size-4" />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </Card>
                </>
            )}

            {/* AI reminder dialog */}
            <Dialog open={reminderModalOpen} onOpenChange={setReminderModalOpen}>
                <DialogContent className="max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>{t("invoices.aiReminderTitle")}</DialogTitle>
                    </DialogHeader>
                    <div className="max-h-[60vh] overflow-y-auto text-sm whitespace-pre-wrap">{reminderDraft}</div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => void handleCopyReminderDraft()}>
                            <Copy />
                            {t("invoices.aiCopy")}
                        </Button>
                        <Button type="button" onClick={handleOpenReminderEmail} disabled={!selectedInvoice?.client?.email}>
                            <Mail />
                            {t("invoices.aiOpenEmail")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {paymentTarget && (
                <PaymentDialog
                    invoice={paymentTarget}
                    onConfirm={(payment) => handleStatusChange(paymentTarget.id!, "paid", payment)}
                    onClose={() => setPaymentTarget(null)}
                />
            )}

            {/* Delete confirmation */}
            <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t("invoices.deleteConfirm")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("invoices.deleteDesc")}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t("invoices.cancel")}</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => void confirmDelete()}>
                            {t("invoices.delete")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
