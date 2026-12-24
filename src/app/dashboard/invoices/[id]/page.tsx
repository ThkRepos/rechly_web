"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import {
    ArrowLeft, Bot, CheckCircle2, ChevronDown, Copy, Download, Ellipsis, FileDown, FileText, Link2, Link2Off,
    Loader2, Mail, Pencil, Printer, QrCode, RefreshCw, RotateCcw, Save, Send, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub,
    DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
    getInvoiceById,
    updateInvoiceStatus,
    deleteInvoice,
} from "@/lib/invoiceService";
import { createInvoiceTemplate } from "@/lib/invoiceTemplateService";
import { getCompanyInfo } from "@/lib/companyService";
import DunningCard from "@/components/DunningCard";
import GtbDeliveryCard from "@/components/gtb/GtbDeliveryCard";
import { PaymentDialog } from "@/components/dashboard/PaymentDialog";
import InvoiceStatusBadge from "@/components/dashboard/InvoiceStatusBadge";
import { daysOverdue, canChangeInvoiceStatus, canDeleteInvoice } from "@/lib/invoiceStatus";
import { hasZeroVatLine } from "@/lib/eRechnung/zeroVat";
import { ComplianceReportCard } from "@/components/dashboard/ComplianceReportCard";
import MissingCompanyHint from "@/components/dashboard/MissingCompanyHint";
import { runInvoiceAssistant } from "@/lib/aiService";
import { displayUnitPrice, documentLineTotal, documentRounding, formatCurrency, normalizePriceMode, formatQuantity } from "@/lib/currencyUtils";
import { formatDateGerman } from "@/lib/dateUtils";
import { formatServicePeriod } from "@/lib/invoiceForm";
import { ApiError } from "@/lib/apiClient";
import { invoiceSkonto, paymentFields, receivedAmount, skontoSentence, type PaymentInput } from "@/lib/skonto";
import { useLanguage } from "@/contexts/LanguageContext";
import QRCode from "qrcode";
import { cn } from "@/lib/utils";
import { buildGirocodePayload } from "@/lib/girocode";
import { formatIban } from "@/lib/iban";
import { downloadInvoiceWithFeedback } from "@/components/dashboard/eInvoiceDownloadModal";
import type { EInvoiceFormat } from "@/lib/eRechnung/downloadClient";
import type { InvoiceWithDetails, UserCompany } from "@/types";

export default function InvoiceDetailPage() {
    const router = useRouter();
    const params = useParams();
    const invoiceId = params.id as string;
    const { language, t } = useLanguage();

    const [loading, setLoading] = useState(true);
    const [invoice, setInvoice] = useState<InvoiceWithDetails | null>(null);
    const [company, setCompany] = useState<UserCompany | null>(null);
    const [girocodeUrl, setGirocodeUrl] = useState<string | null>(null);
    const [draftingReminder, setDraftingReminder] = useState(false);
    const [reminderDraft, setReminderDraft] = useState("");
    const [reminderModalOpen, setReminderModalOpen] = useState(false);
    const [shareLoading, setShareLoading] = useState(false);
    const [templateModalOpen, setTemplateModalOpen] = useState(false);
    const [templateName, setTemplateName] = useState("");
    const [templateSaving, setTemplateSaving] = useState(false);
    const [downloadingFormat, setDownloadingFormat] =
        useState<EInvoiceFormat | null>(null);

    const handleDownloadEInvoice = async (format: EInvoiceFormat) => {
        if (!invoice?.id) return;
        setDownloadingFormat(format);
        try {
            await downloadInvoiceWithFeedback({
                invoiceId: invoice.id,
                invoiceNumber: invoice.invoice_number,
                format,
                t,
                onNavigate: (path) => router.push(path),
            });
        } finally {
            setDownloadingFormat(null);
        }
    };

    const handleSaveAsTemplate = async () => {
        if (!invoice) return;
        const name = templateName.trim();
        if (!name) {
            toast.warning(t("invoiceCreate.templateNameRequired"));
            return;
        }
        setTemplateSaving(true);
        try {
            await createInvoiceTemplate({
                name: name.slice(0, 120),
                payload: {
                    ...(invoice.client_id ? { clientId: invoice.client_id } : {}),
                    ...(invoice.notes?.trim() ? { notes: invoice.notes.trim() } : {}),
                    ...(invoice.payment_terms?.trim() ? { paymentTerms: invoice.payment_terms.trim() } : {}),
                    ...(invoice.skonto_percent && invoice.skonto_days
                        ? { skontoPercent: invoice.skonto_percent, skontoDays: invoice.skonto_days }
                        : {}),
                    ...(invoice.delivery_date_start ? { deliveryDateStart: invoice.delivery_date_start } : {}),
                    ...(invoice.delivery_date_end ? { deliveryDateEnd: invoice.delivery_date_end } : {}),
                    items: invoice.items.map((item) => ({
                        description: item.description,
                        quantity: item.quantity,
                        unitOfMeasure: item.unit_of_measure,
                        price: item.price,
                        taxRatePercent: item.tax_rate_percent,
                        discount: item.discount_percent,
                        ...(item.product_id ? { productId: item.product_id } : {}),
                        ...(item.service_date_start ? { serviceDateStart: item.service_date_start } : {}),
                        ...(item.service_date_end ? { serviceDateEnd: item.service_date_end } : {}),
                    })),
                },
            });
            setTemplateModalOpen(false);
            setTemplateName("");
            toast.success(t("invoiceCreate.templateSaved"));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t("invoiceCreate.createError"));
        } finally {
            setTemplateSaving(false);
        }
    };

    useEffect(() => {
        if (invoiceId) {
            loadInvoice();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invoiceId]);

    const loadInvoice = async () => {
        try {
            setLoading(true);
            const [data, companyData] = await Promise.all([
                getInvoiceById(invoiceId),
                getCompanyInfo(),
            ]);
            setInvoice(data);
            setCompany(companyData);

            if (
                data &&
                companyData?.bank_iban &&
                !data.correction_type &&
                data.total_gross > 0
            ) {
                const refPrefix = language === "en" ? "Invoice" : "Rechnung";
                const payload = buildGirocodePayload({
                    name: companyData.name,
                    iban: companyData.bank_iban,
                    bic: companyData.bank_bic,
                    amount: data.total_gross,
                    reference: `${refPrefix} ${data.invoice_number}`,
                });
                if (payload) {
                    try {
                        const url = await QRCode.toDataURL(payload, {
                            errorCorrectionLevel: "M",
                            margin: 1,
                            width: 200,
                        });
                        setGirocodeUrl(url);
                    } catch (err) {
                        console.error("GiroCode error:", err);
                        setGirocodeUrl(null);
                    }
                } else {
                    setGirocodeUrl(null);
                }
            } else {
                setGirocodeUrl(null);
            }
        } catch (error) {
            console.error("Error loading invoice:", error);
            toast.error(t("invoiceDetail.notFound"));
            router.push("/dashboard/invoices");
        } finally {
            setLoading(false);
        }
    };

    const handleDraftReminder = async () => {
        if (!invoice) {
            return;
        }

        setDraftingReminder(true);
        try {
            const result = await runInvoiceAssistant({
                action: "payment_reminder",
                companyName: company?.name,
                clientName: invoice.client?.name,
                clientEmail: invoice.client?.email,
                invoiceNumber: invoice.invoice_number,
                issueDate: invoice.issue_date,
                dueDate: invoice.due_date,
                totalGross: invoice.total_gross,
                currency: "EUR",
                notes: invoice.notes,
                paymentTerms: invoice.payment_terms,
                lineItems: invoice.items.map((item) => ({
                    description: item.description,
                    quantity: item.quantity,
                    unit_of_measure: item.unit_of_measure,
                    price: item.price,
                })),
            });
            setReminderDraft(result.content);
            setReminderModalOpen(true);
            toast.success(t("invoiceDetail.reminderCreated"));
        } catch (error) {
            console.error("Error drafting payment reminder:", error);
            toast.error(
                error instanceof Error
                    ? error.message
                    : t("invoiceDetail.reminderError"),
            );
        } finally {
            setDraftingReminder(false);
        }
    };

    const handleShareInvoice = async () => {
        if (!invoice?.id) return;
        setShareLoading(true);
        try {
            const res = await fetch(`/api/invoices/${invoice.id}/share`, { method: "POST" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Share failed");
            await navigator.clipboard.writeText(data.url);
            setInvoice({ ...invoice, share_token: data.token });
            toast.success(
                language === "de"
                    ? "Link kopiert: Kunde kann Rechnung ansehen und per GiroCode zahlen."
                    : "Link copied: your client can view the invoice and pay via GiroCode.",
            );
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Share failed");
        } finally {
            setShareLoading(false);
        }
    };

    const handleRevokeShare = async () => {
        if (!invoice?.id) return;
        setShareLoading(true);
        try {
            await fetch(`/api/invoices/${invoice.id}/share`, { method: "DELETE" });
            setInvoice({ ...invoice, share_token: undefined });
            toast.success(language === "de" ? "Öffentlicher Link deaktiviert." : "Public link disabled.");
        } catch {
            toast.error("Revoke failed");
        } finally {
            setShareLoading(false);
        }
    };

    const copyReminderDraft = async () => {
        try {
            await navigator.clipboard.writeText(reminderDraft);
            toast.success(t("invoiceDetail.draftCopied"));
        } catch (error) {
            console.error("Error copying reminder draft:", error);
            toast.error(t("invoiceDetail.copyFailed"));
        }
    };

    const openReminderAsEmail = () => {
        if (!invoice?.client?.email || !reminderDraft) {
            toast.warning(t("invoiceDetail.noEmailOrDraft"));
            return;
        }

        const lines = reminderDraft.split("\n");
        const subjectLine = lines.find((line) =>
            line.toLowerCase().startsWith("betreff:"),
        );
        const subject = subjectLine
            ? subjectLine.replace(/^Betreff:\s*/i, "").trim()
            : `${t("invoiceDetail.reminderSubject")} ${invoice.invoice_number}`;
        const body = reminderDraft.replace(/^Betreff:\s*.*$/im, "").trim();

        window.open(
            `mailto:${invoice.client.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
            "_blank",
        );
    };

    // § 19 UStG: warn before a draft is issued that would cross the 100.000 € cap.
    const [limitWarning, setLimitWarning] = useState<{
        status: "sent" | "paid";
        year: number;
        after: number;
        alreadyExceeded: boolean;
    } | null>(null);

    const [paymentOpen, setPaymentOpen] = useState(false);

    const handleStatusChange = async (
        newStatus: "draft" | "sent" | "paid" | "cancelled",
        confirmed = false,
        payment?: PaymentInput,
    ): Promise<boolean> => {
        if (!invoice || !invoice.id) return false;

        if (!confirmed && invoice.status === "draft" && (newStatus === "sent" || newStatus === "paid") && company?.is_small_business) {
            try {
                const res = await fetch(`/api/reports/kleinunternehmer?invoiceId=${encodeURIComponent(invoice.id)}`, { credentials: "same-origin" });
                const report = res.ok ? await res.json() : null;
                const crossing = report?.crossing as { crosses: boolean; alreadyExceeded: boolean; after: number; year: number } | undefined;
                if (crossing && (crossing.crosses || crossing.alreadyExceeded)) {
                    setLimitWarning({ status: newStatus, year: crossing.year, after: crossing.after, alreadyExceeded: crossing.alreadyExceeded });
                    return false;
                }
            } catch {
                // The check is a warning only; a failed check must not block the status change.
            }
        }

        // With a Skonto the amount that arrived is not known: ask for it.
        if (newStatus === "paid" && !payment && invoiceSkonto(invoice)) {
            setPaymentOpen(true);
            return false;
        }

        try {
            const { paid_at } = await updateInvoiceStatus(invoice.id, newStatus, payment);
            setInvoice({ ...invoice, status: newStatus, ...paymentFields(invoice, newStatus, { ...payment, paid_at }) });
            toast.success(t("invoiceDetail.statusUpdated"));
            return true;
        } catch (error) {
            console.error("Error updating status:", error);
            toast.error(error instanceof ApiError && error.status === 400 ? error.message : t("invoiceDetail.statusError"));
            return false;
        }
    };

    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const handleDelete = () => setDeleteConfirmOpen(true);
    const confirmDelete = async () => {
        try {
            await deleteInvoice(invoiceId);
            toast.success(t("invoiceDetail.deleted"));
            router.push("/dashboard/invoices");
        } catch (error) {
            console.error("Error deleting invoice:", error);
            toast.error(t("invoiceDetail.deleteError"));
        } finally {
            setDeleteConfirmOpen(false);
        }
    };

    const [correctionLoading, setCorrectionLoading] = useState(false);
    const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
    const [correctionType, setCorrectionType] = useState<
        "credit_note" | "correction"
    >("credit_note");

    const handleCreateCorrection = async () => {
        setCorrectionLoading(true);
        try {
            const res = await fetch(`/api/invoices/${invoiceId}/correction`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type: correctionType }),
            });
            if (!res.ok) throw new Error("Failed");
            const data = await res.json();
            toast.success(t("invoiceDetail.correctionCreated"));
            setCorrectionModalOpen(false);
            router.push(`/dashboard/invoices/${data.invoiceId}`);
        } catch {
            toast.error(t("invoiceDetail.correctionError"));
        } finally {
            setCorrectionLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <Loader2 className="size-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!invoice) {
        return (
            <Card>
                <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                    <p className="font-medium">{t("invoiceDetail.notFound")}</p>
                    <p className="text-sm text-muted-foreground">{t("invoiceDetail.notFoundText")}</p>
                    <Button variant="outline" onClick={() => router.push("/dashboard/invoices")}>{t("invoiceDetail.backToList")}</Button>
                </CardContent>
            </Card>
        );
    }

    const overdueDays = daysOverdue(invoice);
    const skonto = invoiceSkonto(invoice);
    const skontoText = skontoSentence(invoice, language);
    const openPdf = () => router.push(`/dashboard/invoices/${invoice.id}/pdf`);
    const sendByEmail = () => {
        if (invoice.client?.email) {
            window.open(
                `mailto:${invoice.client.email}?subject=${t("invoiceDetail.invoiceSubject")} ${invoice.invoice_number}`,
                "_blank",
            );
        } else {
            toast.warning(t("invoiceDetail.noEmail"));
        }
    };
    const clientAddress = invoice.client
        ? [invoice.client.address_line1, [invoice.client.postal_code, invoice.client.city].filter(Boolean).join(" ")].filter(Boolean).join("\n")
        : "";

    const CopyValue = ({ value, display, strong = false }: { value: string; display?: string; strong?: boolean }) => (
        <span className="inline-flex items-center gap-1">
            <span className={strong ? "font-semibold" : undefined}>{display ?? value}</span>
            <button type="button" className="inline-flex text-muted-foreground hover:text-foreground" aria-label={language === "en" ? "Copy" : "Kopieren"}
                onClick={() => {
                    navigator.clipboard.writeText(value).then(
                        () => toast.success(language === "en" ? "Copied" : "Kopiert"),
                        () => undefined,
                    );
                }}>
                <Copy className="size-3.5" />
            </button>
        </span>
    );

    const detailRows: Array<{ label: string; value: React.ReactNode }> = [
        { label: t("invoiceDetail.invoiceNumber"), value: <span className="font-semibold">{invoice.invoice_number}</span> },
        { label: t("invoiceDetail.invoiceDate"), value: formatDateGerman(invoice.issue_date) },
        { label: t("invoiceDetail.dueDate"), value: invoice.due_date ? formatDateGerman(invoice.due_date) : "-" },
        ...((invoice.delivery_date_start || invoice.delivery_date_end || invoice.delivery_date)
            ? [{ label: t("invoiceDetail.servicePeriod"), value: formatServicePeriod(invoice.delivery_date_start, invoice.delivery_date_end, invoice.delivery_date) }]
            : []),
        ...(invoice.purchase_order_ref?.trim()
            ? [{ label: t("invoiceDetail.purchaseOrderRef"), value: invoice.purchase_order_ref.trim() }]
            : []),
        ...(invoice.paid_at ? [{ label: t("skonto.paidOn"), value: formatDateGerman(invoice.paid_at) }] : []),
        { label: t("invoiceDetail.currency"), value: "EUR" },
    ];

    return (
        <div className="flex flex-col gap-6">
            {/* Header: one main action for the current status, everything else in two menus */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <Button type="button" variant="ghost" size="icon" aria-label={t("invoiceDetail.back")} onClick={() => router.push("/dashboard/invoices")}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-xl font-semibold">{invoice.invoice_number}</h2>
                    <InvoiceStatusBadge invoice={invoice} />
                    {overdueDays > 0 && (
                        <span className="text-sm font-medium text-destructive">
                            {(overdueDays === 1 ? t("invoices.dayOverdue") : t("invoices.daysOverdue")).replace("{0}", String(overdueDays))}
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    {invoice.status === "draft" && (
                        <>
                            <Button type="button" onClick={() => void handleStatusChange("sent")}>
                                <Send />
                                {t("invoices.markSent")}
                            </Button>
                            <Button type="button" variant="outline" onClick={() => router.push(`/dashboard/invoices/${invoice.id}/edit`)}>
                                <Pencil />
                                {t("invoices.edit")}
                            </Button>
                        </>
                    )}
                    {invoice.status === "sent" && (
                        <Button type="button" onClick={() => void handleStatusChange("paid")}>
                            <CheckCircle2 />
                            {t("invoices.markPaid")}
                        </Button>
                    )}

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button type="button" variant={invoice.status === "paid" || invoice.status === "cancelled" ? "default" : "outline"}>
                                {downloadingFormat ? <Loader2 className="animate-spin" /> : <FileDown />}
                                {t("invoiceDetail.documents")}
                                <ChevronDown />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-60">
                            <DropdownMenuItem onClick={openPdf}><FileDown />{t("invoiceDetail.viewPdf")}</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => router.push(`/dashboard/invoices/${invoice.id}/pdf?print=true`)}>
                                <Printer />{t("invoiceDetail.print")}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem disabled={downloadingFormat === "zugferd"} title={t("erechnung.zugferdTooltip")}
                                onClick={() => void handleDownloadEInvoice("zugferd")}>
                                <FileDown />{t("erechnung.downloadZUGFeRDBtn")}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={downloadingFormat === "xrechnung"} title={t("erechnung.xrechnungTooltip")}
                                onClick={() => void handleDownloadEInvoice("xrechnung")}>
                                <FileText />{t("erechnung.downloadXRechnungBtn")}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button type="button" variant="outline" disabled={shareLoading || draftingReminder}>
                                {shareLoading || draftingReminder ? <Loader2 className="animate-spin" /> : <Ellipsis />}
                                {t("invoiceDetail.more")}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-64">
                            <DropdownMenuItem onClick={sendByEmail}><Mail />{t("invoiceDetail.sendEmail")}</DropdownMenuItem>
                            {invoice.status === "sent" && (
                                <DropdownMenuItem onClick={() => void handleDraftReminder()}>
                                    <Bot />{t("invoiceDetail.aiReminder")}
                                </DropdownMenuItem>
                            )}
                            {invoice.status !== "draft" && invoice.status !== "cancelled" && (
                                invoice.share_token ? (
                                    <DropdownMenuItem onClick={() => void handleRevokeShare()}>
                                        <Link2Off />{t("invoiceDetail.disableLink")}
                                    </DropdownMenuItem>
                                ) : (
                                    <DropdownMenuItem onClick={() => void handleShareInvoice()}>
                                        <Link2 />{t("invoiceDetail.shareLink")}
                                    </DropdownMenuItem>
                                )
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => router.push(`/dashboard/invoices/create?duplicate=${invoice.id}`)}>
                                <Copy />{t("invoiceDetail.duplicateInvoice")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setTemplateName(invoice.invoice_number); setTemplateModalOpen(true); }}>
                                <Save />{t("invoiceDetail.saveAsTemplate")}
                            </DropdownMenuItem>
                            {invoice.status !== "draft" && (
                                <DropdownMenuItem onClick={() => setCorrectionModalOpen(true)}>
                                    <RotateCcw />{t("invoiceDetail.cancelCorrection")}
                                </DropdownMenuItem>
                            )}
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger><RefreshCw />{t("invoiceDetail.changeStatus")}</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent>
                                    <DropdownMenuItem disabled={invoice.status === "draft" || !canChangeInvoiceStatus(invoice.status, "draft")} onClick={() => void handleStatusChange("draft")}>{t("invoiceDetail.markDraft")}</DropdownMenuItem>
                                    <DropdownMenuItem disabled={invoice.status === "sent" || !canChangeInvoiceStatus(invoice.status, "sent")} onClick={() => void handleStatusChange("sent")}>{t("invoiceDetail.markSent")}</DropdownMenuItem>
                                    <DropdownMenuItem disabled={invoice.status === "paid" || !canChangeInvoiceStatus(invoice.status, "paid")} onClick={() => void handleStatusChange("paid")}>{t("invoiceDetail.markPaid")}</DropdownMenuItem>
                                    <DropdownMenuItem disabled={invoice.status === "cancelled" || !canChangeInvoiceStatus(invoice.status, "cancelled")} onClick={() => void handleStatusChange("cancelled")}>{t("invoiceDetail.markCancelled")}</DropdownMenuItem>
                                    {invoice.status !== "draft" && (
                                        <p className="max-w-56 px-2 py-1.5 text-xs text-muted-foreground">{t("invoiceDetail.statusLockedHint")}</p>
                                    )}
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                            {canDeleteInvoice(invoice.status) && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem variant="destructive" onClick={handleDelete}>
                                        <Trash2 />{t("invoiceDetail.delete")}
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* A new user can get here before the settings: say that the sender is still empty */}
            {!company?.name?.trim() && <MissingCompanyHint />}

            {/* Overdue invoices and their reminder history come first */}
            <DunningCard invoice={invoice} company={company} />

            {(invoice.status === "sent" || invoice.status === "paid") && <GtbDeliveryCard invoiceId={invoiceId} />}

            {/* Wide screens: the document on the left, payment and checks in a rail on the right */}
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="flex min-w-0 flex-col gap-6">
            {/* Invoice Info */}
            <Card>
                <CardContent className="flex flex-wrap gap-8">
                    <div className="min-w-[250px] flex-1">
                        <p className="text-sm text-muted-foreground">{t("invoiceDetail.recipient")}</p>
                        <h3 className="mt-2 text-base font-semibold">
                            {invoice.client?.name || t("invoiceDetail.unknownClient")}
                        </h3>
                        <p className="text-sm whitespace-pre-line">{clientAddress}</p>
                        {invoice.client?.email && (
                            <p className="mt-1 text-sm text-muted-foreground">{invoice.client.email}</p>
                        )}
                    </div>
                    <div className="min-w-[250px] flex-1">
                        <dl className="flex flex-col">
                            {detailRows.map((row) => (
                                <div key={row.label} className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm last:border-0">
                                    <dt className="text-muted-foreground">{row.label}</dt>
                                    <dd>{row.value}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </CardContent>
            </Card>

            {/* Line Items */}
            <Card>
                <CardHeader><CardTitle>{t("invoiceDetail.positions")}</CardTitle></CardHeader>
                <CardContent className="flex flex-col gap-4">
                    {/* Phones: one block per position instead of a six-column table */}
                    <ul className="flex flex-col divide-y divide-border md:hidden">
                        {(invoice.items || []).length === 0 ? (
                            <li className="py-6 text-center text-sm text-muted-foreground">{t("invoiceDetail.noPositions")}</li>
                        ) : (
                            (invoice.items || []).map((item) => (
                                <li key={item.id} className="flex flex-col gap-1 py-3 first:pt-0">
                                    <span className="flex items-start justify-between gap-3">
                                        <span className="min-w-0 break-words">{item.description}</span>
                                        <span className="shrink-0 font-medium tabular-nums">{formatCurrency(documentLineTotal(item, invoice.price_mode, documentRounding(invoice.items ?? [], invoice, invoice.price_mode)))}</span>
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {formatQuantity(item.quantity)} {item.unit_of_measure} × {formatCurrency(displayUnitPrice(item.price, item.tax_rate_percent, normalizePriceMode(invoice.price_mode)))}
                                        {" · "}{t("invoiceDetail.vat")} {item.tax_rate_percent} %
                                    </span>
                                    {formatServicePeriod(item.service_date_start, item.service_date_end) && (
                                        <span className="text-xs text-muted-foreground">
                                            {t("invoiceDetail.servicePeriod")}: {formatServicePeriod(item.service_date_start, item.service_date_end)}
                                        </span>
                                    )}
                                </li>
                            ))
                        )}
                    </ul>

                    <div className="hidden overflow-x-auto md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t("invoiceDetail.description")}</TableHead>
                                    <TableHead className="w-[100px] text-right">{t("invoiceDetail.quantity")}</TableHead>
                                    <TableHead className="w-[100px]">{t("invoiceDetail.unit")}</TableHead>
                                    <TableHead className="w-[120px] text-right">{invoice.price_mode === "gross" ? t("invoiceCreate.unitPriceGross") : t("invoiceDetail.unitPrice")}</TableHead>
                                    <TableHead className="w-[80px] text-right">{t("invoiceDetail.vat")}</TableHead>
                                    <TableHead className="w-[120px] text-right">{invoice.price_mode === "gross" ? t("invoiceCreate.lineTotalGross") : t("invoiceCreate.lineTotalNet")}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {(invoice.items || []).length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                                            {t("invoiceDetail.noPositions")}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    (invoice.items || []).map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell>
                                                {item.description}
                                                {formatServicePeriod(item.service_date_start, item.service_date_end) && (
                                                    <span className="block text-xs text-muted-foreground">
                                                        {t("invoiceDetail.servicePeriod")}: {formatServicePeriod(item.service_date_start, item.service_date_end)}
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">{formatQuantity(item.quantity)}</TableCell>
                                            <TableCell>{item.unit_of_measure}</TableCell>
                                            <TableCell className="text-right">{formatCurrency(displayUnitPrice(item.price, item.tax_rate_percent, normalizePriceMode(invoice.price_mode)))}</TableCell>
                                            <TableCell className="text-right">{item.tax_rate_percent} %</TableCell>
                                            <TableCell className="text-right font-medium">{formatCurrency(documentLineTotal(item, invoice.price_mode, documentRounding(invoice.items ?? [], invoice, invoice.price_mode)))}</TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <Separator />
                    <div className="flex flex-col items-end gap-2 text-sm">
                        <div className="flex gap-4">
                            <span className="text-muted-foreground">{t("invoiceDetail.subtotal")}:</span>
                            <span className="min-w-[100px] text-right">{formatCurrency(invoice.subtotal)}</span>
                        </div>
                        <div className="flex gap-4">
                            <span className="text-muted-foreground">{t("invoiceDetail.vat")}:</span>
                            <span className="min-w-[100px] text-right">{formatCurrency(invoice.total_vat)}</span>
                        </div>
                        <Separator className="my-1 w-56" />
                        <div className="flex gap-4 text-lg font-semibold">
                            <span>{t("invoiceDetail.totalLabel")}:</span>
                            <span className="min-w-[100px] text-right">{formatCurrency(invoice.total_gross)}</span>
                        </div>
                        {invoice.skonto_taken ? (
                            <>
                                <div className="flex gap-4">
                                    <span className="text-muted-foreground">{t("skonto.deducted")}:</span>
                                    <span className="min-w-[100px] text-right">{formatCurrency(-invoice.skonto_taken)}</span>
                                </div>
                                <div className="flex gap-4 font-semibold">
                                    <span>{t("skonto.received")}:</span>
                                    <span className="min-w-[100px] text-right">{formatCurrency(receivedAmount(invoice))}</span>
                                </div>
                            </>
                        ) : null}
                    </div>
                </CardContent>
            </Card>

            {/* Notes and payment terms share a row when both exist */}
            <div className={cn("grid grid-cols-1 gap-6", invoice.notes && (invoice.payment_terms || skontoText) && "md:grid-cols-2")}>
            {invoice.notes && (
                <Card>
                    <CardHeader><CardTitle>{t("invoiceDetail.notes")}</CardTitle></CardHeader>
                    <CardContent>
                        <p className="text-sm whitespace-pre-line">{invoice.notes}</p>
                    </CardContent>
                </Card>
            )}

            {(invoice.payment_terms || skontoText) && (
                <Card>
                    <CardHeader><CardTitle>{t("invoiceDetail.paymentTerms")}</CardTitle></CardHeader>
                    <CardContent>
                        <p className="text-sm whitespace-pre-line">{[invoice.payment_terms, skontoText].filter(Boolean).join("\n")}</p>
                    </CardContent>
                </Card>
            )}

            </div>
            </div>

            <div className="flex min-w-0 flex-col gap-6">
            {/* Payment & GiroCode Card */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <QrCode className="size-5" />
                        {language === "en" ? "Payment Details & GiroCode" : "Zahlungsinformationen & GiroCode"}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {company?.bank_iban ? (
                        <div className="flex flex-wrap items-center justify-between gap-6">
                            <div className="min-w-[260px] flex-1">
                                <dl className="flex flex-col">
                                    {company.bank_name && (
                                        <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm">
                                            <dt className="text-muted-foreground">Bank</dt>
                                            <dd><span className="font-semibold">{company.bank_name}</span></dd>
                                        </div>
                                    )}
                                    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm">
                                        <dt className="text-muted-foreground">IBAN</dt>
                                        <dd><CopyValue value={company.bank_iban.replace(/\s+/g, "")} display={formatIban(company.bank_iban)} strong /></dd>
                                    </div>
                                    {company.bank_bic && (
                                        <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm">
                                            <dt className="text-muted-foreground">BIC</dt>
                                            <dd><CopyValue value={company.bank_bic} /></dd>
                                        </div>
                                    )}
                                    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm">
                                        <dt className="text-muted-foreground">{language === "en" ? "Reference" : "Verwendungszweck"}</dt>
                                        <dd><CopyValue value={language === "en" ? `Invoice ${invoice.invoice_number}` : `Rechnung ${invoice.invoice_number}`} /></dd>
                                    </div>
                                    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
                                        <dt className="text-muted-foreground">{language === "en" ? "Amount" : "Betrag"}</dt>
                                        <dd className="text-base font-semibold text-primary">{formatCurrency(invoice.total_gross)}</dd>
                                    </div>
                                    {skonto && invoice.status !== "paid" && (
                                        <div className="flex items-baseline justify-between gap-4 border-t border-border py-2 text-sm">
                                            <dt className="text-muted-foreground">{t("skonto.payableUntil").replace("{date}", formatDateGerman(skonto.until))}</dt>
                                            <dd className="font-semibold">{formatCurrency(skonto.payable)}</dd>
                                        </div>
                                    )}
                                </dl>
                            </div>

                            {girocodeUrl && (
                                <div className="rounded-lg border border-border bg-muted/40 p-4 text-center max-sm:w-full xl:w-full">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={girocodeUrl} alt="SEPA GiroCode" className="mx-auto mb-2 block size-[140px]" />
                                    <p className="mx-auto mb-2.5 block max-w-[180px] text-[11px] text-muted-foreground">
                                        {language === "en"
                                            ? "Scan with your banking app to prefill transfer"
                                            : "Mit Banking-App scannen & sofort überweisen"}
                                    </p>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            const a = document.createElement("a");
                                            a.href = girocodeUrl;
                                            a.download = `GiroCode_${invoice.invoice_number}.png`;
                                            a.click();
                                        }}
                                    >
                                        <Download />
                                        {language === "en" ? "Download QR" : "QR herunterladen"}
                                    </Button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <Alert>
                            <AlertTitle>{language === "en" ? "No IBAN configured" : "Keine IBAN hinterlegt"}</AlertTitle>
                            <AlertDescription>
                                <span className="flex flex-col items-start gap-3">
                                    <span>
                                        {language === "en"
                                            ? "To automatically generate a GiroCode (SEPA payment QR code) on your invoices, please enter your IBAN under Settings > Bank Details."
                                            : "Um automatisch einen GiroCode (SEPA-Zahlungs-QR-Code) für diese Rechnung zu erzeugen, hinterlegen Sie bitte Ihre IBAN in den Unternehmenseinstellungen unter Bankverbindung."}
                                    </span>
                                    <Button type="button" size="sm" onClick={() => router.push("/dashboard/settings")}>
                                        {language === "en" ? "Configure IBAN" : "IBAN hinterlegen"}
                                    </Button>
                                </span>
                            </AlertDescription>
                        </Alert>
                    )}
                </CardContent>
            </Card>

            <ComplianceReportCard
                invoiceNumber={invoice.invoice_number}
                issueDate={invoice.issue_date}
                sellerName={company?.name}
                sellerAddress={[company?.address_line1, company?.postal_code, company?.city].filter(Boolean).join(", ")}
                buyerName={invoice.client?.name}
                buyerAddress={[invoice.client?.address_line1, invoice.client?.postal_code, invoice.client?.city].filter(Boolean).join(", ")}
                sellerTaxId={company?.tax_number}
                sellerVatId={company?.vat_id}
                iban={company?.bank_iban}
                currency="EUR"
                totalGross={invoice.total_gross}
                lineCount={invoice.items?.length ?? 0}
                isSmallBusiness={Boolean(company?.is_small_business)}
                hasServicePeriod={Boolean(invoice.delivery_date || invoice.delivery_date_start || invoice.delivery_date_end)}
                hasZeroVatReason={!company?.is_small_business && hasZeroVatLine(invoice.items) ? Boolean(invoice.e_invoice?.zero_vat) : undefined}
                hasBuyerLeitwegOrVat={Boolean(invoice.client?.leitweg_id || invoice.client?.vat_id)}
            />
            </div>
            </div>

            {paymentOpen && (
                <PaymentDialog
                    invoice={invoice}
                    onConfirm={(payment) => handleStatusChange("paid", true, payment)}
                    onClose={() => setPaymentOpen(false)}
                />
            )}

            {/* Correction dialog */}
            <Dialog open={correctionModalOpen} onOpenChange={setCorrectionModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t("invoiceDetail.correctionTitle")}</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm">{t("invoiceDetail.correctionPrompt")}</p>
                    <RadioGroup value={correctionType} onValueChange={(v) => setCorrectionType(v as "credit_note" | "correction")} className="gap-3">
                        <label className="flex cursor-pointer items-start gap-2 text-sm">
                            <RadioGroupItem value="credit_note" className="mt-0.5" />
                            <span><strong>{t("invoiceDetail.creditNote")}</strong> — {t("invoiceDetail.creditNoteDesc")}</span>
                        </label>
                        <label className="flex cursor-pointer items-start gap-2 text-sm">
                            <RadioGroupItem value="correction" className="mt-0.5" />
                            <span><strong>{t("invoiceDetail.correctionInvoice")}</strong> — {t("invoiceDetail.correctionInvoiceDesc")}</span>
                        </label>
                    </RadioGroup>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setCorrectionModalOpen(false)}>
                            {t("invoiceDetail.correctionCancel")}
                        </Button>
                        <Button type="button" disabled={correctionLoading} onClick={() => void handleCreateCorrection()}>
                            {correctionLoading && <Loader2 className="animate-spin" />}
                            {t("invoiceDetail.correctionOk")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* AI reminder dialog */}
            <Dialog open={reminderModalOpen} onOpenChange={setReminderModalOpen}>
                <DialogContent className="max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>{t("invoiceDetail.aiReminderTitle")}</DialogTitle>
                    </DialogHeader>
                    <div className="max-h-[60vh] overflow-y-auto text-sm whitespace-pre-wrap">{reminderDraft}</div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => void copyReminderDraft()}>
                            <Copy />
                            {t("invoiceDetail.copy")}
                        </Button>
                        <Button type="button" onClick={openReminderAsEmail} disabled={!invoice.client?.email}>
                            <Mail />
                            {t("invoiceDetail.openAsEmail")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Save as template dialog */}
            <Dialog
                open={templateModalOpen}
                onOpenChange={(open) => {
                    setTemplateModalOpen(open);
                    if (!open) setTemplateName("");
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t("invoiceDetail.saveAsTemplateTitle")}</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="template-name">{t("invoiceCreate.templateNamePlaceholder")}</Label>
                        <Input
                            id="template-name"
                            value={templateName}
                            onChange={(e) => setTemplateName(e.target.value)}
                            placeholder={t("invoiceCreate.templateNamePlaceholder")}
                            maxLength={120}
                            autoFocus
                            onKeyDown={(e) => {
                                if (e.key === "Enter") void handleSaveAsTemplate();
                            }}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setTemplateModalOpen(false);
                                setTemplateName("");
                            }}
                        >
                            {t("clients.cancel")}
                        </Button>
                        <Button type="button" disabled={templateSaving} onClick={() => void handleSaveAsTemplate()}>
                            {templateSaving && <Loader2 className="animate-spin" />}
                            {t("invoiceCreate.saveAsTemplate")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* § 19 UStG limit warning before finalising */}
            <AlertDialog open={limitWarning !== null} onOpenChange={(open) => { if (!open) setLimitWarning(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t("ku.confirmTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {limitWarning &&
                                (limitWarning.alreadyExceeded ? t("ku.confirmAlreadyText") : t("ku.confirmText"))
                                    .replace("{year}", String(limitWarning.year))
                                    .replace("{after}", formatCurrency(limitWarning.after, language))}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t("ku.confirmCancel")}</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                const next = limitWarning?.status;
                                setLimitWarning(null);
                                if (next) void handleStatusChange(next, true);
                            }}
                        >
                            {t("ku.confirmProceed")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete confirmation */}
            <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t("invoiceDetail.deleteTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("invoiceDetail.deleteContent")}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t("invoiceDetail.deleteCancel")}</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => void confirmDelete()}>
                            {t("invoiceDetail.deleteOk")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
