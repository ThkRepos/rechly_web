"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { AlertTriangle, ArrowLeft, Download, FileWarning, Loader2, ReceiptText, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import EmptyState from "@/components/dashboard/EmptyState";
import { useLanguage } from "@/contexts/LanguageContext";
import { buildGirocodePayload } from "@/lib/girocode";
import { localiseFinding, localiseValidationText, type Finding, type ValidatorResult } from "@/lib/einvoice/validationReport";
import type { ExtractedParty } from "@/lib/einvoice/extract";
import {
    INBOX_STATUS_ORDER,
    InboxRequestError,
    STATUS_BADGE,
    VALIDATION_BADGE,
    formatBytes,
    formatDay,
    formatMoney,
    inboxRequest,
    type InboxItemDetail,
    type InboxStatus,
} from "@/components/inbox/inboxUi";

/** UN/ECE Rec. 20 codes that turn up most often; anything else is shown as it is. */
const UNIT_LABEL: Record<string, { de: string; en: string }> = {
    C62: { de: "Stk.", en: "pcs" },
    H87: { de: "Stk.", en: "pcs" },
    HUR: { de: "Std.", en: "h" },
    DAY: { de: "Tage", en: "days" },
    MIN: { de: "Min.", en: "min" },
    MON: { de: "Monate", en: "months" },
    KGM: { de: "kg", en: "kg" },
    MTR: { de: "m", en: "m" },
    MTK: { de: "m²", en: "m²" },
    LTR: { de: "l", en: "l" },
    KMT: { de: "km", en: "km" },
    LS: { de: "pauschal", en: "lump sum" },
};

const SEVERITY_BADGE: Record<Finding["severity"], string> = {
    error: "bg-red-600 text-white hover:bg-red-600",
    warning: "bg-amber-500 text-white hover:bg-amber-500",
    info: "bg-slate-500 text-white hover:bg-slate-500",
};

function Party({ title, party, t }: { title: string; party: ExtractedParty; t: (key: string) => string }) {
    const address = [party.street, [party.postalCode, party.city].filter(Boolean).join(" "), party.country].filter(Boolean);
    return (
        <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
            <p className="mt-1 break-words font-medium">{party.name ?? "–"}</p>
            {address.map((line) => <p key={line} className="break-words text-sm text-muted-foreground">{line}</p>)}
            {party.vatId && <p className="mt-1 text-sm">{t("inbox.vatId")}: {party.vatId}</p>}
            {party.taxNumber && <p className="text-sm">{t("inbox.taxNumber")}: {party.taxNumber}</p>}
        </div>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words text-sm">{children}</dd>
        </div>
    );
}

type Lang = "de" | "en";

function FindingItem({ finding, t }: { finding: Finding; t: (key: string) => string }) {
    return (
        <li className="rounded-lg border p-3">
            <div className="mb-1 flex flex-wrap items-center gap-2">
                <Badge className={SEVERITY_BADGE[finding.severity]}>{t(`inbox.severity.${finding.severity}`)}</Badge>
                {finding.code && <code className="text-[13px] font-semibold">{finding.code}</code>}
            </div>
            {finding.explanation && <p className="mb-1 text-sm">{finding.explanation}</p>}
            <p className="text-[13px] text-muted-foreground"><span className="font-semibold">{t("inbox.toolMessage")} </span>{finding.message}</p>
            {finding.location && (
                <p className="mt-1 break-all text-xs text-muted-foreground"><span className="font-semibold">{t("inbox.location")} </span><code>{finding.location}</code></p>
            )}
        </li>
    );
}

/**
 * Errors and warnings are listed openly. Notes (severity "info") do not
 * change the result, so they sit folded away below, marked as not an error:
 * next to a "Passed" badge an open note reads like a problem.
 */
function FindingList({ findings, t, language }: { findings: Finding[]; t: (key: string) => string; language: Lang }) {
    const shown = findings.map((finding) => localiseFinding(finding, language));
    const problems = shown.filter((finding) => finding.severity !== "info");
    const notes = shown.filter((finding) => finding.severity === "info");
    if (shown.length === 0) return <p className="text-sm text-muted-foreground">{t("inbox.noFindings")}</p>;
    return (
        <div className="flex flex-col gap-2">
            {problems.length > 0 ? (
                <ul className="flex flex-col gap-2">
                    {problems.map((finding, index) => <FindingItem key={index} finding={finding} t={t} />)}
                </ul>
            ) : (
                <p className="text-sm text-muted-foreground">{t("inbox.noProblems")}</p>
            )}
            {notes.length > 0 && (
                <details className="rounded-lg border bg-muted/30 px-3 py-2">
                    <summary className="cursor-pointer text-sm text-muted-foreground">
                        {t("inbox.notesSummary").replace("{0}", String(notes.length))}
                    </summary>
                    <ul className="mt-2 flex flex-col gap-2">
                        {notes.map((finding, index) => <FindingItem key={index} finding={finding} t={t} />)}
                    </ul>
                </details>
            )}
        </div>
    );
}

function ValidatorBlock({ title, description, result, t, language }: { title: string; description: string; result: ValidatorResult; t: (key: string) => string; language: Lang }) {
    const state = !result.available
        ? { label: t("inbox.validatorUnavailable"), className: "bg-secondary text-secondary-foreground" }
        : !result.applicable
          ? { label: t("inbox.validatorNotApplicable"), className: "bg-secondary text-secondary-foreground" }
          : result.status === "invalid"
            ? { label: t("inbox.validatorErrors"), className: "bg-red-600 text-white hover:bg-red-600" }
            : result.status === "warnings"
              ? { label: t("inbox.validatorWarnings"), className: "bg-amber-500 text-white hover:bg-amber-500" }
              : { label: t("inbox.validatorPassed"), className: "bg-emerald-600 text-white hover:bg-emerald-600" };
    const detail = localiseValidationText(result.detail, language);
    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{title}</p>
                <Badge className={state.className}>{state.label}</Badge>
            </div>
            <p className="text-[13px] text-muted-foreground">{description}{detail ? ` · ${detail}` : ""}</p>
            {result.available && result.applicable && <FindingList findings={result.findings} t={t} language={language} />}
        </div>
    );
}

export default function InboxDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const { t, language } = useLanguage();
    const locale = language === "de" ? "de-DE" : "en-GB";

    const [item, setItem] = useState<InboxItemDetail | null>(null);
    const [missing, setMissing] = useState(false);
    const [busy, setBusy] = useState<"status" | "expense" | "validate" | "note" | null>(null);
    const [note, setNote] = useState("");
    const [girocode, setGirocode] = useState<{ payload: string; url: string } | null>(null);

    const fail = useCallback(
        (error: unknown) => toast.error((error instanceof InboxRequestError && error.message) || t("inbox.actionFailed")),
        [t],
    );

    useEffect(() => {
        let cancelled = false;
        inboxRequest<{ item: InboxItemDetail }>(`/api/inbox/${encodeURIComponent(id)}`)
            .then((data) => {
                if (cancelled) return;
                setItem(data.item);
                setNote(data.item.note ?? "");
            })
            .catch(() => {
                if (!cancelled) setMissing(true);
            });
        return () => {
            cancelled = true;
        };
    }, [id]);

    const details = item?.details ?? null;
    const payable = details?.totals.payable ?? details?.totals.gross ?? null;
    const payeeName = details?.payment.accountName ?? details?.seller.name;
    const reference = details?.payment.reference ?? details?.invoiceNumber;

    // GiroCode only for a positive euro amount with a valid IBAN; the helper checks the rest.
    const girocodePayload = useMemo(
        () =>
            details?.payment.iban && payable && payable > 0 && (details.currency ?? "EUR") === "EUR"
                ? buildGirocodePayload({ name: payeeName ?? "", iban: details.payment.iban, bic: details.payment.bic, amount: payable, reference: reference ?? "" })
                : null,
        [details, payable, payeeName, reference],
    );
    useEffect(() => {
        if (!girocodePayload) return;
        let cancelled = false;
        QRCode.toDataURL(girocodePayload, { errorCorrectionLevel: "M", margin: 1, width: 200 })
            .then((url) => {
                if (!cancelled) setGirocode({ payload: girocodePayload, url });
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [girocodePayload]);
    const girocodeUrl = girocode && girocode.payload === girocodePayload ? girocode.url : null;

    if (missing) {
        return (
            <EmptyState icon={FileWarning} title={t("inbox.notFound")}>
                <Button asChild variant="outline"><Link href="/dashboard/inbox"><ArrowLeft />{t("inbox.back")}</Link></Button>
            </EmptyState>
        );
    }
    if (!item) {
        return <p className="py-10 text-center text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />…</p>;
    }

    const patch = async (kind: "status" | "note", body: Record<string, unknown>, done: string) => {
        setBusy(kind);
        try {
            const data = await inboxRequest<{ item: InboxItemDetail }>(`/api/inbox/${encodeURIComponent(id)}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            setItem({ ...item, ...data.item });
            toast.success(done);
        } catch (error) {
            fail(error);
        } finally {
            setBusy(null);
        }
    };

    const toExpense = async () => {
        setBusy("expense");
        try {
            const data = await inboxRequest<{ item: InboxItemDetail }>(`/api/inbox/${encodeURIComponent(id)}/expense`, { method: "POST" });
            setItem({ ...item, ...data.item });
            toast.success(t("inbox.expenseCreated"));
        } catch (error) {
            fail(error);
        } finally {
            setBusy(null);
        }
    };

    const revalidate = async () => {
        setBusy("validate");
        try {
            const data = await inboxRequest<{ item: InboxItemDetail }>(`/api/inbox/${encodeURIComponent(id)}/validate`, { method: "POST" });
            setItem(data.item);
            toast.success(t("inbox.revalidated"));
        } catch (error) {
            fail(error);
        } finally {
            setBusy(null);
        }
    };

    const isCredit = details?.typeCode === "381" || details?.typeCode === "384";
    const warning = !item.isEInvoice
        ? !details
            ? t("inbox.warnPlainPdf")
            : item.profile === "minimum" || item.profile === "basic_wl"
              ? t("inbox.warnProfile")
              : t("inbox.warnNotEInvoice")
        : null;
    const money = (amount: number | null | undefined) => formatMoney(amount, item.currency, locale);
    const validation = item.validation;

    return (
        <div className="flex flex-col gap-4">
            <div>
                <Link href="/dashboard/inbox" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                    <ArrowLeft className="size-4" aria-hidden />
                    {t("inbox.back")}
                </Link>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="break-words text-xl font-semibold">{item.sellerName ?? t("inbox.unknownSeller")}</h2>
                    <p className="break-words text-sm text-muted-foreground">
                        {item.invoiceNumber ? `${t("inbox.invoiceNumber")} ${item.invoiceNumber} · ` : ""}
                        {item.formatLabel}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        <Badge className={STATUS_BADGE[item.status]}>{t(`inbox.status.${item.status}`)}</Badge>
                        <Badge className={VALIDATION_BADGE[item.validationStatus]}>{t(`inbox.validation.${item.validationStatus}`)}</Badge>
                        {!item.isEInvoice && <Badge variant="outline">{t("inbox.notEInvoice")}</Badge>}
                        {isCredit && <Badge variant="outline">{t("inbox.creditNote")}</Badge>}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Select value={item.status} disabled={busy !== null} onValueChange={(value) => void patch("status", { status: value as InboxStatus }, t("inbox.statusSaved"))}>
                        <SelectTrigger className="w-[150px]" aria-label={t("inbox.colStatus")}><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {INBOX_STATUS_ORDER.map((value) => <SelectItem key={value} value={value}>{t(`inbox.status.${value}`)}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    <Button asChild variant="outline">
                        <a href={`/api/inbox/${encodeURIComponent(id)}/file`} download={item.fileName}>
                            <Download />
                            {t("inbox.download")}
                        </a>
                    </Button>
                    {item.expenseId ? (
                        <Button asChild variant="outline"><Link href="/dashboard/expenses"><ReceiptText />{t("inbox.expenseLinked")}</Link></Button>
                    ) : (
                        <Button type="button" disabled={busy !== null || item.totalGross === null} onClick={() => void toExpense()}>
                            {busy === "expense" ? <Loader2 className="animate-spin" /> : <ReceiptText />}
                            {t("inbox.toExpense")}
                        </Button>
                    )}
                </div>
            </div>

            {warning && (
                <Alert>
                    <AlertTriangle className="size-4" />
                    <AlertDescription>{warning}</AlertDescription>
                </Alert>
            )}
            {item.duplicateOfId && (
                <Alert>
                    <AlertTriangle className="size-4" />
                    <AlertDescription>
                        {t("inbox.warnDuplicate")}{" "}
                        <Link href={`/dashboard/inbox/${item.duplicateOfId}`} className="font-medium text-primary hover:underline">{t("inbox.openDuplicate")}</Link>
                    </AlertDescription>
                </Alert>
            )}

            <Card>
                <CardHeader><CardTitle className="text-base">{t("inbox.sectionInvoice")}</CardTitle></CardHeader>
                <CardContent className="flex flex-col gap-5">
                    {!details ? (
                        <p className="text-sm text-muted-foreground">{t("inbox.noData")}</p>
                    ) : (
                        <>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Party title={t("inbox.seller")} party={details.seller} t={t} />
                                <Party title={t("inbox.buyer")} party={details.buyer} t={t} />
                            </div>
                            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <Field label={t("inbox.invoiceNumber")}>{details.invoiceNumber ?? "–"}</Field>
                                <Field label={t("inbox.issueDate")}>{formatDay(details.issueDate, locale)}</Field>
                                <Field label={t("inbox.dueDate")}>{formatDay(details.dueDate, locale)}</Field>
                                <Field label={t("inbox.buyerReference")}>{details.buyer.reference ?? "–"}</Field>
                            </dl>

                            {details.lines.length > 0 && (
                                <div className="overflow-x-auto rounded-lg border">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-12">{t("inbox.linePos")}</TableHead>
                                                <TableHead>{t("inbox.lineDescription")}</TableHead>
                                                <TableHead className="text-right">{t("inbox.lineQuantity")}</TableHead>
                                                <TableHead className="text-right">{t("inbox.linePrice")}</TableHead>
                                                <TableHead className="text-right">{t("inbox.lineVat")}</TableHead>
                                                <TableHead className="text-right">{t("inbox.lineNet")}</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {details.lines.map((line, index) => (
                                                <TableRow key={`${line.id ?? ""}-${index}`}>
                                                    <TableCell>{line.id ?? index + 1}</TableCell>
                                                    <TableCell className="min-w-[180px] whitespace-normal break-words">{line.description}</TableCell>
                                                    <TableCell className="whitespace-nowrap text-right">
                                                        {line.quantity !== undefined ? line.quantity.toLocaleString(locale) : "–"}
                                                        {line.unit ? ` ${UNIT_LABEL[line.unit]?.[language === "de" ? "de" : "en"] ?? line.unit}` : ""}
                                                    </TableCell>
                                                    <TableCell className="whitespace-nowrap text-right">{money(line.unitPrice)}</TableCell>
                                                    <TableCell className="whitespace-nowrap text-right">{line.vatRatePercent !== undefined ? `${line.vatRatePercent.toLocaleString(locale)} %` : "–"}</TableCell>
                                                    <TableCell className="whitespace-nowrap text-right">{money(line.netAmount)}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                            {details.linesTruncated && <p className="text-xs text-muted-foreground">{t("inbox.linesTruncated")}</p>}

                            <dl className="ml-auto grid w-full max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
                                <dt className="text-muted-foreground">{t("inbox.totalNet")}</dt>
                                <dd className="text-right">{money(details.totals.net)}</dd>
                                {details.vatBreakdown.map((line, index) => (
                                    <div key={index} className="contents">
                                        <dt className="text-muted-foreground">
                                            {t("inbox.totalVat")}{" "}
                                            {line.ratePercent !== undefined && line.basis !== undefined
                                                ? t("inbox.vatLine").replace("{0}", line.ratePercent.toLocaleString(locale)).replace("{1}", money(line.basis))
                                                : (line.category ?? "")}
                                        </dt>
                                        <dd className="text-right">{money(line.amount)}</dd>
                                    </div>
                                ))}
                                {details.vatBreakdown.length !== 1 && (
                                    <>
                                        <dt className="text-muted-foreground">{t("inbox.totalVat")}</dt>
                                        <dd className="text-right">{money(details.totals.vat)}</dd>
                                    </>
                                )}
                                <dt className="border-t pt-1 font-semibold">{t("inbox.totalGross")}</dt>
                                <dd className="border-t pt-1 text-right font-semibold">{money(details.totals.gross)}</dd>
                                {details.totals.payable !== undefined && details.totals.payable !== details.totals.gross && (
                                    <>
                                        <dt className="text-muted-foreground">{t("inbox.totalPayable")}</dt>
                                        <dd className="text-right">{money(details.totals.payable)}</dd>
                                    </>
                                )}
                            </dl>
                        </>
                    )}
                </CardContent>
            </Card>

            {details && (details.payment.iban || details.payment.terms || details.payment.reference) && (
                <Card>
                    <CardHeader><CardTitle className="text-base">{t("inbox.sectionPayment")}</CardTitle></CardHeader>
                    <CardContent className="flex flex-wrap items-start gap-6">
                        <dl className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                            {details.payment.iban && <Field label={t("inbox.iban")}><span className="font-mono">{details.payment.iban.replace(/(.{4})/g, "$1 ").trim()}</span></Field>}
                            {details.payment.bic && <Field label={t("inbox.bic")}><span className="font-mono">{details.payment.bic}</span></Field>}
                            {details.payment.reference && <Field label={t("inbox.paymentReference")}>{details.payment.reference}</Field>}
                            {payable !== null && <Field label={t("inbox.totalPayable")}>{money(payable)}</Field>}
                            {details.payment.terms && <div className="sm:col-span-2"><Field label={t("inbox.paymentTerms")}>{details.payment.terms}</Field></div>}
                        </dl>
                        {girocodeUrl && (
                            <div className="w-[180px] text-center">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={girocodeUrl} alt="SEPA GiroCode" className="mx-auto mb-2 block size-[140px] rounded bg-white p-1" />
                                <p className="text-xs text-muted-foreground">{t("inbox.girocodeHint")}</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardHeader>
                    <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                        <span className="flex items-center gap-2"><ShieldCheck className="size-4" aria-hidden />{t("inbox.sectionValidation")}</span>
                        {item.hasInvoiceData && (
                            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void revalidate()}>
                                {busy === "validate" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                                {t("inbox.revalidate")}
                            </Button>
                        )}
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-5">
                    {!item.hasInvoiceData ? (
                        <p className="text-sm text-muted-foreground">{t("inbox.noValidationText")}</p>
                    ) : item.validationStatus === "unchecked" || !validation ? (
                        <p className="text-sm text-muted-foreground">{t("inbox.uncheckedText")}</p>
                    ) : (
                        <>
                            <p className="text-[13px] text-muted-foreground">{t("inbox.checkedAt").replace("{0}", new Date(validation.checkedAt).toLocaleString(locale))}</p>
                            {validation.kosit && <ValidatorBlock title="KoSIT-Validator" description={t("inbox.kositDescription")} result={validation.kosit} t={t} language={language} />}
                            {validation.mustang && <ValidatorBlock title="Mustang" description={t("inbox.mustangDescription")} result={validation.mustang} t={t} language={language} />}
                            {validation.mustang?.pdf && (
                                <div className="flex flex-col gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="font-medium">{t("inbox.pdfa")}</p>
                                        <Badge className={VALIDATION_BADGE[validation.mustang.pdf.status]}>{t(`inbox.validation.${validation.mustang.pdf.status}`)}</Badge>
                                    </div>
                                    <FindingList findings={validation.mustang.pdf.findings} t={t} language={language} />
                                </div>
                            )}
                        </>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle className="text-base">{t("inbox.sectionArchive")}</CardTitle></CardHeader>
                <CardContent className="flex flex-col gap-4">
                    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <Field label={t("inbox.fileName")}>{item.fileName}</Field>
                        <Field label={t("inbox.fileSize")}>{formatBytes(item.sizeBytes, locale)} ({item.sizeBytes.toLocaleString(locale)} Bytes)</Field>
                        <Field label={t("inbox.mimeType")}>{item.mimeType}</Field>
                        <Field label={t("inbox.receivedAt")}>{new Date(item.receivedAt).toLocaleString(locale)}</Field>
                        <Field label={t("inbox.source")}>{t(`inbox.source.${item.source}`)}</Field>
                        <Field label={t("inbox.retentionUntil")}>{formatDay(item.retentionUntil, locale)}</Field>
                        <div className="sm:col-span-2 lg:col-span-3"><Field label={t("inbox.sha256")}><code className="break-all text-[13px]">{item.sha256}</code></Field></div>
                    </dl>
                    <p className="text-xs text-muted-foreground">{t("inbox.retentionHint")}</p>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="inbox-note">{t("inbox.noteLabel")}</Label>
                        <Textarea id="inbox-note" value={note} maxLength={1000} rows={2} placeholder={t("inbox.notePlaceholder")} onChange={(event) => setNote(event.target.value)} />
                        <div>
                            <Button type="button" variant="outline" size="sm" disabled={busy !== null || note.trim() === (item.note ?? "")} onClick={() => void patch("note", { note }, t("inbox.noteSaved"))}>
                                {busy === "note" && <Loader2 className="animate-spin" />}
                                {t("inbox.noteSave")}
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
