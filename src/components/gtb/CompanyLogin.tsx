"use client";

import { useEffect, useState } from "react";
import AuthShell from "@/components/auth/AuthShell";
import GtbSignIn from "@/components/gtb/GtbSignIn";
import { useLanguage } from "@/contexts/LanguageContext";
import { safeNext } from "@/lib/safeNext";
import { clearAllCaches } from "@/store";

/** Sign-in page of an installation without passwords. Each company opens its account at its own address. */
export default function CompanyLogin({ atCompany }: { atCompany: boolean }) {
    const { language } = useLanguage();
    const l = (de: string, en: string) => (language === "de" ? de : en);
    const [company, setCompany] = useState<string | null>(null);

    useEffect(() => {
        if (!atCompany) return;
        fetch("/api/auth/gtb")
            .then((response) => (response.ok ? response.json() : null))
            .then((body) => setCompany(body?.company ?? null))
            .catch(() => undefined);
    }, [atCompany]);

    return (
        <AuthShell
            mode="login"
            registration={false}
            title={l("Anmelden", "Log in")}
            subtitle={!atCompany ? l("Jedes Unternehmen hat hier seine eigene Adresse.", "Every company has its own address here.")
                : company ? l(`Konto von ${company}`, `Account of ${company}`)
                : l("Mit dem gekoppelten Handy, ohne Passwort.", "With your paired phone, without a password.")}
        >
            {atCompany ? (
                <>
                    {/* A full page load, so nothing of an earlier account stays in memory. */}
                    <GtbSignIn language={language} company={company} onSignedIn={() => {
                        clearAllCaches();
                        window.location.assign(safeNext(new URLSearchParams(window.location.search).get("next")));
                    }} />
                    <p className="mt-4 text-center text-sm text-muted-foreground">
                        {l("Mitarbeiter brauchen das Recht „In Rechly anmelden“. Die Inhaberperson vergibt es in GTB LAB für Windows.",
                            "Employees need the right “In Rechly anmelden”. The owner grants it in GTB LAB for Windows.")}
                    </p>
                </>
            ) : (
                <p className="text-sm">
                    {l("Bitte öffnen Sie die Adresse Ihres Unternehmens und melden Sie sich dort mit dem GTB-Handy an.",
                        "Please open the address of your company and sign in there with your GTB phone.")}
                </p>
            )}
        </AuthShell>
    );
}
