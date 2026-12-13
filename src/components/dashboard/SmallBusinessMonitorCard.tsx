"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Info, Scale } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/currencyUtils";
import type { LimitStatus, SmallBusinessMonitor } from "@/lib/kleinunternehmer";

interface Report {
    enabled: boolean;
    monitor?: SmallBusinessMonitor;
}

const barClass: Record<LimitStatus["level"], string> = {
    ok: "[&>div]:bg-emerald-600",
    warn80: "[&>div]:bg-amber-500",
    warn90: "[&>div]:bg-orange-600",
    exceeded: "[&>div]:bg-red-600",
};

/**
 * § 19 UStG monitor for Kleinunternehmer: turnover of the previous year
 * against 25.000 € and of the current year against the 100.000 € cap.
 * Renders nothing for companies that do not use § 19.
 */
export default function SmallBusinessMonitorCard() {
    const { t, language } = useLanguage();
    const [report, setReport] = useState<Report | null>(null);

    useEffect(() => {
        let active = true;
        fetch("/api/reports/kleinunternehmer", { credentials: "same-origin" })
            .then((res) => (res.ok ? res.json() : null))
            .then((data: Report | null) => {
                if (active) setReport(data);
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, []);

    const monitor = report?.enabled ? report.monitor : undefined;
    if (!monitor) return null;

    const money = (amount: number) => formatCurrency(amount, language);
    const percent = (status: LimitStatus) => Math.round(status.ratio * 100);
    const row = (label: string, status: LimitStatus) => (
        <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                <span className="font-medium">{label}</span>
                <span className="tabular-nums text-muted-foreground">
                    {money(status.amount)} / {money(status.limit)} ({percent(status)} %)
                </span>
            </div>
            <Progress
                value={Math.min(100, percent(status))}
                className={barClass[status.level]}
                aria-label={`${label}: ${percent(status)} %`}
            />
        </div>
    );

    const { currentYear, priorYear, projection } = monitor;
    const warning = (() => {
        if (currentYear.level === "exceeded") return { title: t("ku.exceededTitle"), text: t("ku.exceededText") };
        if (priorYear.level === "exceeded") return { title: t("ku.priorExceededTitle"), text: t("ku.priorExceededText") };
        if (currentYear.level === "warn90")
            return { title: t("ku.warn90Title"), text: t("ku.warnText").replace("{remaining}", money(currentYear.remaining)) };
        if (currentYear.level === "warn80")
            return { title: t("ku.warn80Title"), text: t("ku.warnText").replace("{remaining}", money(currentYear.remaining)) };
        if (projection.exceeds)
            return { title: t("ku.projectionTitle"), text: t("ku.projectionText").replace("{amount}", money(projection.yearEnd)) };
        return null;
    })();
    const severe = currentYear.level === "exceeded" || priorYear.level === "exceeded";

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                    <Scale className="size-4 text-muted-foreground" aria-hidden="true" />
                    {t("ku.title")}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                {row(t("ku.currentYear").replace("{year}", String(monitor.year)), currentYear)}
                {row(t("ku.priorYear").replace("{year}", String(monitor.year - 1)), priorYear)}

                <p className="text-sm text-muted-foreground">
                    {t("ku.projection")
                        .replace("{year}", String(monitor.year))
                        .replace("{amount}", money(projection.yearEnd))}
                </p>

                {warning && (
                    <Alert variant={severe ? "destructive" : "default"}>
                        <AlertTriangle />
                        <AlertTitle>{warning.title}</AlertTitle>
                        <AlertDescription>{warning.text}</AlertDescription>
                    </Alert>
                )}

                <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                        {t("ku.basis")}{" "}
                        <Link href="/tools/kleinunternehmer-rechner" className="font-medium text-primary underline-offset-4 hover:underline">
                            {t("ku.calculatorLink")}
                        </Link>
                    </span>
                </p>
            </CardContent>
        </Card>
    );
}
