"use client";

import Image from "next/image";
import Link from "next/link";
import { Check, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { getRepoUrl } from "@/lib/env";
import s from "./auth.module.css";

const repoUrl = getRepoUrl();

export default function AuthShell({
    mode,
    title,
    subtitle,
    children,
    footer,
    registration = true,
}: {
    mode: "login" | "register" | "reset";
    title: string;
    subtitle: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    /** False where no new account can be created. */
    registration?: boolean;
}) {
    const { language } = useLanguage();
    const l = (de: string, en: string) => (language === "de" ? de : en);

    const points =
        language === "de"
            ? [
                  "Rechnungen, Angebote und E-Rechnungen (XRechnung, ZUGFeRD)",
                  "Kleinunternehmerregelung, GiroCode und DATEV-Export für die Steuerberatung",
                  "Server bei Hetzner in Helsinki (EU), Ihre Daten jederzeit als Export",
                  "Kostenlos und Open Source (AGPL-3.0): Code prüfen oder selbst hosten",
              ]
            : [
                  "Invoices, quotes and e-invoices (XRechnung, ZUGFeRD)",
                  "Small-business VAT rule, GiroCode and DATEV export for your tax adviser",
                  "Servers at Hetzner in Helsinki (EU), export your data at any time",
                  "Free and open source (AGPL-3.0): audit the code or self-host",
              ];

    return (
        <div className={s.root}>
            <aside className={s.panel} aria-hidden={mode === "reset" ? undefined : true}>
                <Link href="/" className={s.brand} tabIndex={-1}>
                    <Image src="/logo.png" alt="" width={34} height={34} priority />
                    <span>
                        Rechly<span className={s.dot}>.</span>
                    </span>
                </Link>

                <div className={s.panelCopy}>
                    <p className={s.panelKicker}>
                        {l("Für Selbstständige und kleine Unternehmen", "For freelancers and small businesses")}
                    </p>
                    <p className={s.panelHeadline}>
                        {l(
                            "Rechnungen, Angebote und Kunden an einem Ort.",
                            "Invoices, quotes and clients in one place.",
                        )}
                    </p>
                    <ul className={s.points}>
                        {points.map((point) => (
                            <li key={point}>
                                <span className={s.check}>
                                    <Check size={13} strokeWidth={3} />
                                </span>
                                {point}
                            </li>
                        ))}
                    </ul>
                </div>

                <figure className={s.preview} aria-hidden="true">
                    <div className={s.previewBar}>
                        <span className={s.previewMark}>R</span>
                        <strong>Rechly</strong>
                        <span className={s.previewBadge}>{l("Entwurf", "Draft")}</span>
                    </div>
                    <div className={s.previewBody}>
                        <div className={s.previewTitle}>
                            {l("Rechnung", "Invoice")} <span>RE-2026-0042</span>
                        </div>
                        <div className={s.previewLine}>
                            <span>{l("Webdesign", "Web design")}</span>
                            <strong>1.200,00 €</strong>
                        </div>
                        <div className={s.previewLine}>
                            <span>{l("Beratung", "Consulting")}</span>
                            <strong>480,00 €</strong>
                        </div>
                        <div className={s.previewTotal}>
                            <span>{l("Gesamtbetrag", "Total")}</span>
                            <strong>1.999,20 €</strong>
                        </div>
                        <div className={s.previewFormats}>
                            <span>PDF</span>
                            <span>XRechnung</span>
                            <span>ZUGFeRD</span>
                            <span>DATEV</span>
                        </div>
                    </div>
                </figure>

                <p className={s.panelFoot}>
                    <strong>{l("Rechly ist kostenlos und Open Source.", "Rechly is free and open source.")}</strong>{" "}
                    <a href={repoUrl} target="_blank" rel="noopener noreferrer">
                        {l("Quellcode auf GitHub", "Source code on GitHub")}
                    </a>
                    {" · "}
                    <Link href="/vertrauen" target="_blank">
                        {l("Wo Ihre Daten liegen", "Where your data lives")}
                    </Link>
                </p>
            </aside>

            <main className={s.main}>
                <div className={s.mobileBrand}>
                    <Link href="/" className={s.brandDark}>
                        <Image src="/logo.png" alt="" width={30} height={30} priority />
                        <span>
                            Rechly<span className={s.dot}>.</span>
                        </span>
                    </Link>
                    <nav className={s.mobileNav} aria-label="Auth">
                        {mode !== "login" && <Link href="/login">{l("Anmelden", "Log in")}</Link>}
                        {mode !== "register" && registration && (
                            <Link href="/register">{l("Konto erstellen", "Sign up")}</Link>
                        )}
                    </nav>
                </div>

                <div className={s.card}>
                    <h1 className={s.title}>{title}</h1>
                    <p className={s.subtitle}>{subtitle}</p>
                    {children}
                    {footer}
                </div>

                <p className={s.legal}>
                    <ShieldCheck size={14} aria-hidden />
                    <span>
                        {l(
                            "Kostenlos, keine Kreditkarte. Server in Helsinki (EU), Export jederzeit.",
                            "Free, no credit card. Servers in Helsinki (EU), export at any time.",
                        )}{" "}
                        <Link href="/vertrauen" target="_blank">
                            {l("Mehr zum Datenschutz", "More on privacy")}
                        </Link>
                    </span>
                </p>
            </main>
        </div>
    );
}
