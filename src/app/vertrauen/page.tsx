"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import { getContactEmail, getRepoUrl, getSiteUrl, OMR_REVIEWS_URL } from "@/lib/env";

/**
 * Trust page. Every statement here is backed by the repository, the
 * deployment configuration or a check of the live system; the comment
 * above each section names the evidence. Facts that are not proven
 * (backups, disk encryption) are left out on purpose — do not add them
 * without confirmation from the operator.
 */

interface LinkItem {
    label: string;
    href: string;
}
interface Section {
    /** Facts about the official rechly.de deployment; hidden on self-hosted instances. */
    officialOnly?: boolean;
    title: string;
    paragraphs?: string[];
    items?: string[];
    links?: LinkItem[];
}

const repoUrl = getRepoUrl();
const contactEmail = getContactEmail();
const repoFile = (path: string) => `${repoUrl}/blob/main/${path}`;

/** Hosting and provider facts are only true for the official instance. */
const isOfficialInstance = (() => {
    try {
        return new URL(getSiteUrl()).hostname === "rechly.de";
    } catch {
        return false;
    }
})();

const selfHostedNote: Record<"de" | "en", Section> = {
    de: {
        title: "Hosting und Dienstleister",
        paragraphs: [
            "Diese Rechly-Instanz wird nicht vom Rechly-Projekt betrieben. Wo sie gehostet wird und welche Dienstleister beteiligt sind, erfährst du vom Betreiber dieser Instanz (siehe Impressum).",
        ],
        links: [{ label: "Impressum", href: "/impressum" }],
    },
    en: {
        title: "Hosting and service providers",
        paragraphs: [
            "This Rechly instance is not operated by the Rechly project. Ask the operator of this instance where it is hosted and which service providers are involved (see Imprint).",
        ],
        links: [{ label: "Imprint", href: "/impressum" }],
    },
};

const content: Record<"de" | "en", { title: string; intro: string; sections: Section[]; lastUpdated: string }> = {
    de: {
        title: "Vertrauen & Sicherheit",
        intro:
            "Diese Seite beschreibt, wo Rechly läuft, wer beteiligt ist und wie deine Daten geschützt werden. Hier steht nur, was sich am Quellcode, an der Konfiguration oder am laufenden System nachprüfen lässt.",
        sections: [
            // Evidence: operator statement (Dec 2026); the rechly.de IP is in Hetzner's CLOUD-HEL1 network (RIPE, FI).
            {
                officialOnly: true,
                title: "1. Hosting",
                paragraphs: [
                    "Die Rechly-Webanwendung, die Datenbank (Appwrite) und der Dateispeicher laufen auf einem eigenen Server der Hetzner Online GmbH im Rechenzentrum Helsinki (Finnland). Die Daten bleiben damit in der Europäischen Union.",
                ],
            },
            // Evidence: Resend account (sending domain in eu-west-1, open and click tracking off); no analytics ID set on rechly.de; code paths for AI and VIES.
            {
                officialOnly: true,
                title: "2. Beteiligte Dienstleister",
                items: [
                    "Hetzner Online GmbH: Server und Speicher (Helsinki, Finnland).",
                    "Resend (US-Anbieter): Versand von System-E-Mails wie Bestätigung, Passwort-Zurücksetzen und Terminnachrichten über die EU-Region Irland, ohne Öffnungs- oder Klick-Tracking.",
                ],
                paragraphs: [
                    // Evidence: DPA with Hetzner Online GmbH under Art. 28 GDPR, concluded 13.12.2026 (held by the operator); Resend DPA at resend.com/legal/dpa (part of its terms, sections 6 and 11).
                    "Mit der Hetzner Online GmbH besteht ein Auftragsverarbeitungsvertrag nach Art. 28 DSGVO. Für Resend gilt dessen Auftragsverarbeitungsvereinbarung als Teil der Nutzungsbedingungen. Resend verarbeitet Daten nach eigenen Angaben auch in den USA, gestützt auf die EU-Standardvertragsklauseln und das EU-US Data Privacy Framework.",
                    "Rechly nutzt keine Analyse-, Tracking- oder Werbedienste. Weitere Empfänger gibt es nur, wenn du eine freiwillige Funktion einschaltest: der von dir gewählte KI-Anbieter mit deinem eigenen API-Schlüssel, oder das EU-System VIES bei der Prüfung einer USt-IdNr.",
                ],
                links: [{ label: "Datenschutzerklärung", href: "/datenschutz" }],
            },
            // Evidence: HSTS header on rechly.de and in next.config.ts; httpOnly session cookie (appwrite-server.ts); AES-256-GCM for AI keys (server/ai.ts); SHA-256 token hashes (mcp/store.ts).
            {
                title: "3. Verschlüsselung und Zugangsschutz",
                items: [
                    "Übertragung: rechly.de ist nur über HTTPS erreichbar; der Browser wird per HSTS angewiesen, immer HTTPS zu nutzen.",
                    "Passwörter: Die Anmeldung läuft über Appwrite. Passwörter werden dort nur als Hash gespeichert, nicht im Klartext.",
                    "Sitzung: Das Anmelde-Cookie ist für Skripte im Browser nicht lesbar (httpOnly) und wird nur über HTTPS gesendet.",
                    "KI-Schlüssel: Ein hinterlegter API-Schlüssel wird mit AES-256-GCM verschlüsselt gespeichert.",
                    "Zugriffs-Token für KI-Assistenten (MCP): gespeichert wird nur ein SHA-256-Hash, nicht das Token selbst.",
                    "Zugriff auf Daten: Jede Abfrage wird auf dem Server auf dein Konto beschränkt.",
                ],
            },
            // Evidence: docs/COMPLIANCE_VALIDATION.md, docs/validation/*, CI job "E-invoice validation".
            {
                title: "4. Geprüfte E-Rechnungen",
                paragraphs: [
                    "Die von Rechly erzeugten E-Rechnungen werden mit frei verfügbaren Prüfwerkzeugen getestet: XRechnung mit dem KoSIT-Validator, ZUGFeRD-PDFs mit Mustang und veraPDF (PDF/A-3). Die Prüfberichte und die genauen Versionen liegen offen im Repository. Bei jeder Änderung am Code laufen die automatischen Tests und die E-Rechnungsprüfung erneut.",
                    "Rechly ist nicht zertifiziert, auch nicht nach GoBD. Die Prüfungen betreffen das Dateiformat, nicht die inhaltliche oder steuerliche Richtigkeit einer Rechnung.",
                ],
                links: [
                    { label: "Prüfdokumentation (COMPLIANCE_VALIDATION.md)", href: repoFile("docs/COMPLIANCE_VALIDATION.md") },
                    { label: "Prüfberichte im Repository", href: `${repoUrl}/tree/main/docs/validation` },
                    { label: "Automatische Tests (GitHub Actions)", href: `${repoUrl}/actions` },
                    { label: "E-Rechnung selbst prüfen", href: "/tools/e-rechnung-validator" },
                ],
            },
            // Evidence: LICENSE (AGPL-3.0), docs/SELF_HOSTING.md, /desktop.
            {
                title: "5. Open Source und Selbsthosting",
                paragraphs: [
                    "Der gesamte Quellcode ist unter der AGPL-3.0 öffentlich. Du kannst nachlesen, was mit deinen Daten geschieht, Rechly auf einem eigenen Server betreiben oder mit Rechly Desktop ganz ohne Server arbeiten.",
                ],
                links: [
                    { label: "Quellcode auf GitHub", href: repoUrl },
                    { label: "Anleitung zum Selbsthosting", href: repoFile("docs/SELF_HOSTING.md") },
                    { label: "Rechly Desktop", href: "/desktop" },
                ],
            },
            // Evidence: /api/migration/backup (scope), export routes, docs/ACCOUNT_DELETION.md.
            {
                title: "6. Datenexport und Kontolöschung",
                items: [
                    "Export: Rechnungen als PDF, XRechnung und ZUGFeRD, Buchungsdaten als DATEV-Datei, sowie ein JSON-Backup von Firmendaten, Kunden, Produkten, Rechnungen, Angeboten und Ausgaben.",
                    "Löschung: Unter Einstellungen → Konto → Konto löschen entfernst du dein Konto und alle zugehörigen Daten sofort und selbstständig.",
                ],
                paragraphs: [
                    "Rechly ersetzt nicht dein eigenes Archiv. Exportiere deine Unterlagen regelmäßig und bewahre sie so auf, wie es deine gesetzlichen Aufbewahrungspflichten verlangen.",
                ],
                links: [{ label: "So funktioniert die Kontolöschung", href: repoFile("docs/ACCOUNT_DELETION.md") }],
            },
            // Evidence: operator decision (Dec 2026), SECURITY.md.
            {
                title: "7. Sicherheitslücke melden",
                paragraphs: [
                    `Wenn du eine Sicherheitslücke findest, schreibe bitte an ${contactEmail} und nicht in ein öffentliches Issue. Hilfreich sind eine Beschreibung, die Schritte zum Nachstellen und deine Einschätzung der Auswirkung.`,
                ],
                links: [{ label: "Sicherheitsrichtlinie (SECURITY.md)", href: repoFile("SECURITY.md") }],
            },
            // Evidence: public OMR Reviews profile (listed Dec 2026); OMR Reviews vendor terms § 6-7 (vendors may ask for reviews; paid or own reviews are not allowed).
            {
                title: "8. Erfahrungen anderer Nutzer",
                paragraphs: [
                    "Rechly ist bei OMR Reviews gelistet, einer unabhängigen Bewertungsplattform für Software. Dort kannst du lesen, wie andere Rechly erleben, und selbst eine ehrliche Bewertung schreiben, ob positiv oder kritisch. Für Bewertungen gibt es von uns keine Gegenleistung.",
                ],
                links: [{ label: "Rechly auf OMR Reviews", href: OMR_REVIEWS_URL }],
            },
        ],
        lastUpdated: "Stand: Dezember 2026",
    },
    en: {
        title: "Trust & Security",
        intro:
            "This page describes where Rechly runs, who is involved and how your data is protected. It only states what can be checked in the source code, the configuration or the running system.",
        sections: [
            {
                officialOnly: true,
                title: "1. Hosting",
                paragraphs: [
                    "The Rechly web application, the database (Appwrite) and the file storage run on our own server operated by Hetzner Online GmbH in its Helsinki data center (Finland). Your data therefore stays in the European Union.",
                ],
            },
            {
                officialOnly: true,
                title: "2. Service providers involved",
                items: [
                    "Hetzner Online GmbH: server and storage (Helsinki, Finland).",
                    "Resend (US provider): system emails such as verification, password reset and appointment messages through its EU region Ireland, without open or click tracking.",
                ],
                paragraphs: [
                    "A data processing agreement under Article 28 GDPR is in place with Hetzner Online GmbH. For Resend, its Data Processing Addendum applies as part of its terms of service. According to Resend, it also processes data in the United States, based on the EU Standard Contractual Clauses and the EU-US Data Privacy Framework.",
                    "Rechly uses no analytics, tracking or advertising services. There are further recipients only if you switch on an optional feature: the AI provider you choose with your own API key, or the EU's VIES system when you check a VAT ID.",
                ],
                links: [{ label: "Privacy policy", href: "/datenschutz" }],
            },
            {
                title: "3. Encryption and access protection",
                items: [
                    "In transit: rechly.de is reachable over HTTPS only; HSTS tells the browser to always use HTTPS.",
                    "Passwords: sign-in is handled by Appwrite, which stores passwords only as a hash, never in plain text.",
                    "Session: the sign-in cookie cannot be read by scripts in the browser (httpOnly) and is sent over HTTPS only.",
                    "AI keys: a saved API key is stored encrypted with AES-256-GCM.",
                    "Access tokens for AI assistants (MCP): only a SHA-256 hash is stored, not the token itself.",
                    "Data access: every query is limited to your account on the server.",
                ],
            },
            {
                title: "4. Validated e-invoices",
                paragraphs: [
                    "The e-invoices Rechly creates are tested with freely available validators: XRechnung with the KoSIT validator, ZUGFeRD PDFs with Mustang and veraPDF (PDF/A-3). The reports and exact versions are public in the repository. The automated tests and the e-invoice validation run again on every code change.",
                    "Rechly is not certified, including under GoBD. The checks cover the file format, not whether an invoice is correct in content or for tax purposes.",
                ],
                links: [
                    { label: "Validation documentation (COMPLIANCE_VALIDATION.md)", href: repoFile("docs/COMPLIANCE_VALIDATION.md") },
                    { label: "Validation reports in the repository", href: `${repoUrl}/tree/main/docs/validation` },
                    { label: "Automated tests (GitHub Actions)", href: `${repoUrl}/actions` },
                    { label: "Validate an e-invoice yourself", href: "/tools/e-rechnung-validator" },
                ],
            },
            {
                title: "5. Open source and self-hosting",
                paragraphs: [
                    "All source code is public under the AGPL-3.0. You can read what happens to your data, run Rechly on your own server, or work without any server using Rechly Desktop.",
                ],
                links: [
                    { label: "Source code on GitHub", href: repoUrl },
                    { label: "Self-hosting guide", href: repoFile("docs/SELF_HOSTING.md") },
                    { label: "Rechly Desktop", href: "/desktop" },
                ],
            },
            {
                title: "6. Data export and account deletion",
                items: [
                    "Export: invoices as PDF, XRechnung and ZUGFeRD, booking data as a DATEV file, and a JSON backup of company data, customers, products, invoices, quotes and expenses.",
                    "Deletion: under Settings → Account → Delete account you remove your account and all its data immediately and on your own.",
                ],
                paragraphs: [
                    "Rechly does not replace your own archive. Export your records regularly and keep them as your statutory retention duties require.",
                ],
                links: [{ label: "How account deletion works", href: repoFile("docs/ACCOUNT_DELETION.md") }],
            },
            {
                title: "7. Reporting a vulnerability",
                paragraphs: [
                    `If you find a security vulnerability, please write to ${contactEmail} instead of opening a public issue. A description, steps to reproduce and your view of the impact are helpful.`,
                ],
                links: [{ label: "Security policy (SECURITY.md)", href: repoFile("SECURITY.md") }],
            },
            {
                title: "8. What other users say",
                paragraphs: [
                    "Rechly is listed on OMR Reviews, an independent software review platform. There you can read how others experience Rechly and write an honest review yourself, positive or critical. We offer nothing in return for reviews.",
                ],
                links: [{ label: "Rechly on OMR Reviews (German)", href: OMR_REVIEWS_URL }],
            },
        ],
        lastUpdated: "Last updated: December 2026",
    },
};

export default function VertrauenPage() {
    const { language } = useLanguage();
    const t = content[language];
    const sections = isOfficialInstance
        ? t.sections
        : [selfHostedNote[language], ...t.sections.filter((section) => !section.officialOnly)];

    return (
        <div style={{ minHeight: "100vh", background: "#fff" }}>
            <Navbar />

            <main style={{ paddingTop: 100, paddingBottom: 60, paddingLeft: 24, paddingRight: 24, maxWidth: 760, margin: "0 auto" }}>
                <Card className="legal-prose" style={{ borderRadius: 10 }}>
                    <CardContent>
                        <h1 className="text-3xl font-bold" style={{ marginBottom: 12 }}>
                            {t.title}
                        </h1>
                        <p style={{ fontSize: 15, color: "#475569" }}>{t.intro}</p>

                        {sections.map((section) => (
                            <section key={section.title}>
                                <h2>{section.title}</h2>
                                {section.items && (
                                    <ul style={{ fontSize: 15, paddingLeft: 20, listStyle: "disc" }}>
                                        {section.items.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                )}
                                {section.paragraphs?.map((text) => (
                                    <p key={text} style={{ fontSize: 15 }}>
                                        {text}
                                    </p>
                                ))}
                                {section.links && (
                                    <ul style={{ fontSize: 14, paddingLeft: 0, listStyle: "none", display: "grid", gap: 4 }}>
                                        {section.links.map((link) => (
                                            <li key={link.href}>
                                                {link.href.startsWith("/") ? (
                                                    <Link href={link.href} className="text-primary underline-offset-4 hover:underline">
                                                        {link.label} →
                                                    </Link>
                                                ) : (
                                                    <a href={link.href} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-4 hover:underline">
                                                        {link.label} ↗
                                                    </a>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>
                        ))}

                        <span className="text-muted-foreground" style={{ fontSize: 13, marginTop: 24, display: "block" }}>
                            {t.lastUpdated}
                        </span>
                    </CardContent>
                </Card>
            </main>

            <Footer />
        </div>
    );
}
