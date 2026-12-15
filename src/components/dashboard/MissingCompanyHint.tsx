"use client";

import Link from "next/link";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

interface MissingCompanyHintProps {
    /** Open the settings in a new tab so a half-filled form on this page is not left. */
    newTab?: boolean;
    className?: string;
}

/**
 * Shown where an invoice is written or printed while the sender details are still empty.
 * New users can reach the invoice form before they have opened the settings once.
 */
export default function MissingCompanyHint({ newTab = false, className }: MissingCompanyHintProps) {
    const { t } = useLanguage();
    return (
        <div
            role="status"
            className={cn(
                "flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50/70 px-4 py-3 text-left sm:flex-row sm:items-center dark:border-amber-800 dark:bg-amber-950/30",
                className,
            )}
        >
            <Building2 className="hidden size-5 shrink-0 text-amber-600 sm:block dark:text-amber-400" aria-hidden />
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{t("company.missingTitle")}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{t("company.missingText")}</p>
            </div>
            <Button type="button" variant="outline" size="sm" asChild className="self-start sm:self-center">
                <Link href="/dashboard/settings" {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>
                    {t("company.missingAction")}
                </Link>
            </Button>
        </div>
    );
}
