"use client";

import Link from "next/link";
import AccessCard from "@/components/advisor/AccessCard";
import PackageCard from "@/components/advisor/PackageCard";
import { useLanguage } from "@/contexts/LanguageContext";
import { isAdvisorEnabled, isInboxEnabled } from "@/lib/features";

/** Hand-over to the tax adviser: the monthly package and, where enabled, read-only access. */
export default function AdvisorPage() {
    const { t } = useLanguage();
    const accessEnabled = isAdvisorEnabled();
    return (
        <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{accessEnabled ? t("advisor.subtitle") : t("advisor.subtitlePackageOnly")}</p>
            <PackageCard endpoint="/api/reports/advisor-package" inboxEnabled={isInboxEnabled()} />
            {accessEnabled && <AccessCard />}
            {accessEnabled && (
                <p className="text-sm text-muted-foreground">
                    {t("advisor.forAdvisers")} <Link href="/dashboard/mandanten" className="underline underline-offset-2">{t("advisor.forAdvisersLink")}</Link>
                </p>
            )}
        </div>
    );
}
