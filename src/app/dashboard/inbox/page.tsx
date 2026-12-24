"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, CopyCheck, Download, FileWarning, Inbox, Loader2, Search, Upload, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import GtbInboxFetch from "@/components/gtb/GtbInboxFetch";
import EmptyState from "@/components/dashboard/EmptyState";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import {
    INBOX_STATUS_ORDER,
    InboxRequestError,
    STATUS_BADGE,
    VALIDATION_BADGE,
    formatDay,
    formatMoney,
    inboxRequest,
    type InboxItem,
} from "@/components/inbox/inboxUi";

const MAX_BYTES = 10 * 1024 * 1024;

interface UploadResult {
    fileName: string;
    kind: "archived" | "existing" | "duplicate" | "failed";
    message?: string;
    id?: string;
}

interface UploadResponse {
    results: Array<{ fileName: string; ok: boolean; alreadyArchived?: boolean; item?: InboxItem; message?: string }>;
}

export default function InboxPage() {
    const { t, language } = useLanguage();
    const locale = language === "de" ? "de-DE" : "en-GB";

    const [items, setItems] = useState<InboxItem[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("all");
    const [validation, setValidation] = useState("all");
    const [type, setType] = useState("all");
    const [dragging, setDragging] = useState(false);
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [results, setResults] = useState<UploadResult[]>([]);
    const fileInput = useRef<HTMLInputElement>(null);

    const reload = useCallback(async () => {
        try {
            const data = await inboxRequest<{ items: InboxItem[] }>("/api/inbox");
            setItems(data.items);
            setLoadError(null);
        } catch {
            // The list on screen stays; the upload results already say what happened.
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        inboxRequest<{ items: InboxItem[] }>("/api/inbox")
            .then((data) => {
                if (!cancelled) setItems(data.items);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                setItems([]);
                setLoadError((error instanceof InboxRequestError && error.message) || "load_failed");
            });
        return () => {
            cancelled = true;
        };
    }, []);

    // One request per file: a large batch never exceeds the request limit,
    // and one bad file cannot hold up the rest.
    const upload = async (files: File[]) => {
        if (files.length === 0 || progress) return;
        const collected: UploadResult[] = [];
        setProgress({ done: 0, total: files.length });
        for (const [index, file] of files.entries()) {
            if (file.size > MAX_BYTES) {
                collected.push({ fileName: file.name, kind: "failed", message: language === "de" ? "Die Datei ist zu groß (maximal 10 MB)." : "The file is too large (10 MB at most)." });
            } else {
                const form = new FormData();
                form.append("files", file);
                try {
                    const response = await fetch("/api/inbox", { method: "POST", body: form });
                    const body = (await response.json().catch(() => null)) as (UploadResponse & { message?: string }) | null;
                    const result = body?.results?.[0];
                    if (result?.ok && result.item) {
                        collected.push({
                            fileName: file.name,
                            id: result.item.id,
                            kind: result.alreadyArchived ? "existing" : result.item.duplicateOfId ? "duplicate" : "archived",
                        });
                    } else {
                        collected.push({ fileName: file.name, kind: "failed", message: result?.message ?? body?.message ?? t("inbox.actionFailed") });
                    }
                } catch {
                    collected.push({ fileName: file.name, kind: "failed", message: t("inbox.actionFailed") });
                }
            }
            setProgress({ done: index + 1, total: files.length });
            setResults([...collected]);
        }
        setProgress(null);
        if (fileInput.current) fileInput.current.value = "";
        await reload();
    };

    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return (items ?? []).filter(
            (item) =>
                (status === "all" || item.status === status) &&
                (validation === "all" || item.validationStatus === validation) &&
                (type === "all" || (type === "einvoice" ? item.isEInvoice : !item.isEInvoice)) &&
                (!needle ||
                    [item.sellerName, item.invoiceNumber, item.fileName, item.buyerName, item.paymentReference].some((value) =>
                        value?.toLowerCase().includes(needle),
                    )),
        );
    }, [items, query, status, validation, type]);

    const exportUrl = useMemo(() => {
        const params = new URLSearchParams();
        if (status !== "all") params.set("status", status);
        if (validation !== "all") params.set("validation", validation);
        if (type !== "all") params.set("type", type);
        if (query.trim()) params.set("q", query.trim());
        const suffix = params.toString();
        return `/api/inbox/export${suffix ? `?${suffix}` : ""}`;
    }, [status, validation, type, query]);

    const resultLook: Record<UploadResult["kind"], { icon: typeof CheckCircle2; className: string; label: string }> = {
        archived: { icon: CheckCircle2, className: "text-emerald-600", label: t("inbox.resultArchived") },
        existing: { icon: CopyCheck, className: "text-muted-foreground", label: t("inbox.resultExisting") },
        duplicate: { icon: AlertTriangle, className: "text-amber-600", label: t("inbox.resultDuplicate") },
        failed: { icon: XCircle, className: "text-red-600", label: t("inbox.resultFailed") },
    };

    return (
        <div className="flex flex-col gap-4">
            <div>
                <p className="text-sm text-muted-foreground">{t("inbox.intro")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("inbox.disclaimer")}</p>
            </div>

            <div
                onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    void upload([...event.dataTransfer.files]);
                }}
                className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
                    dragging ? "border-primary bg-primary/5" : "border-border bg-card",
                )}
            >
                <Upload className="size-7 text-muted-foreground" aria-hidden />
                <p className="font-medium">{t("inbox.dropTitle")}</p>
                <p className="max-w-md text-sm text-muted-foreground">{t("inbox.dropText")}</p>
                <input
                    ref={fileInput}
                    id="inbox-files"
                    type="file"
                    multiple
                    accept=".xml,.pdf,application/pdf,application/xml,text/xml"
                    className="sr-only"
                    onChange={(event) => void upload([...(event.target.files ?? [])])}
                />
                <Button type="button" disabled={progress !== null} onClick={() => fileInput.current?.click()}>
                    {progress ? <Loader2 className="animate-spin" /> : <Upload />}
                    {progress
                        ? t("inbox.uploading").replace("{0}", String(Math.min(progress.done + 1, progress.total))).replace("{1}", String(progress.total))
                        : t("inbox.choose")}
                </Button>
            </div>

            <GtbInboxFetch onAdded={reload} />

            {results.length > 0 && (
                <Card>
                    <CardContent className="flex flex-col gap-2">
                        <ul className="flex flex-col gap-1.5" aria-live="polite">
                            {results.map((result, index) => {
                                const look = resultLook[result.kind];
                                const Icon = look.icon;
                                return (
                                    <li key={`${result.fileName}-${index}`} className="flex items-start gap-2 text-sm">
                                        <Icon className={cn("mt-0.5 size-4 shrink-0", look.className)} aria-hidden />
                                        <span className="min-w-0 break-words">
                                            {result.id ? (
                                                <Link href={`/dashboard/inbox/${result.id}`} className="font-medium hover:underline">{result.fileName}</Link>
                                            ) : (
                                                <span className="font-medium">{result.fileName}</span>
                                            )}
                                            {" – "}
                                            {look.label}
                                            {result.message ? `: ${result.message}` : ""}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                        {!progress && (
                            <div>
                                <Button type="button" variant="ghost" size="sm" onClick={() => setResults([])}>{t("inbox.clearResults")}</Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            <div className="flex flex-wrap items-end gap-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={t("inbox.search")}
                        aria-label={t("inbox.search")}
                        className="pl-8"
                    />
                </div>
                <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger className="w-[150px]" aria-label={t("inbox.filterStatus")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">{t("inbox.filterStatus")}: {t("inbox.all")}</SelectItem>
                        {INBOX_STATUS_ORDER.map((value) => <SelectItem key={value} value={value}>{t(`inbox.status.${value}`)}</SelectItem>)}
                    </SelectContent>
                </Select>
                <Select value={validation} onValueChange={setValidation}>
                    <SelectTrigger className="w-[170px]" aria-label={t("inbox.filterValidation")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">{t("inbox.filterValidation")}: {t("inbox.all")}</SelectItem>
                        {(["valid", "warnings", "invalid", "unchecked"] as const).map((value) => (
                            <SelectItem key={value} value={value}>{t(`inbox.validation.${value}`)}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={type} onValueChange={setType}>
                    <SelectTrigger className="w-[170px]" aria-label={t("inbox.filterType")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">{t("inbox.filterType")}: {t("inbox.all")}</SelectItem>
                        <SelectItem value="einvoice">{t("inbox.typeEinvoice")}</SelectItem>
                        <SelectItem value="other">{t("inbox.typeOther")}</SelectItem>
                    </SelectContent>
                </Select>
                {filtered.length > 0 ? (
                    <Button asChild variant="outline" title={t("inbox.exportHint")}>
                        <a href={exportUrl} download>
                            <Download />
                            {t("inbox.export")}
                        </a>
                    </Button>
                ) : (
                    <Button type="button" variant="outline" disabled>
                        <Download />
                        {t("inbox.export")}
                    </Button>
                )}
            </div>

            <Card>
                <CardContent className="p-0">
                    {items === null ? (
                        <p className="py-10 text-center text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />…</p>
                    ) : loadError ? (
                        <EmptyState icon={FileWarning} title={t("inbox.loadError")} text={loadError === "load_failed" ? undefined : loadError} />
                    ) : items.length === 0 ? (
                        <EmptyState icon={Inbox} title={t("inbox.emptyTitle")} text={t("inbox.emptyText")}>
                            <Button type="button" onClick={() => fileInput.current?.click()}>
                                <Upload />
                                {t("inbox.choose")}
                            </Button>
                        </EmptyState>
                    ) : filtered.length === 0 ? (
                        <p className="py-10 text-center text-sm text-muted-foreground">{t("inbox.emptyFiltered")}</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t("inbox.colReceived")}</TableHead>
                                        <TableHead>{t("inbox.colSeller")}</TableHead>
                                        <TableHead>{t("inbox.colNumber")}</TableHead>
                                        <TableHead className="text-right">{t("inbox.colAmount")}</TableHead>
                                        <TableHead>{t("inbox.colFormat")}</TableHead>
                                        <TableHead>{t("inbox.colValidation")}</TableHead>
                                        <TableHead>{t("inbox.colStatus")}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filtered.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="whitespace-nowrap">{formatDay(item.receivedAt, locale)}</TableCell>
                                            <TableCell className="max-w-[260px]">
                                                <Link href={`/dashboard/inbox/${item.id}`} className="font-medium hover:underline">
                                                    {item.sellerName ?? t("inbox.unknownSeller")}
                                                </Link>
                                                <div className="truncate text-xs text-muted-foreground">{item.fileName}</div>
                                            </TableCell>
                                            <TableCell>
                                                {item.invoiceNumber ?? "–"}
                                                {item.duplicateOfId && (
                                                    <span className="ml-2 inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                                                        <AlertTriangle className="size-3.5" aria-hidden />
                                                        {t("inbox.duplicate")}
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap text-right font-medium">{formatMoney(item.totalGross, item.currency, locale)}</TableCell>
                                            <TableCell>
                                                <div className="flex flex-col items-start gap-1">
                                                    <span className="text-sm">{item.formatLabel}</span>
                                                    {!item.isEInvoice && <Badge variant="outline">{t("inbox.notEInvoice")}</Badge>}
                                                    {item.source === "gtb" && <Badge variant="outline">{t("inbox.source.gtb")}</Badge>}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge className={VALIDATION_BADGE[item.validationStatus]}>{t(`inbox.validation.${item.validationStatus}`)}</Badge>
                                                {item.validationStatus !== "unchecked" && item.validatedWith.length > 0 && (
                                                    <p
                                                        className="mt-1 text-xs text-muted-foreground"
                                                        title={item.validatedWith.includes("kosit") ? undefined : t("inbox.checkedByMustangOnlyHint")}
                                                    >
                                                        {item.validatedWith.includes("kosit") && item.validatedWith.includes("mustang")
                                                            ? "KoSIT + Mustang"
                                                            : item.validatedWith.includes("kosit")
                                                              ? t("inbox.checkedByKositOnly")
                                                              : t("inbox.checkedByMustangOnly")}
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell><Badge className={STATUS_BADGE[item.status]}>{t(`inbox.status.${item.status}`)}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
