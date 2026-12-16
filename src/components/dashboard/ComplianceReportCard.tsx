"use client";

import { buildComplianceReport, type ComplianceInvoiceInput } from "@/lib/core";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { ChevronRight, CircleAlert, CircleCheck, CircleX, ShieldCheck } from "lucide-react";

type Check = ReturnType<typeof buildComplianceReport>["checks"][number];

const severityStyle = {
    pass: { icon: CircleCheck, className: "text-emerald-600 dark:text-emerald-400" },
    warn: { icon: CircleAlert, className: "text-amber-600 dark:text-amber-400" },
    fail: { icon: CircleX, className: "text-destructive" },
} as const;

function CheckRow({ check, label }: { check: Check; label: string }) {
    const style = severityStyle[check.severity];
    const Icon = style.icon;
    return (
        <li className="flex items-start gap-2.5">
            <Icon className={cn("mt-0.5 size-4 shrink-0", style.className)} aria-hidden />
            <span className="min-w-0">
                {check.label}
                <span className="sr-only"> ({label})</span>
                {check.detail ? (
                    <span className="mt-0.5 block text-xs text-muted-foreground">{check.detail}</span>
                ) : null}
            </span>
        </li>
    );
}

/**
 * Open points first; the points that are fine fold into one line, so the
 * card stays short when an invoice is complete.
 */
export function ComplianceReportCard(props: ComplianceInvoiceInput) {
    const { language } = useLanguage();
    const isDe = language !== "en";
    const report = buildComplianceReport(props);
    const severityLabel = (check: Check) =>
        check.severity === "pass" ? "OK" : check.severity === "warn" ? (isDe ? "Hinweis" : "Warning") : (isDe ? "Fehlt" : "Missing");

    const open = report.checks.filter((check) => check.severity !== "pass");
    const passed = report.checks.filter((check) => check.severity === "pass");

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="size-4 text-primary" />
                    {isDe ? "Compliance-Checkliste" : "Compliance checklist"}
                </CardTitle>
                <Badge variant="outline" className="tabular-nums">{report.score} %</Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">{report.summary}</p>
                {open.length > 0 && (
                    <ul className="flex flex-col gap-2 text-sm">
                        {open.map((check) => <CheckRow key={check.id} check={check} label={severityLabel(check)} />)}
                    </ul>
                )}
                {passed.length > 0 && (
                    <details className="group text-sm">
                        <summary className="flex cursor-pointer list-none items-center gap-2.5 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                            <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                            {isDe
                                ? `${passed.length} ${passed.length === 1 ? "Prüfpunkt" : "Prüfpunkte"} in Ordnung`
                                : `${passed.length} ${passed.length === 1 ? "check" : "checks"} passed`}
                            <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
                        </summary>
                        <ul className="mt-2 flex flex-col gap-1.5 pl-0.5">
                            {passed.map((check) => <CheckRow key={check.id} check={check} label={severityLabel(check)} />)}
                        </ul>
                    </details>
                )}
                <p className="text-xs text-muted-foreground">
                    {isDe
                        ? "Keine KoSIT-/veraPDF-Zertifizierung — nur eine Produkt-Checkliste."
                        : "Not a KoSIT/veraPDF certificate — product readiness checklist only."}
                </p>
            </CardContent>
        </Card>
    );
}
