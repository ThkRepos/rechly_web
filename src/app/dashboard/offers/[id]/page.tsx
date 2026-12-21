"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, Check, ChevronDown, Ellipsis, ExternalLink, Eye, FileDown, Loader2, Mail, Send, Trash2, X } from "lucide-react";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import {
    getOfferById,
    updateOfferStatus,
    deleteOffer,
    convertOfferToInvoice,
} from "@/lib/offerService";
import { displayUnitPrice, documentLineTotal, documentRounding, formatCurrency, normalizePriceMode, formatQuantity } from "@/lib/currencyUtils";
import { formatDateGerman } from "@/lib/dateUtils";
import type { OfferWithDetails, OfferStatus } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
    Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const statusBadgeClass: Record<OfferStatus, string> = {
    draft: "border-border bg-secondary text-secondary-foreground",
    sent: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    accepted: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    rejected: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    expired: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    converted: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
};

type ConfirmKind = "convert" | "delete" | null;
type PdfAction = "preview" | "download" | "email";

/** Loads the offer PDF from the server (same letterhead as invoices). */
async function fetchOfferPdf(offerId: string, inline: boolean, fallbackError: string): Promise<Blob> {
    const res = await fetch(`/api/offers/${encodeURIComponent(offerId)}/pdf${inline ? "?inline=1" : ""}`, {
        credentials: "same-origin",
    });
    if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || fallbackError);
    }
    return res.blob();
}

function saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export default function OfferDetailPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { t } = useLanguage();

    const [offer, setOffer] = useState<OfferWithDetails | null>(null);
    const [loading, setLoading] = useState(true);
    const [converting, setConverting] = useState(false);
    const [confirm, setConfirm] = useState<ConfirmKind>(null);
    const [pdfBusy, setPdfBusy] = useState<PdfAction | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    useEffect(() => {
        void loadOffer();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const loadOffer = async () => {
        setLoading(true);
        try {
            const data = await getOfferById(id);
            setOffer(data);
        } catch {
            toast.error(t("offers.loadError"));
        } finally {
            setLoading(false);
        }
    };

    const handleStatusUpdate = async (status: OfferStatus) => {
        if (!offer) return;
        try {
            await updateOfferStatus(offer.id!, status);
            setOffer({ ...offer, status });
            toast.success(t("offers.statusUpdated"));
        } catch {
            toast.error(t("offers.updateError"));
        }
    };

    const handleConvert = async () => {
        if (!offer) return;
        setConverting(true);
        try {
            const invoiceId = await convertOfferToInvoice(offer.id!);
            toast.success(t("offers.converted"));
            router.push(`/dashboard/invoices/${invoiceId}`);
        } catch {
            toast.error(t("offers.convertError"));
        } finally {
            setConverting(false);
        }
    };

    const handleDelete = async () => {
        if (!offer) return;
        try {
            await deleteOffer(offer.id!);
            toast.success(t("offers.deleted"));
            router.push("/dashboard/offers");
        } catch {
            toast.error(t("offers.deleteError"));
        }
    };

    const pdfFilename = (number: string) => `Angebot-${number.replace(/[\\/:*?"<>|]+/g, "_")}.pdf`;

    const runPdfAction = async (action: PdfAction) => {
        if (!offer?.id) return;
        setPdfBusy(action);
        try {
            const blob = await fetchOfferPdf(offer.id, action === "preview", t("offerDetail.pdfError"));
            if (action === "preview") {
                setPreviewUrl(URL.createObjectURL(blob));
                return;
            }
            saveBlob(blob, pdfFilename(offer.offer_number));
            if (action === "email") {
                // mailto cannot attach files, so the PDF is downloaded first.
                const email = offer.client?.email;
                if (!email) {
                    toast.warning(t("offerDetail.noEmail"));
                    return;
                }
                const subject = `${t("offerDetail.emailSubject")} ${offer.offer_number}`;
                const body = [
                    t("offerDetail.emailGreeting"),
                    "",
                    t("offerDetail.emailBody").replace("{number}", offer.offer_number),
                    ...(offer.valid_until
                        ? [t("offerDetail.emailValidUntil").replace("{date}", formatDateGerman(offer.valid_until))]
                        : []),
                    "",
                    t("offerDetail.emailClosing"),
                ].join("\n");
                window.open(`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, "_blank");
                toast.info(t("offerDetail.emailAttachHint"));
            }
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t("offerDetail.pdfError"));
        } finally {
            setPdfBusy(null);
        }
    };

    const closePreview = () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
    };

    if (loading) {
        return (
            <Card>
                <CardContent className="flex flex-col gap-3">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                </CardContent>
            </Card>
        );
    }
    if (!offer) {
        return (
            <Card>
                <CardContent>
                    <p className="text-sm text-muted-foreground">{t("offers.loadError")}</p>
                </CardContent>
            </Card>
        );
    }

    const canConvert = offer.status === "accepted" || offer.status === "sent";

    const facts: Array<{ label: string; value: React.ReactNode; span?: boolean }> = [
        { label: t("offers.client"), value: offer.client?.name || "—" },
        { label: t("offers.date"), value: formatDateGerman(offer.issue_date) },
        { label: t("offers.validUntil"), value: offer.valid_until ? formatDateGerman(offer.valid_until) : "—" },
        ...(offer.purchase_order_ref ? [{ label: "Referenz", value: offer.purchase_order_ref, span: true }] : []),
        ...(offer.payment_terms ? [{ label: t("offerCreate.paymentTerms"), value: offer.payment_terms, span: true }] : []),
        ...(offer.notes ? [{ label: t("offerCreate.notes"), value: offer.notes, span: true }] : []),
    ];

    // One main action for the current status; the rest sits in two menus, like the invoice page.
    const primaryAction = canConvert && offer.status === "accepted"
        ? (
            <Button type="button" disabled={converting} onClick={() => setConfirm("convert")}>
                {converting ? <Loader2 className="animate-spin" /> : <ArrowLeftRight />}
                {t("offers.convertToInvoice")}
            </Button>
        )
        : offer.status === "draft"
            ? (
                <Button type="button" onClick={() => void handleStatusUpdate("sent")}>
                    <Send />
                    {t("offers.markSent")}
                </Button>
            )
            : offer.status === "sent"
                ? (
                    <Button type="button" onClick={() => void handleStatusUpdate("accepted")}>
                        <Check />
                        {t("offers.markAccepted")}
                    </Button>
                )
                : null;

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <Button type="button" variant="ghost" size="icon" aria-label={t("offerDetail.backToOffers")} onClick={() => router.push("/dashboard/offers")}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-xl font-semibold">{offer.offer_number}</h2>
                    <Badge className={statusBadgeClass[offer.status]}>
                        {t(`status.${offer.status}`) || offer.status}
                    </Badge>
                </div>

                <div className="flex flex-wrap gap-2">
                    {primaryAction}

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button type="button" variant={primaryAction ? "outline" : "default"} disabled={pdfBusy !== null}>
                                {pdfBusy ? <Loader2 className="animate-spin" /> : <FileDown />}
                                PDF
                                <ChevronDown />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem onClick={() => void runPdfAction("preview")}><Eye />{t("offerDetail.preview")}</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void runPdfAction("download")}><FileDown />{t("offerDetail.downloadPdf")}</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void runPdfAction("email")}><Mail />{t("offerDetail.sendEmail")}</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button type="button" variant="outline">
                                <Ellipsis />
                                {t("invoiceDetail.more")}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-64">
                            {offer.status === "draft" && (
                                <DropdownMenuItem onClick={() => void handleStatusUpdate("accepted")}>
                                    <Check />{t("offers.markAccepted")}
                                </DropdownMenuItem>
                            )}
                            {offer.status === "sent" && (
                                <DropdownMenuItem onClick={() => void handleStatusUpdate("rejected")}>
                                    <X />{t("offers.markRejected")}
                                </DropdownMenuItem>
                            )}
                            {canConvert && offer.status !== "accepted" && (
                                <DropdownMenuItem disabled={converting} onClick={() => setConfirm("convert")}>
                                    <ArrowLeftRight />{t("offers.convertToInvoice")}
                                </DropdownMenuItem>
                            )}
                            {(offer.status === "draft" || offer.status === "sent" || canConvert) && <DropdownMenuSeparator />}
                            <DropdownMenuItem variant="destructive" onClick={() => setConfirm("delete")}>
                                <Trash2 />{t("offers.delete")}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
                <Card className={offer.converted_invoice_id ? "min-w-0 md:col-span-2" : "min-w-0 md:col-span-3"}>
                    <CardContent className="flex flex-col gap-4">
                        <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
                            {facts.map((fact) => (
                                <div key={fact.label} className={`flex flex-col gap-1 bg-card px-3 py-2.5 ${fact.span ? "sm:col-span-3" : ""}`}>
                                    <dt className="text-xs text-muted-foreground">{fact.label}</dt>
                                    <dd className="text-sm break-words whitespace-pre-line">{fact.value}</dd>
                                </div>
                            ))}
                        </dl>

                        <div className="flex items-center gap-3">
                            <Separator className="flex-1" />
                            <span className="text-sm font-medium text-muted-foreground">{t("offerDetail.positions")}</span>
                            <Separator className="flex-1" />
                        </div>

                        {/* Phones: one block per item instead of a five-column table */}
                        <ul className="divide-y divide-border sm:hidden">
                            {(offer.items ?? []).map((item) => (
                                <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                                    <span className="min-w-0">
                                        <span className="block text-sm break-words">{item.description}</span>
                                        <span className="block text-xs text-muted-foreground">
                                            {formatQuantity(item.quantity)} × {formatCurrency(displayUnitPrice(item.price, item.tax_rate_percent, normalizePriceMode(offer.price_mode)))} · MwSt. {item.tax_rate_percent} %
                                        </span>
                                    </span>
                                    <span className="shrink-0 text-sm font-medium tabular-nums">{formatCurrency(documentLineTotal(item, offer.price_mode, documentRounding(offer.items ?? [], offer, offer.price_mode)))}</span>
                                </li>
                            ))}
                        </ul>

                        <div className="hidden overflow-x-auto sm:block">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t("invoiceCreate.description")}</TableHead>
                                        <TableHead className="w-[90px] text-right">{t("invoiceCreate.quantity")}</TableHead>
                                        <TableHead className="w-[120px] text-right">{offer.price_mode === "gross" ? t("invoiceCreate.unitPriceGross") : t("invoiceCreate.unitPrice")}</TableHead>
                                        <TableHead className="w-[80px] text-right">MwSt.</TableHead>
                                        <TableHead className="w-[120px] text-right">{offer.price_mode === "gross" ? t("invoiceCreate.lineTotalGross") : t("invoiceCreate.lineTotalNet")}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {(offer.items ?? []).map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="whitespace-normal">{item.description}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatQuantity(item.quantity)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(displayUnitPrice(item.price, item.tax_rate_percent, normalizePriceMode(offer.price_mode)))}</TableCell>
                                            <TableCell className="text-right tabular-nums">{item.tax_rate_percent} %</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(documentLineTotal(item, offer.price_mode, documentRounding(offer.items ?? [], offer, offer.price_mode)))}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>

                        <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t border-border pt-3 text-sm">
                            <dt className="text-muted-foreground">{t("invoiceCreate.subtotal")}</dt>
                            <dd className="text-right tabular-nums">{formatCurrency(offer.subtotal)}</dd>
                            <dt className="text-muted-foreground">MwSt.</dt>
                            <dd className="text-right tabular-nums">{formatCurrency(offer.total_vat)}</dd>
                            <dt className="pt-1 text-base font-semibold">{t("invoiceCreate.total")}</dt>
                            <dd className="pt-1 text-right text-base font-semibold tabular-nums">{formatCurrency(offer.total_gross)}</dd>
                        </dl>
                    </CardContent>
                </Card>

                {offer.converted_invoice_id && (
                    <Card className="h-fit">
                        <CardContent className="flex flex-col gap-2">
                            <p className="text-sm text-muted-foreground">{t("status.converted")}</p>
                            <Button
                                type="button"
                                variant="link"
                                className="h-auto justify-start p-0"
                                onClick={() => router.push(`/dashboard/invoices/${offer.converted_invoice_id}`)}
                            >
                                {t("correction.viewDoc")}
                            </Button>
                        </CardContent>
                    </Card>
                )}
            </div>

            <Dialog open={previewUrl !== null} onOpenChange={(open) => { if (!open) closePreview(); }}>
                <DialogContent className="flex h-[calc(100dvh-2rem)] flex-col sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>{t("offerDetail.title")} {offer.offer_number}</DialogTitle>
                        <DialogDescription className="flex flex-wrap items-center gap-3">
                            {offer.client?.name}
                            {previewUrl && (
                                <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
                                    <ExternalLink className="size-3.5" />
                                    {t("offerDetail.openInTab")}
                                </a>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    {previewUrl && (
                        <iframe
                            src={previewUrl}
                            title={`${t("offerDetail.preview")} ${offer.offer_number}`}
                            className="min-h-0 w-full flex-1 rounded-md border border-border bg-muted"
                        />
                    )}
                </DialogContent>
            </Dialog>

            <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open) setConfirm(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirm === "convert" ? t("offerDetail.convertTitle") : t("offers.deleteConfirm")}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirm === "convert" ? t("offerDetail.convertDesc") : t("offers.deleteDesc")}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t("offers.cancel")}</AlertDialogCancel>
                        <AlertDialogAction
                            variant={confirm === "delete" ? "destructive" : "default"}
                            onClick={() => {
                                if (confirm === "convert") void handleConvert();
                                else void handleDelete();
                                setConfirm(null);
                            }}
                        >
                            {confirm === "convert" ? t("offerDetail.confirm") : t("offers.delete")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
