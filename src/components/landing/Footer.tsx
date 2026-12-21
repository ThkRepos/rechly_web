"use client";

import { CirclePlay, Code2, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { getRepoUrl, OMR_REVIEWS_URL, YOUTUBE_CHANNEL_URL } from "@/lib/env";
import s from "./footer.module.css";

const repoUrl = getRepoUrl();

export default function Footer() {
    const { language, t } = useLanguage();
    const l = (de: string, en: string) => (language === "de" ? de : en);

    const columns: Array<{ heading: string; links: Array<{ href: string; label: string; external?: boolean }> }> = [
        {
            heading: t("footer.product"),
            links: [
                { href: "/features", label: t("nav.features") },
                { href: "/rechnung-schreiben", label: l("Rechnung schreiben", "Create invoice") },
                { href: "/e-rechnung-software", label: l("E-Rechnung", "E-invoicing") },
                { href: "/desktop", label: "Desktop (offline)" },
                { href: "/mcp", label: l("KI & MCP", "AI & MCP") },
                { href: "/login", label: l("Anmelden", "Log in") },
            ],
        },
        {
            heading: l("Ressourcen", "Resources"),
            links: [
                { href: "/hilfe", label: l("Hilfe & Anleitungen", "Help (German)") },
                { href: "/tutorials", label: l("Video-Tutorials", "Video tutorials (German)") },
                { href: "/tools", label: l("Kostenlose Tools", "Free tools") },
                { href: "/vorlagen", label: l("Rechnungsvorlagen", "Invoice templates") },
                { href: "/lexikon", label: l("Steuer-Lexikon", "Business glossary") },
                { href: "/lexoffice-alternative", label: l("lexoffice Alternative", "lexoffice alternative") },
                { href: "/sevdesk-alternative", label: l("sevdesk Alternative", "sevdesk alternative") },
            ],
        },
        {
            heading: l("Ratgeber & Vorlagen", "Guides & templates"),
            links: [
                { href: "/kleinunternehmer-rechnung", label: l("Kleinunternehmer-Rechnung (§\u00a019\u00a0UStG)", "Small-business invoice (§\u00a019\u00a0UStG)") },
                { href: "/rechnungssoftware-fuer-freelancer", label: l("Rechnungssoftware für Freelancer & Freiberufler", "Invoicing software for freelancers") },
                { href: "/rechnung-fuer-kleinunternehmer-erstellen", label: l("Rechnung für Kleinunternehmer erstellen", "Create a small-business invoice") },
                { href: "/kostenlose-rechnungssoftware", label: l("Kostenlose Rechnungssoftware (Vollversion)", "Free invoicing software (full version)") },
            ],
        },
        {
            heading: t("footer.legal"),
            links: [
                { href: "/impressum", label: t("footer.impressum") },
                { href: "/datenschutz", label: t("footer.privacy") },
                { href: "/agb", label: t("footer.terms") },
                { href: "/konto-loeschen", label: l("Konto löschen", "Delete account") },
                { href: "/cookies", label: t("footer.cookies") },
                { href: "/vertrauen", label: t("footer.trust") },
                { href: "/open-source", label: "Open Source" },
            ],
        },
    ];

    return (
        <footer className={s.footer}>
            <div className={s.inner}>
                <div className={s.top}>
                    <div className={s.brandCol}>
                        <Link href="/" aria-label="Rechly Startseite" className={s.brand}>
                            <Image src="/logo.png" alt="" width={28} height={28} />
                            <span>
                                Rechly<span className={s.dot}>.</span>
                            </span>
                        </Link>
                        <p className={s.tagline}>{t("footer.tagline")}</p>
                        <p className={s.claim}>
                            {l(
                                "Kostenlos und Open Source: Rechnungen, E-Rechnungen, Angebote & Terminbuchung — ohne Abo.",
                                "Free and open source: invoices, e-invoices, quotes & booking — no subscription.",
                            )}
                        </p>
                        <Link href="/register" className={s.cta}>
                            {l("Kostenlos starten", "Start free")}
                        </Link>
                        <div className={s.contact}>
                            <p className={s.contactHint}>{t("footer.contactHint")}</p>
                            <a href="mailto:admin@rechly.de" className={s.mail}>
                                admin@rechly.de
                            </a>
                            <a href={repoUrl} target="_blank" rel="noopener noreferrer" className={s.github}>
                                <Code2 aria-hidden="true" /> {l("Quellcode auf GitHub", "Source code on GitHub")}
                                <span className={s.srOnly}>{l(" (neuer Tab)", " (new tab)")}</span>
                            </a>
                            <a href={YOUTUBE_CHANNEL_URL} target="_blank" rel="noopener noreferrer" className={s.github}>
                                <CirclePlay aria-hidden="true" /> {l("Videos auf YouTube", "Videos on YouTube (German)")}
                                <span className={s.srOnly}>{l(" (neuer Tab)", " (new tab)")}</span>
                            </a>
                            <a href={OMR_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className={s.github}>
                                <Star aria-hidden="true" /> {l("Auf OMR Reviews bewerten", "Review on OMR Reviews")}
                                <span className={s.srOnly}>{l(" (neuer Tab)", " (new tab)")}</span>
                            </a>
                        </div>
                    </div>

                    {columns.map((col) => (
                        <nav key={col.heading} aria-label={col.heading} className={s.col}>
                            <h3>{col.heading}</h3>
                            {col.links.map((link) => (
                                <Link key={link.href + link.label} href={link.href}>
                                    {link.label}
                                </Link>
                            ))}
                        </nav>
                    ))}

                </div>

                <div className={s.bottom}>
                    <span>© {new Date().getFullYear()} Rechly</span>
                    <span>{l("Open Source unter AGPL-3.0 · Selbst hostbar · Daten jederzeit exportierbar", "Open source under AGPL-3.0 · Self-hostable · Export your data anytime")}</span>
                </div>
            </div>
        </footer>
    );
}
