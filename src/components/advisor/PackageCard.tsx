"use client";

import { useState } from "react";
import { Download, FileArchive, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/contexts/LanguageContext";
import { monthBounds, packageErrorKey, previousMonth, rangeProblem, rangeProblemKey } from "@/lib/advisorPackageRange";

export { monthBounds, previousMonth };

/** A refused package request, with the error code of the route. */
export class PackageDownloadError extends Error {
    constructor(readonly code: string | undefined) {
        super(code ?? "failed");
        this.name = "PackageDownloadError";
    }
}

/** Translation key for a failed download: by error code, so the text follows the UI language. */
export const downloadErrorKey = (error: unknown): string => packageErrorKey(error instanceof PackageDownloadError ? error.code : undefined);

/** Fetch a package and hand it to the browser as a download. Returns the number of notes inside. */
export async function downloadPackage(url: string): Promise<number> {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new PackageDownloadError(body?.error);
    }
    const blob = await response.blob();
    const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "Steuerberater-Paket.zip";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    return Number(response.headers.get("X-Package-Notes") ?? 0) || 0;
}

interface PackageCardProps {
    /** API path without query, e.g. /api/reports/advisor-package */
    endpoint: string;
    inboxEnabled: boolean;
}

/** Pick a month or a range and download the Steuerberater-Paket. */
export default function PackageCard({ endpoint, inboxEnabled }: PackageCardProps) {
    const { t } = useLanguage();
    const [mode, setMode] = useState<"month" | "range">("month");
    const [month, setMonth] = useState(previousMonth);
    const [from, setFrom] = useState(() => monthBounds(previousMonth())?.from ?? "");
    const [to, setTo] = useState(() => monthBounds(previousMonth())?.to ?? "");
    const [busy, setBusy] = useState(false);
    const [notes, setNotes] = useState<number | null>(null);

    // The reason is shown next to the fields: a disabled button alone explains nothing.
    const problem = mode === "range" ? rangeProblem(from, to) : monthBounds(month) ? null : "invalid";
    const range = problem ? null : mode === "month" ? monthBounds(month) : { from, to };

    const download = async () => {
        if (!range) return;
        setBusy(true);
        setNotes(null);
        try {
            const count = await downloadPackage(`${endpoint}?from=${range.from}&to=${range.to}`);
            setNotes(count);
            toast.success(t("advisor.package.done"));
        } catch (error) {
            toast.error(t(downloadErrorKey(error)));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card>
            <CardContent className="flex flex-col gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted max-sm:hidden">
                        <FileArchive className="size-5 text-muted-foreground" aria-hidden />
                    </div>
                    <div className="min-w-0">
                        <h2 className="font-semibold">{t("advisor.package.title")}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {t("advisor.package.text")} {t(inboxEnabled ? "advisor.package.withInbox" : "advisor.package.withoutInbox")}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">{t("advisor.package.rules")}</p>
                    </div>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                    <Tabs value={mode} onValueChange={(value) => setMode(value === "range" ? "range" : "month")}>
                        <TabsList>
                            <TabsTrigger value="month">{t("advisor.package.modeMonth")}</TabsTrigger>
                            <TabsTrigger value="range">{t("advisor.package.modeRange")}</TabsTrigger>
                        </TabsList>
                    </Tabs>
                    {mode === "month" ? (
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="package-month">{t("advisor.package.month")}</Label>
                            <Input id="package-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="w-[170px]" />
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor="package-from">{t("advisor.package.from")}</Label>
                                <Input id="package-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="w-[160px]" />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor="package-to">{t("advisor.package.to")}</Label>
                                <Input id="package-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="w-[160px]" />
                            </div>
                        </>
                    )}
                    <Button type="button" onClick={download} disabled={busy || !range}>
                        {busy ? <Loader2 className="animate-spin" /> : <Download />}
                        {busy ? t("advisor.package.building") : t("advisor.package.download")}
                    </Button>
                </div>

                {problem && (
                    <p className="text-sm text-destructive" role="alert">
                        {t(rangeProblemKey(problem))}
                    </p>
                )}
                {notes !== null && notes > 0 && (
                    <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200" role="status">
                        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {t("advisor.package.notes").replace("{0}", String(notes))}
                    </p>
                )}
                <p className="text-xs text-muted-foreground">{t("advisor.package.disclaimer")}</p>
            </CardContent>
        </Card>
    );
}
