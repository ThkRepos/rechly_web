import React from "react";
import Link from "next/link";
import Image, { getImageProps } from "next/image";
import type { Metadata } from "next";
import {
    Download,
    ShieldCheck,
    HardDrive,
    FileCode2,
    CheckCircle2,
    MinusCircle,
    ArrowRight,
    Globe,
    Lock,
    Cpu,
    FileSpreadsheet,
    QrCode,
    HelpCircle,
    ChevronRight,
    Layers,
    Plus,
    Code2,
} from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import DownloadSection from "@/components/landing/sections/DownloadSection";
import { createPageMetadata } from "@/lib/seo";
import { getSiteUrl } from "@/lib/env";
import s from "./desktop.module.css";

const siteUrl = getSiteUrl();
const path = "/desktop";

// Real screenshots of Rechly Desktop with demo data (Musterfirma GmbH).
const SHOTS = {
    overview: { src: "/images/desktop/rechly-desktop-uebersicht.webp", width: 1600, height: 1000 },
    overviewMobile: { src: "/images/desktop/rechly-desktop-uebersicht-mobil.webp", width: 1200, height: 656 },
    invoices: { src: "/images/desktop/rechly-desktop-rechnungsliste.webp", width: 1600, height: 966 },
    pdf: { src: "/images/desktop/rechly-desktop-rechnung-pdf.webp", width: 1170, height: 1065 },
};

export const metadata: Metadata = createPageMetadata({
    title: "Rechnungsprogramm kostenlos downloaden: Offline Vollversion",
    description:
        "Rechnungsprogramm kostenlos downloaden (Vollversion für Windows & macOS): offline, ohne Abo, Open Source, mit XRechnung 3.0, ZUGFeRD 2.3 & DATEV-Export.",
    path,
    category: "Desktop-Rechnungssoftware",
    keywords: [
        "Rechnungsprogramm kostenlos downloaden Vollversion",
        "Rechnungsprogramm kostenlos Download",
        "Rechnungsprogramm kostenlos Vollversion",
        "Gratis Rechnungsprogramm Vollversion",
        "Rechnungssoftware kostenlos Download",
        "Rechnungssoftware kostenlos Vollversion",
        "Open Source Rechnungsprogramm",
        "Offline Rechnungsprogramm ohne Abo",
        "Fakturierungsprogramm kostenlos Vollversion",
        "Rechnungsprogramm Freeware Deutsch Windows 11 Mac",
        "Lokales ZUGFeRD und XRechnung Tool",
    ],
});

const DESKTOP_FAQS = [
    {
        question:
            "Ist Rechly Desktop wirklich eine kostenlose Vollversion ohne Zeitlimit?",
        answer: "Ja. Rechly Desktop steht unter der Open-Source-Lizenz AGPL-3.0 und ist eine uneingeschränkte Vollversion. Es gibt kein Rechnungs-Limit, kein Kunden-Limit, keine Wasserzeichen und kein Abo. Die Version, die du installierst, hat kein Ablaufdatum.",
    },
    {
        question:
            "Funktioniert Rechly Desktop offline, ohne Internet und ohne Cloud-Login?",
        answer: "Ja. Rechly Desktop speichert Rechnungen, Angebote, Kundendaten, Artikel und Einstellungen lokal in einer SQLite-Datenbank auf deinem Computer. Du brauchst weder ein Benutzerkonto noch eine Internetverbindung. Nur optionale Funktionen wie die Update-Prüfung oder eine Cloud-KI, die du selbst einschaltest, nutzen das Internet.",
    },
    {
        question:
            "Unterstützt die Desktop-App die E-Rechnungspflicht (XRechnung 3.0 & ZUGFeRD)?",
        answer: "Ja. Du erzeugst XRechnungen (3.0 XML nach EN 16931, inkl. Leitweg-ID und Verkäufer-E-Mail BT-34) sowie hybride ZUGFeRD-PDFs direkt lokal. Eingehende E-Rechnungen im XRechnung- oder ZUGFeRD-Format kannst du importieren.",
    },
    {
        question:
            "Auf welchen Betriebssystemen läuft Rechly Desktop?",
        answer: "Es gibt Installationspakete für Windows 10 und Windows 11 (64-Bit, .exe) sowie für macOS ab Version 13 Ventura: nativ für Apple Silicon (M1 bis M4, arm64 .dmg) und für Intel-Macs (x64 .dmg). Für Linux und Smartphones gibt es die Web-Version im Browser.",
    },
    {
        question:
            "Ist das Rechnungsprogramm für Kleinunternehmer (§ 19 UStG), Handwerker und GmbHs geeignet?",
        answer: "Ja. Du kannst im Setup zwischen Regelbesteuerung (19 % / 7 % USt.) und Kleinunternehmerregelung nach § 19 UStG wählen. Auch Abschlags- und Schlussrechnungen werden unterstützt. Reverse-Charge-Rechnungen (§ 13b UStG) und Handwerkerrechnungen mit ausgewiesenem Lohnanteil (§ 35a EStG) erstellst du in der Web-Version.",
    },
    {
        question:
            "Wie sichere ich meine Daten (Backup) bei der lokalen Installation?",
        answer: "Da alle Daten lokal auf deinem PC oder Mac liegen, bist du selbst für die Sicherung verantwortlich. In den Einstellungen exportierst du jederzeit ein verschlüsseltes Backup. Zusätzlich kannst du den Datenordner über Time Machine, die Windows-Sicherung oder ein eigenes NAS sichern.",
    },
    {
        question:
            "Warum zeigt Windows SmartScreen oder macOS Gatekeeper beim ersten Start einen Hinweis?",
        answer: "Die Installer kommen direkt aus den GitHub-Releases des Projekts und sind nicht mit einem kostenpflichtigen Herausgeberzertifikat signiert bzw. nicht von Apple notarisiert. Deshalb warnt das System beim ersten Start. Unter Windows klickst du bei SmartScreen auf ‚Weitere Informationen‘ → ‚Trotzdem ausführen‘. Unter macOS startest du die App einmal und erlaubst sie dann unter Systemeinstellungen → Datenschutz & Sicherheit → ‚Dennoch öffnen‘.",
    },
    {
        question:
            "Kann ich sowohl Angebote als auch Mahnungen und DATEV-Exporte lokal erstellen?",
        answer: "Angebote, Rechnungen, Gutschriften und den DATEV-/CSV-Export für deine Steuerberatung erstellst du lokal. Aus einem Angebot wird mit einem Klick eine Rechnung. Überfällige Rechnungen siehst du in einer eigenen Übersicht; Mahnungen mit Mahnstufen gibt es derzeit in der Web-Version.",
    },
];

const FEATURES = [
    {
        icon: HardDrive,
        title: "Offline & lokale SQLite-Datenbank",
        text: "Deine Finanz- und Kundendaten bleiben auf deinem Computer, solange du keine optionale Cloud-KI nutzt. Kein Login und kein Cloud-Zwang, auch im Funkloch oder auf der Baustelle.",
    },
    {
        icon: FileCode2,
        title: "Lokales ZUGFeRD- & XRechnung-Tool (EN 16931)",
        text: "Für die B2B-E-Rechnungspflicht ohne Zusatzkosten: XRechnung-3.0-XML (inkl. Leitweg-ID & BT-34) und hybride ZUGFeRD-2.3-PDF/A-3-Dokumente erstellen, eingehende E-Rechnungen importieren.",
    },
    {
        icon: Layers,
        title: "Angebote, Rechnungen, Abschläge & Gutschriften",
        text: "Angebote und Kostenvoranschläge schreiben und mit einem Klick in eine Rechnung umwandeln. Mit Gutschriften, Stornos und einer Übersicht überfälliger Rechnungen.",
    },
    {
        icon: QrCode,
        title: "GiroCode, Regelbesteuerung & § 19 UStG",
        text: "Auf Wunsch mit scannbarem SEPA-GiroCode auf der PDF-Rechnung. Regelbesteuerung (19 % / 7 %) und Kleinunternehmerregelung (§ 19 UStG) sind eingebaut.",
    },
    {
        icon: FileSpreadsheet,
        title: "Ausgaben & DATEV-Export",
        text: "Eingangsrechnungen und Betriebsausgaben erfassen und Buchungsdaten als DATEV- oder CSV-Datei für deine Steuerberatung exportieren.",
    },
    {
        icon: Cpu,
        title: "Optionale KI: lokal mit Ollama oder eigener Schlüssel",
        text: "Rechnung aus einem kurzen Text erstellen: mit einem lokalen Sprachmodell über Ollama auf deiner eigenen Hardware oder mit deinem eigenen API-Schlüssel. Ganz ohne KI funktioniert alles genauso.",
    },
];

type Cell = string | { yes: string } | { no: string };

const COMPARISON: { label: string; rechly: Cell; cloud: Cell; office: Cell }[] = [
    {
        label: "Offline-Nutzung ohne Internet",
        rechly: { yes: "Lokal & offline nutzbar" },
        cloud: { no: "Meist nur mit Internetverbindung" },
        office: "Ja, aber ohne Datenbank",
    },
    {
        label: "E-Rechnung (XRechnung 3.0 & ZUGFeRD)",
        rechly: { yes: "Integriert (Export & Import)" },
        cloud: "Je nach Anbieter und Tarif",
        office: { no: "Kein E-Rechnungsformat" },
    },
    {
        label: "Rechnungs- & Kundenlimit",
        rechly: { yes: "Unbegrenzt" },
        cloud: "Je nach Tarif begrenzt",
        office: "Manuelle Einzeldateien",
    },
    {
        label: "Fortlaufende Nummern & Kundenstamm",
        rechly: { yes: "Automatisch fortlaufend" },
        cloud: "Ja",
        office: { no: "Manuell, Fehler möglich" },
    },
    {
        label: "Quellcode & Datenformat",
        rechly: { yes: "Open Source (AGPL-3.0), offene SQLite-DB" },
        cloud: "Proprietär, Konditionen legt der Anbieter fest",
        office: "Lokale Dateien ohne Auswertung",
    },
];

function renderCell(cell: Cell) {
    if (typeof cell === "string") return cell;
    if ("yes" in cell) {
        return (
            <span className={s.yes}>
                <CheckCircle2 size={16} aria-hidden="true" />
                {cell.yes}
            </span>
        );
    }
    return (
        <span className={s.no}>
            <MinusCircle size={16} aria-hidden="true" />
            {cell.no}
        </span>
    );
}

const CLUSTER_LINKS = [
    {
        href: "/tools/rechnungsgenerator",
        title: "Online-Rechnungsgenerator",
        text: "Direkt im Browser PDF-Rechnungen & XRechnungen ohne Download erstellen.",
    },
    {
        href: "/tools/angebotsgenerator",
        title: "Kostenloser Angebotsgenerator",
        text: "Angebote & Kostenvoranschläge nach DIN 5008 online schreiben & als PDF speichern.",
    },
    {
        href: "/tools/e-rechnung-viewer",
        title: "XRechnung & ZUGFeRD Viewer",
        text: "XML- und ZUGFeRD-Rechnungen kostenlos im Browser öffnen, prüfen & lesbar anzeigen.",
    },
    {
        href: "/vorlagen",
        title: "18 Rechnungsvorlagen",
        text: "Muster für Handwerker, Gebäudereinigung, Kleinunternehmer, Bau (§ 13b) & Privat.",
    },
    {
        href: "/kostenlose-rechnungssoftware",
        title: "Ratgeber: Kostenlose Rechnungssoftware",
        text: "Worauf du bei kostenloser Rechnungssoftware in Deutschland achten solltest.",
    },
    {
        href: "/open-source",
        title: "Open-Source-Architektur & Self-Hosting",
        text: "Quellcode, Docker-Setup und technische Hintergründe zu Rechly.",
    },
];

export default function DesktopSeoPage() {
    // Art direction: phones get a crop of the main area, readable at 360 px.
    const heroAlt = "Rechly Desktop: Übersicht mit bezahlten, offenen und überfälligen Rechnungen sowie Ausgaben";
    const { props: heroDesktop } = getImageProps({
        ...SHOTS.overview,
        alt: heroAlt,
        priority: true,
        sizes: "(max-width: 1128px) calc(100vw - 48px), 1080px",
    });
    const { props: heroMobile } = getImageProps({
        ...SHOTS.overviewMobile,
        alt: heroAlt,
        sizes: "calc(100vw - 32px)",
    });
    const jsonLd = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "SoftwareApplication",
                "@id": `${siteUrl}${path}#software`,
                name: "Rechly Desktop – Kostenloses Offline-Rechnungsprogramm (Vollversion)",
                operatingSystem: "Windows 10, Windows 11, macOS 13+",
                applicationCategory: "BusinessApplication",
                applicationSubCategory: "Invoicing & Accounting Software",
                inLanguage: "de-DE",
                url: `${siteUrl}${path}`,
                downloadUrl:
                    "https://github.com/myaxyo/rechly_desktop/releases/latest/download/Rechly-Desktop-Setup-win-x64.exe",
                installUrl: `${siteUrl}${path}#download`,
                screenshot: [
                    `${siteUrl}${SHOTS.overview.src}`,
                    `${siteUrl}${SHOTS.invoices.src}`,
                    `${siteUrl}${SHOTS.pdf.src}`,
                ],
                license: "https://www.gnu.org/licenses/agpl-3.0.html",
                isAccessibleForFree: true,
                featureList: [
                    "Offline-Betrieb mit lokaler Datenbank ohne Cloud-Zwang",
                    "Uneingeschränkte Vollversion ohne Abo und ohne Rechnungslimit",
                    "E-Rechnung erstellen & importieren (XRechnung 3.0 XML & ZUGFeRD 2.3 PDF/A-3)",
                    "Angebote, Rechnungen, Abschlagsrechnungen und Gutschriften",
                    "GiroCode (EPC-QR-Code) für SEPA-Überweisungen per Banking-App",
                    "Regelbesteuerung (19 %/7 %) und Kleinunternehmerregelung (§ 19 UStG)",
                    "Ausgaben, DATEV-Export und Kunden-/Artikelverwaltung",
                ],
                publisher: {
                    "@type": "Organization",
                    name: "Rechly",
                    url: siteUrl,
                },
            },
            {
                "@type": "HowTo",
                "@id": `${siteUrl}${path}#howto`,
                name: "Rechly Desktop kostenlos herunterladen und einrichten (Windows & Mac)",
                description:
                    "So installierst du die kostenlose Rechly Desktop-Vollversion in wenigen Minuten lokal auf deinem Computer.",
                inLanguage: "de-DE",
                totalTime: "PT3M",
                step: [
                    {
                        "@type": "HowToStep",
                        position: 1,
                        name: "Passenden Installer für Windows oder macOS herunterladen",
                        text: "Wähle den direkten Download für Windows 10/11 (.exe) oder macOS (Apple Silicon M1–M4 bzw. Intel .dmg). Es ist keine Registrierung und keine E-Mail-Eingabe erforderlich.",
                    },
                    {
                        "@type": "HowToStep",
                        position: 2,
                        name: "Programm lokal installieren und starten",
                        text: "Führe die Setup-Datei unter Windows aus oder ziehe Rechly unter macOS in den Programme-Ordner. Die lokale SQLite-Datenbank wird automatisch auf deiner Festplatte angelegt.",
                    },
                    {
                        "@type": "HowToStep",
                        position: 3,
                        name: "Firmendaten eintragen und erste PDF- oder E-Rechnung erstellen",
                        text: "Hinterlege einmalig deine Adresse, Steuernummer/USt-IdNr., IBAN und dein Logo. Danach erstellst du unbegrenzt viele Angebote, DIN-5008-Rechnungen, XRechnungen und ZUGFeRD-Dokumente.",
                    },
                ],
            },
            {
                "@type": "FAQPage",
                "@id": `${siteUrl}${path}#faq`,
                mainEntity: DESKTOP_FAQS.map((f) => ({
                    "@type": "Question",
                    name: f.question,
                    acceptedAnswer: {
                        "@type": "Answer",
                        text: f.answer,
                    },
                })),
            },
            {
                "@type": "BreadcrumbList",
                "@id": `${siteUrl}${path}#breadcrumb`,
                itemListElement: [
                    {
                        "@type": "ListItem",
                        position: 1,
                        name: "Startseite",
                        item: siteUrl,
                    },
                    {
                        "@type": "ListItem",
                        position: 2,
                        name: "Rechly Desktop (Download Vollversion)",
                        item: `${siteUrl}${path}`,
                    },
                ],
            },
        ],
    };

    return (
        <div className={s.root}>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
            />
            <a href="#inhalt" className={s.skip}>
                Zum Inhalt
            </a>
            <Navbar />

            <main id="inhalt" tabIndex={-1}>
                {/* Hero */}
                <section className={s.hero} aria-labelledby="desktop-title">
                    <div className={s.container}>
                        <nav aria-label="Breadcrumb" className={s.crumbs}>
                            <Link href="/">Startseite</Link>
                            <ChevronRight size={14} aria-hidden="true" />
                            <span className={s.crumbsCurrent} aria-current="page">
                                Rechly Desktop
                            </span>
                        </nav>

                        <div className={s.heroCopy}>
                            <p className={s.kicker}>
                                <span className={s.statusDot} aria-hidden="true" />
                                Für Windows & macOS · Open Source
                            </p>

                            <h1 id="desktop-title">
                                Rechnungsprogramm kostenlos herunterladen:{" "}
                                <span>Echte Offline-Vollversion für Windows & Mac</span>
                            </h1>

                            <p className={s.heroText}>
                                Mit <strong>Rechly Desktop</strong> installierst du ein vollwertiges{" "}
                                <strong>Open-Source-Rechnungsprogramm</strong> direkt auf deinem PC oder Mac.
                                Kundendaten, Angebote und Rechnungen liegen lokal auf deiner Festplatte: ohne
                                Registrierung, ohne Abo und ohne Rechnungslimit.
                            </p>

                            <div className={s.actions}>
                                <a href="#download" className={s.button}>
                                    <Download size={18} aria-hidden="true" />
                                    Kostenlos herunterladen
                                </a>
                                <Link prefetch={false} href="/register" className={s.buttonSecondary}>
                                    <Globe size={17} aria-hidden="true" />
                                    Lieber im Browser? Web-Version
                                </Link>
                            </div>

                            <ul className={s.heroMeta} aria-label="Auf einen Blick">
                                <li>
                                    <CheckCircle2 size={15} aria-hidden="true" />
                                    Windows 10/11 & macOS 13+
                                </li>
                                <li>
                                    <CheckCircle2 size={15} aria-hidden="true" />
                                    Keine Registrierung
                                </li>
                                <li>
                                    <CheckCircle2 size={15} aria-hidden="true" />
                                    XRechnung 3.0 & ZUGFeRD 2.3
                                </li>
                            </ul>
                        </div>

                        <figure className={s.heroShot}>
                            <div className={s.window}>
                                <div className={s.windowBar} aria-hidden="true">
                                    <span />
                                    <span />
                                    <span />
                                    <p>Rechly Desktop</p>
                                </div>
                                <picture>
                                    <source media="(max-width: 600px)" srcSet={heroMobile.srcSet} sizes={heroMobile.sizes} />
                                    <img
                                        {...heroDesktop}
                                        alt={heroAlt}
                                        className={s.windowImage}
                                    />
                                </picture>
                            </div>
                            <figcaption>Echte Ansicht von Rechly Desktop mit Beispieldaten</figcaption>
                        </figure>

                        <dl className={s.facts}>
                            <div>
                                <dt>Lizenz</dt>
                                <dd>Kostenlose Vollversion</dd>
                                <dd className={s.factSub}>Open Source (AGPL-3.0)</dd>
                            </div>
                            <div>
                                <dt>Datenhaltung</dt>
                                <dd>Lokal (SQLite)</dd>
                                <dd className={s.factSub}>Kein Konto nötig</dd>
                            </div>
                            <div>
                                <dt>E-Rechnung</dt>
                                <dd>XRechnung & ZUGFeRD</dd>
                                <dd className={s.factSub}>Nach der Norm EN 16931</dd>
                            </div>
                            <div>
                                <dt>Systeme</dt>
                                <dd>Windows & macOS</dd>
                                <dd className={s.factSub}>.exe Setup & .dmg Installer</dd>
                            </div>
                        </dl>
                    </div>
                </section>

                {/* OS-aware download */}
                <DownloadSection />

                <div className={[s.container, s.main].join(" ")}>
                    {/* Features */}
                    <section className={s.section} aria-labelledby="funktionen">
                        <div className={s.sectionHead}>
                            <p className={s.kicker}>Funktionsumfang der Desktop-Vollversion</p>
                            <h2 id="funktionen">
                                Warum Selbstständige, Handwerker & KMU auf Rechly Desktop wechseln
                            </h2>
                            <p className={s.lead}>
                                Viele „kostenlose“ Rechnungsprogramme sind zeitlich begrenzte Testphasen oder
                                begrenzen die Zahl der Rechnungen. Rechly Desktop enthält alle Funktionen ohne
                                Testphase und ohne Limit auf deinem eigenen Rechner:
                            </p>
                        </div>

                        <div className={s.featureGrid}>
                            {FEATURES.map(({ icon: Icon, title, text }) => (
                                <article key={title} className={s.card}>
                                    <span className={s.cardIcon}>
                                        <Icon size={20} aria-hidden="true" />
                                    </span>
                                    <h3>{title}</h3>
                                    <p>{text}</p>
                                </article>
                            ))}
                        </div>
                    </section>

                    {/* Screenshots */}
                    <section className={s.section} aria-labelledby="ansichten">
                        <div className={s.sectionHead}>
                            <p className={s.kicker}>So sieht Rechly Desktop aus</p>
                            <h2 id="ansichten">Rechnungen verwalten und als PDF, ZUGFeRD oder XRechnung ausgeben</h2>
                        </div>
                        <div className={s.gallery}>
                            <figure className={s.galleryItem}>
                                <div className={s.galleryFrame}>
                                    <Image
                                        {...SHOTS.invoices}
                                        alt="Rechnungsliste in Rechly Desktop mit Status Entwurf, Offen, Überfällig und Bezahlt sowie Export als PDF, ZUGFeRD und XRechnung"
                                        sizes="(max-width: 900px) calc(100vw - 32px), 640px"
                                        className={s.galleryImage}
                                    />
                                </div>
                                <figcaption>
                                    <strong>Rechnungsliste</strong>
                                    Status auf einen Blick, Export als PDF, ZUGFeRD oder XRechnung mit einem Klick.
                                </figcaption>
                            </figure>
                            <figure className={s.galleryItem}>
                                <div className={[s.galleryFrame, s.galleryPaper].join(" ")}>
                                    <Image
                                        {...SHOTS.pdf}
                                        alt="PDF-Vorschau einer Rechnung nach DIN 5008 in Rechly Desktop"
                                        sizes="(max-width: 900px) calc(100vw - 32px), 420px"
                                        className={s.galleryImage}
                                    />
                                </div>
                                <figcaption>
                                    <strong>PDF-Vorschau</strong>
                                    Layout nach DIN 5008, wahlweise als Vorlage Modern oder Minimal.
                                </figcaption>
                            </figure>
                        </div>
                    </section>

                    {/* Comparison */}
                    <section className={s.section} aria-labelledby="vergleich">
                        <div className={s.sectionHead}>
                            <p className={s.kicker}>Direkter Systemvergleich</p>
                            <h2 id="vergleich">Rechly Desktop vs. Cloud-Abo-Software vs. Word & Excel</h2>
                            <p className={s.lead}>
                                Wie sich ein lokales Open-Source-Rechnungsprogramm von Cloud-Abos und Word-Vorlagen
                                unterscheidet:
                            </p>
                        </div>

                        <div className={s.tableWrap}>
                            <table className={s.table}>
                                <thead>
                                    <tr>
                                        <th scope="col">Kriterium</th>
                                        <th scope="col" className={s.rechlyCol}>
                                            Rechly Desktop
                                        </th>
                                        <th scope="col">Cloud-Abos (SaaS)</th>
                                        <th scope="col">Word- / Excel-Vorlagen</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {COMPARISON.map((row) => (
                                        <tr key={row.label}>
                                            <th scope="row">{row.label}</th>
                                            <td className={s.rechlyCol} data-label="Rechly Desktop">
                                                {renderCell(row.rechly)}
                                            </td>
                                            <td data-label="Cloud-Abos">{renderCell(row.cloud)}</td>
                                            <td data-label="Word / Excel">{renderCell(row.office)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Steps */}
                    <section className={s.section} aria-labelledby="schnellstart">
                        <div className={s.stepsCard}>
                            <div className={s.sectionHead}>
                                <p className={s.kicker}>Schnellstart-Anleitung</p>
                                <h2 id="schnellstart">
                                    In wenigen Minuten installiert: So startest du mit Rechly Desktop
                                </h2>
                            </div>

                            <ol className={s.stepsGrid}>
                                <li className={s.step}>
                                    <span className={s.stepNum} aria-hidden="true">1</span>
                                    <h3>Installer für Windows oder Mac laden</h3>
                                    <p>
                                        Lade oben die <code>.exe</code> für Windows 10/11 oder die{" "}
                                        <code>.dmg</code> für macOS direkt aus den offiziellen GitHub-Releases
                                        herunter.
                                    </p>
                                </li>
                                <li className={s.step}>
                                    <span className={s.stepNum} aria-hidden="true">2</span>
                                    <h3>Ohne Registrierung lokal starten</h3>
                                    <p>
                                        Beim ersten Start legt Rechly automatisch deine lokale Datenbank an. Du
                                        brauchst kein Cloud-Konto und hinterlegst keine Zahlungsdaten.
                                    </p>
                                </li>
                                <li className={s.step}>
                                    <span className={s.stepNum} aria-hidden="true">3</span>
                                    <h3>Briefkopf anpassen & loslegen</h3>
                                    <p>
                                        Trage Firmendaten, Steuernummer/USt-IdNr., Bankverbindung und Logo ein.
                                        Danach erstellst du Angebote, DIN-5008-Rechnungen und XRechnungen.
                                    </p>
                                </li>
                            </ol>
                        </div>
                    </section>

                    {/* Specs & audience */}
                    <section className={s.section} aria-label="Systemvoraussetzungen und Zielgruppen">
                        <div className={s.splitGrid}>
                            <div className={s.panel}>
                                <h2 className={s.panelTitle}>
                                    <ShieldCheck size={20} aria-hidden="true" />
                                    Technische Daten & Systemvoraussetzungen
                                </h2>
                                <dl className={s.specList}>
                                    <div className={s.specRow}>
                                        <dt>Windows</dt>
                                        <dd>Windows 10 & 11 (64-Bit, x64)</dd>
                                    </div>
                                    <div className={s.specRow}>
                                        <dt>macOS</dt>
                                        <dd>macOS 13+ (Apple Silicon & Intel)</dd>
                                    </div>
                                    <div className={s.specRow}>
                                        <dt>Datenbank</dt>
                                        <dd>SQLite, lokal auf deinem Rechner</dd>
                                    </div>
                                    <div className={s.specRow}>
                                        <dt>Backup</dt>
                                        <dd>Verschlüsselte Sicherungsdatei</dd>
                                    </div>
                                    <div className={s.specRow}>
                                        <dt>Formate</dt>
                                        <dd>PDF (DIN 5008), XRechnung 3.0, ZUGFeRD 2.3, CSV/DATEV</dd>
                                    </div>
                                    <div className={s.specRow}>
                                        <dt>Lizenz</dt>
                                        <dd>Kostenlose Vollversion, Open Source (AGPL-3.0)</dd>
                                    </div>
                                </dl>
                            </div>

                            <div className={s.panel}>
                                <h2 className={s.panelTitle}>
                                    <Lock size={20} aria-hidden="true" />
                                    Für wen eignet sich das Offline-Fakturierungsprogramm?
                                </h2>
                                <ul className={s.checkList}>
                                    <li>
                                        <CheckCircle2 size={16} aria-hidden="true" />
                                        <span>
                                            <strong>Kleinunternehmer (§ 19 UStG) & Nebengewerbe:</strong> Keine
                                            monatlichen Fixkosten für Rechnungssoftware, automatischer
                                            §-19-Pflichthinweis.
                                        </span>
                                    </li>
                                    <li>
                                        <CheckCircle2 size={16} aria-hidden="true" />
                                        <span>
                                            <strong>Handwerker, Bau & Dienstleister:</strong> Angebote,
                                            Abschlagsrechnungen und Kostenvoranschläge; § 13b- und § 35a-Rechnungen
                                            in der Web-Version.
                                        </span>
                                    </li>
                                    <li>
                                        <CheckCircle2 size={16} aria-hidden="true" />
                                        <span>
                                            <strong>Freiberufler, IT-Consultants & Agenturen:</strong> Zeiten
                                            erfassen und abrechnen, Stundensätze, B2B-/B2G-XRechnung mit Leitweg-ID.
                                        </span>
                                    </li>
                                    <li>
                                        <CheckCircle2 size={16} aria-hidden="true" />
                                        <span>
                                            <strong>Datenschutzbewusste Teams:</strong> Kundendaten liegen lokal;
                                            eine Cloud-KI wird nur genutzt, wenn du sie selbst einschaltest.
                                        </span>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    {/* FAQ */}
                    <section className={s.section} aria-labelledby="faq">
                        <div className={s.sectionHead}>
                            <p className={s.kicker}>
                                <HelpCircle size={14} aria-hidden="true" /> Häufige Fragen
                            </p>
                            <h2 id="faq">Häufige Fragen zum kostenlosen Rechnungsprogramm (Desktop-Vollversion)</h2>
                        </div>
                        <div className={s.faqList}>
                            {DESKTOP_FAQS.map((faq, index) => (
                                <details key={faq.question} className={s.faqItem} open={index === 0}>
                                    <summary>
                                        <h3>{faq.question}</h3>
                                        <Plus size={18} aria-hidden="true" className={s.faqIcon} />
                                    </summary>
                                    <p>{faq.answer}</p>
                                </details>
                            ))}
                        </div>
                    </section>

                    {/* Internal links */}
                    <section className={s.section} aria-labelledby="weitere">
                        <div className={s.sectionHead}>
                            <h2 id="weitere">Weitere kostenlose Rechly-Werkzeuge & Ratgeber</h2>
                        </div>
                        <div className={s.clusterGrid}>
                            {CLUSTER_LINKS.map((link) => (
                                <Link key={link.href} href={link.href} className={s.clusterLink}>
                                    <span className={s.clusterLinkTitle}>
                                        {link.title}
                                        <ArrowRight size={16} aria-hidden="true" />
                                    </span>
                                    <span className={s.clusterLinkText}>{link.text}</span>
                                </Link>
                            ))}
                        </div>
                    </section>
                </div>

                {/* Closing CTA */}
                <section className={s.cta} aria-labelledby="cta-title">
                    <div className={s.container}>
                        <div className={s.ctaInner}>
                            <div>
                                <h2 id="cta-title">Bereit für deine erste Rechnung?</h2>
                                <p>
                                    Rechly Desktop herunterladen, Firmendaten eintragen, loslegen. Kostenlos und Open
                                    Source.
                                </p>
                            </div>
                            <div className={s.ctaActions}>
                                <a href="#download" className={s.buttonLight}>
                                    <Download size={18} aria-hidden="true" />
                                    Zum Download
                                </a>
                                <a
                                    href="https://github.com/myaxyo/rechly_desktop"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={s.buttonGhost}
                                >
                                    <Code2 size={17} aria-hidden="true" />
                                    Quellcode auf GitHub
                                </a>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <Footer />
        </div>
    );
}
