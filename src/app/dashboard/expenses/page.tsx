"use client";

import DecimalInput from "@/components/DecimalInput";
import { VAT_RATE_OPTIONS } from "@/lib/vatDefaults";

import { Suspense, useEffect, useState, useCallback } from "react";
import dayjs from "dayjs";
import { EllipsisVertical, Import, Loader2, Pencil, Plus, Receipt, ScanLine, Search, SearchX, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
    Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { useLanguage } from "@/contexts/LanguageContext";
import EmptyState from "@/components/dashboard/EmptyState";
import OpenOnNewParam from "@/components/dashboard/OpenOnNewParam";
import StatTile from "@/components/dashboard/StatTile";
import { formatDateGerman } from "@/lib/dateUtils";
import { useExpenseStore } from "@/store/expenseStore";
import { ocrExpenseReceipt, uploadExpenseReceipt } from "@/lib/expenseService";
import { formatCurrency } from "@/lib/currencyUtils";
import type { Expense, ExpenseCategory, ExpenseFormData } from "@/types";

const categoryBadgeClass: Record<ExpenseCategory, string> = {
    office: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    travel: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300",
    software: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
    hardware: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
    marketing: "bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300",
    consulting: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    utilities: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
    rent: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    insurance: "bg-lime-100 text-lime-700 dark:bg-lime-950 dark:text-lime-300",
    other: "bg-secondary text-secondary-foreground",
};

const DEFAULT_FORM: ExpenseFormData = {
    date: dayjs().format("YYYY-MM-DD"),
    vendor_name: "",
    description: "",
    amount_net: 0,
    vat_amount: 0,
    amount_gross: 0,
    vat_rate_percent: 19,
    category: "other",
    payment_method: "bank_transfer",
};

export default function ExpensesPage() {
    const { language, t } = useLanguage();
    const {
        expenses,
        loading,
        fetchExpenses,
        addExpense,
        editExpense,
        removeExpense,
    } = useExpenseStore();

    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<ExpenseFormData>(DEFAULT_FORM);
    const [saving, setSaving] = useState(false);
    const [ocrLoading, setOcrLoading] = useState(false);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [, setCreatedExpenseId] = useState<string | null>(
        null,
    );

    useEffect(() => {
        fetchExpenses();
    }, [fetchExpenses]);

    const openCreate = () => {
        setEditingId(null);
        setForm(DEFAULT_FORM);
        setPendingFile(null);
        setCreatedExpenseId(null);
        setModalOpen(true);
    };

    const handleImportEInvoice = () => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".xml,.pdf,application/xml,text/xml,application/pdf";
        input.onchange = async () => {
            const file = input.files?.[0];
            if (!file) return;
            try {
                const buffer = await file.arrayBuffer();
                const fileBase64 = btoa(
                    Array.from(new Uint8Array(buffer))
                        .map((byte) => String.fromCharCode(byte))
                        .join("")
                );
                const res = await fetch("/api/expenses/import-einvoice", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ fileBase64, filename: file.name }),
                });
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    toast.error(
                        err.error === "no_embedded_xml"
                            ? t("expenses.eInvoiceNoXml")
                            : t("expenses.eInvoiceUnsupported")
                    );
                    return;
                }
                const parsed = await res.json();
                setEditingId(null);
                setPendingFile(null);
                setCreatedExpenseId(null);
                setForm({
                    ...DEFAULT_FORM,
                    date: parsed.date || DEFAULT_FORM.date,
                    vendor_name: parsed.vendor_name || "",
                    description: parsed.invoice_number
                        ? `E-Rechnung ${parsed.invoice_number}`
                        : DEFAULT_FORM.description,
                    amount_net: parsed.amount_net ?? 0,
                    vat_amount: parsed.vat_amount ?? 0,
                    amount_gross: parsed.amount_gross ?? 0,
                    vat_rate_percent: parsed.vat_rate_percent ?? 19,
                });
                setModalOpen(true);
                toast.success(t("expenses.eInvoiceParsed"));
            } catch (error) {
                console.error("E-invoice import failed:", error);
                toast.error(t("expenses.eInvoiceUnsupported"));
            }
        };
        input.click();
    };

    const openEdit = (expense: Expense) => {
        setEditingId(expense.id!);
        setForm({
            date: expense.date,
            vendor_name: expense.vendor_name,
            description: expense.description || "",
            amount_net: expense.amount_net,
            vat_amount: expense.vat_amount,
            amount_gross: expense.amount_gross,
            vat_rate_percent: expense.vat_rate_percent,
            category: expense.category,
            payment_method: expense.payment_method,
        });
        setPendingFile(null);
        setCreatedExpenseId(expense.id!);
        setModalOpen(true);
    };

    const handleGrossChange = (gross: number | null) => {
        const g = gross ?? 0;
        const vatRate = form.vat_rate_percent;
        const net = g / (1 + vatRate / 100);
        const vat = g - net;
        setForm((prev) => ({
            ...prev,
            amount_gross: g,
            amount_net: Math.round(net * 100) / 100,
            vat_amount: Math.round(vat * 100) / 100,
        }));
    };

    const handleVatRateChange = (rate: number) => {
        const net = form.amount_net;
        const vat = (net * rate) / 100;
        const gross = net + vat;
        setForm((prev) => ({
            ...prev,
            vat_rate_percent: rate,
            vat_amount: Math.round(vat * 100) / 100,
            amount_gross: Math.round(gross * 100) / 100,
        }));
    };

    const handleOCR = useCallback(
        async (file: File) => {
            setOcrLoading(true);
            try {
                const arrayBuffer = await file.arrayBuffer();
                const base64 = Buffer.from(arrayBuffer).toString("base64");
                const result = await ocrExpenseReceipt(base64, file.type);

                setForm((prev) => ({
                    ...prev,
                    vendor_name: result.vendor_name || prev.vendor_name,
                    date: result.date || prev.date,
                    amount_gross: result.amount_gross ?? prev.amount_gross,
                    vat_rate_percent: result.vat_rate ?? prev.vat_rate_percent,
                    description: result.description || prev.description,
                }));
                toast.success(t("expenses.ocrSuccess"));
            } catch {
                toast.warning(t("expenses.ocrError"));
            } finally {
                setOcrLoading(false);
            }
        },
        [t],
    );

    const handleSave = async () => {
        if (!form.vendor_name || !form.date) {
            toast.error(t("expenses.fillRequired"));
            return;
        }
        setSaving(true);
        try {
            let expenseId = editingId;
            if (editingId) {
                await editExpense(editingId, form);
            } else {
                expenseId = await addExpense(form);
                setCreatedExpenseId(expenseId);
            }

            // Upload pending receipt if any
            if (pendingFile && expenseId) {
                try {
                    await uploadExpenseReceipt(expenseId, pendingFile);
                } catch {
                    toast.warning(t("expenses.receiptUploadError"));
                }
            }

            toast.success(
                editingId ? t("expenses.updated") : t("expenses.created"),
            );
            fetchExpenses(true);
            setModalOpen(false);
        } catch {
            toast.error(t("expenses.saveError"));
        } finally {
            setSaving(false);
        }
    };

    const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
    const confirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await removeExpense(deleteTarget);
            toast.success(t("expenses.deleted"));
        } catch {
            toast.error(t("expenses.deleteError"));
        } finally {
            setDeleteTarget(null);
        }
    };

    const currentMonthTotal = expenses
        .filter((e) => e.date?.startsWith(dayjs().format("YYYY-MM")))
        .reduce((sum, e) => sum + (e.amount_gross || 0), 0);

    const ytdTotal = expenses
        .filter((e) => e.date?.startsWith(dayjs().format("YYYY")))
        .reduce((sum, e) => sum + (e.amount_gross || 0), 0);

    const vatOptions = VAT_RATE_OPTIONS;

    const categoryOptions = (
        [
            "office",
            "travel",
            "software",
            "hardware",
            "marketing",
            "consulting",
            "utilities",
            "rent",
            "insurance",
            "other",
        ] as ExpenseCategory[]
    ).map((c) => ({ value: c, label: t(`expenses.category.${c}`) || c }));

    const paymentMethodOptions = [
        {
            value: "bank_transfer",
            label: t("expenses.paymentMethod.bank_transfer") || "Überweisung",
        },
        { value: "cash", label: t("expenses.paymentMethod.cash") || "Bar" },
        {
            value: "credit_card",
            label: t("expenses.paymentMethod.credit_card") || "Kreditkarte",
        },
        {
            value: "paypal",
            label: t("expenses.paymentMethod.paypal") || "PayPal",
        },
        {
            value: "other",
            label: t("expenses.paymentMethod.other") || "Sonstiges",
        },
    ];

    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const sortedExpenses = [...expenses]
        .filter((e) => !query || e.vendor_name?.toLowerCase().includes(query) || e.description?.toLowerCase().includes(query))
        .sort((a, b) => b.date.localeCompare(a.date));
    const pageSize = 20;
    const pageCount = Math.max(1, Math.ceil(sortedExpenses.length / pageSize));
    const [page, setPage] = useState(1);
    const safePage = Math.min(page, pageCount);
    const pageExpenses = sortedExpenses.slice((safePage - 1) * pageSize, safePage * pageSize);

    const stats = [
        { label: t("expenses.monthTotal"), value: formatCurrency(currentMonthTotal, language) },
        { label: t("expenses.ytdTotal"), value: formatCurrency(ytdTotal, language) },
        { label: t("expenses.count"), value: String(expenses.length) },
    ];

    const categoryBadge = (record: Expense) => (
        <Badge className={categoryBadgeClass[record.category]}>
            {t(`expenses.category.${record.category}`) || record.category}
        </Badge>
    );

    const rowActions = (record: Expense) => (
        <div className="flex shrink-0 justify-end" onClick={(event) => event.stopPropagation()}>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button type="button" variant="ghost" size="icon" aria-label={`${language === "de" ? "Aktionen" : "Actions"}: ${record.vendor_name}`}>
                        <EllipsisVertical />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={() => openEdit(record)}>
                        <Pencil />{t("expenses.editTitle")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleteTarget(record.id!)}>
                        <Trash2 />{t("expenses.delete")}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );

    // A brand-new list shows only the empty state: no rows of zeros, no search over nothing.
    const hasNoExpenses = !loading && expenses.length === 0;

    return (
        <div className="flex flex-col gap-4">
            <Suspense fallback={null}><OpenOnNewParam onOpen={openCreate} /></Suspense>
            {!hasNoExpenses && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                {stats.map((stat, index) => (
                    <StatTile
                        key={stat.label}
                        label={stat.label}
                        value={stat.value}
                        className={index === stats.length - 1 ? "col-span-2 sm:col-span-1" : undefined}
                    />
                ))}
            </div>
            )}

            {!hasNoExpenses && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative w-full sm:max-w-md">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        placeholder={t("expenses.search")}
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                        className="pl-9"
                        aria-label={t("expenses.search")}
                    />
                </div>
                <div className="flex flex-wrap gap-2 max-sm:*:flex-1 sm:ml-auto">
                    <Button type="button" variant="outline" onClick={handleImportEInvoice}>
                        <Import />
                        {t("expenses.importEInvoice")}
                    </Button>
                    <Button type="button" onClick={openCreate}>
                        <Plus />
                        {t("expenses.new")}
                    </Button>
                </div>
            </div>
            )}

            <Card className="gap-0 py-0">
                {loading && pageExpenses.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                        <Loader2 className="mr-2 inline size-4 animate-spin" />…
                    </p>
                ) : pageExpenses.length === 0 ? (
                    expenses.length === 0 ? (
                        <EmptyState icon={Receipt} title={t("expenses.emptyTitle")} text={t("expenses.emptyText")}>
                            <Button type="button" onClick={openCreate}>
                                <Plus />
                                {t("expenses.new")}
                            </Button>
                            <Button type="button" variant="outline" onClick={handleImportEInvoice}>
                                <Import />
                                {t("expenses.importEInvoice")}
                            </Button>
                        </EmptyState>
                    ) : (
                        <EmptyState icon={SearchX} title={t("empty.noMatches")}>
                            <Button type="button" variant="outline" onClick={() => { setSearch(""); setPage(1); }}>{t("empty.resetSearch")}</Button>
                        </EmptyState>
                    )
                ) : (
                    <>
                        {/* Phones: one compact row per expense instead of a wide table */}
                        <ul className="divide-y divide-border md:hidden">
                            {pageExpenses.map((record) => (
                                <li key={record.id} className="flex items-start gap-1 py-3 pr-1 pl-4">
                                    <button type="button" className="flex min-w-0 flex-1 flex-col gap-1 text-left" onClick={() => openEdit(record)}>
                                        <span className="flex items-center justify-between gap-3">
                                            <span className="truncate font-medium">{record.vendor_name}</span>
                                            <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(record.amount_gross, language)}</span>
                                        </span>
                                        <span className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                                            <span className="truncate">{formatDateGerman(record.date)}{record.description ? ` · ${record.description}` : ""}</span>
                                            {categoryBadge(record)}
                                        </span>
                                    </button>
                                    {rowActions(record)}
                                </li>
                            ))}
                        </ul>

                        <div className="hidden md:block">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t("expenses.date")}</TableHead>
                                        <TableHead>{t("expenses.vendor")}</TableHead>
                                        <TableHead>{t("expenses.description")}</TableHead>
                                        <TableHead>{t("expenses.category")}</TableHead>
                                        <TableHead className="text-right">{t("expenses.gross")}</TableHead>
                                        <TableHead className="text-right">{t("expenses.vat")}</TableHead>
                                        <TableHead className="w-0"><span className="sr-only">{t("expenses.actions")}</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {pageExpenses.map((record) => (
                                        <TableRow key={record.id} className="cursor-pointer" onClick={() => openEdit(record)}>
                                            <TableCell>{formatDateGerman(record.date)}</TableCell>
                                            <TableCell className="max-w-[240px] truncate font-medium">{record.vendor_name}</TableCell>
                                            <TableCell className="max-w-[280px] truncate text-muted-foreground">{record.description || "—"}</TableCell>
                                            <TableCell>{categoryBadge(record)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(record.amount_gross, language)}</TableCell>
                                            <TableCell className="text-right text-muted-foreground tabular-nums">{formatCurrency(record.vat_amount, language)}</TableCell>
                                            <TableCell>{rowActions(record)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </>
                )}
                {pageCount > 1 && (
                    <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
                        <Button type="button" variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage((pg) => Math.max(1, pg - 1))}>‹</Button>
                        <span className="text-sm">{safePage} / {pageCount}</span>
                        <Button type="button" variant="outline" size="sm" disabled={safePage >= pageCount} onClick={() => setPage((pg) => Math.min(pageCount, pg + 1))}>›</Button>
                    </div>
                )}
            </Card>

            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[640px]">
                    <DialogHeader>
                        <DialogTitle>{editingId ? t("expenses.editTitle") : t("expenses.newTitle")}</DialogTitle>
                    </DialogHeader>

                    {/* Receipt upload / OCR */}
                    <div className="flex flex-col gap-1.5">
                        <label
                            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input px-4 py-6 text-center transition-colors hover:bg-accent/50"
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                                e.preventDefault();
                                const file = e.dataTransfer.files?.[0];
                                if (file) {
                                    setPendingFile(file);
                                    void handleOCR(file);
                                }
                            }}
                        >
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
                                className="hidden"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        setPendingFile(file);
                                        void handleOCR(file);
                                    }
                                    e.target.value = "";
                                }}
                            />
                            {ocrLoading ? <ScanLine className="size-6 animate-pulse text-primary" /> : <Upload className="size-6 text-muted-foreground" />}
                            <span className="text-sm text-muted-foreground">{t("expenses.uploadHint")}</span>
                        </label>
                        {pendingFile && <p className="text-xs text-muted-foreground">{pendingFile.name}</p>}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-1.5">
                            <Label>{t("expenses.date")} *</Label>
                            <DatePicker
                                value={form.date ? dayjs(form.date) : null}
                                onChange={(d) =>
                                    setForm((prev) => ({
                                        ...prev,
                                        date: d ? d.format("YYYY-MM-DD") : "",
                                    }))
                                }
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="expense-vendor">{t("expenses.vendor")} *</Label>
                            <Input
                                id="expense-vendor"
                                value={form.vendor_name}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, vendor_name: e.target.value }))
                                }
                            />
                        </div>
                        <div className="flex flex-col gap-1.5 sm:col-span-2">
                            <Label htmlFor="expense-desc">{t("expenses.description")}</Label>
                            <Input
                                id="expense-desc"
                                value={form.description}
                                onChange={(e) =>
                                    setForm((prev) => ({ ...prev, description: e.target.value }))
                                }
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="expense-gross">{t("expenses.gross")} (€)</Label>
                            <DecimalInput
                                id="expense-gross"
                                value={form.amount_gross}
                                min={0}
                                step={0.01}
                                style={{ width: "100%" }}
                                onChange={handleGrossChange}
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label>{t("expenses.vatRate")}</Label>
                            <Select value={String(form.vat_rate_percent)} onValueChange={(v) => handleVatRateChange(Number(v))}>
                                <SelectTrigger className="w-full" aria-label={t("expenses.vatRate")}><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {vatOptions.map((o) => (
                                        <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label>{t("expenses.category")}</Label>
                            <Select
                                value={form.category}
                                onValueChange={(v) => setForm((prev) => ({ ...prev, category: v as ExpenseCategory }))}
                            >
                                <SelectTrigger className="w-full" aria-label={t("expenses.category")}><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {categoryOptions.map((o) => (
                                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label>{t("expenses.paymentMethod")}</Label>
                            <Select
                                value={form.payment_method}
                                onValueChange={(v) => setForm((prev) => ({ ...prev, payment_method: v as ExpenseFormData["payment_method"] }))}
                            >
                                <SelectTrigger className="w-full" aria-label={t("expenses.paymentMethod")}><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {paymentMethodOptions.map((o) => (
                                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                            {t("expenses.cancel")}
                        </Button>
                        <Button type="button" disabled={saving} onClick={() => void handleSave()}>
                            {saving && <Loader2 className="animate-spin" />}
                            {t("expenses.save")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t("expenses.deleteConfirm")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("expenses.deleteDesc")}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t("expenses.cancel")}</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => void confirmDelete()}>
                            {t("expenses.delete")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
