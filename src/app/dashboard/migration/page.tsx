"use client";
import HelpLink from "@/components/dashboard/HelpLink";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import MigrationWizard from "@/components/dashboard/MigrationWizard";
import { useLanguage } from "@/contexts/LanguageContext";
import type { MigrationSourceId } from "@/lib/migration/importer";

function MigrationPageContent() {
    const { language } = useLanguage();
    const isDe = language === "de";
    const searchParams = useSearchParams();
    const rawSource = searchParams.get("source") as MigrationSourceId | null;

    const validSources: MigrationSourceId[] = [
        "lexoffice",
        "sevdesk",
        "fastbill",
        "papierkram",
        "datev",
        "einvoice",
        "rechly_backup",
        "generic",
    ];
    const initialSource: MigrationSourceId =
        rawSource && validSources.includes(rawSource) ? rawSource : "lexoffice";

    return (
        <div className="space-y-6">
            <div>
                <p className="text-sm text-muted-foreground">
                    {isDe
                        ? "Wechseln Sie in wenigen Minuten von Lexware Office (lexoffice), sevdesk, FastBill, Papierkram oder DATEV zu Rechly – inklusive Kunden, Produkten, Rechnungen, E-Rechnungen und Komplett-Backup."
                        : "Switch from Lexware Office (lexoffice), sevdesk, FastBill, Papierkram, or DATEV to Rechly in minutes — including clients, products, invoices, e-invoices, and full backup."}
                </p>
            </div>

            <HelpLink href="/hilfe/datensicherung-und-umzug" label="Sicherung und Umzug Schritt für Schritt" />
            <MigrationWizard initialSource={initialSource} />
        </div>
    );
}

export default function MigrationPage() {
    return (
        <Suspense fallback={null}>
            <MigrationPageContent />
        </Suspense>
    );
}
