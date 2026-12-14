import KeywordLandingPage from "@/components/landing/KeywordLandingPage";
import { createPageMetadata } from "@/lib/seo";

const path = "/kostenlose-rechnungssoftware";

export const metadata = createPageMetadata({
    title: "Kostenlose Rechnungssoftware: Open Source, online & ohne Abo",
    description:
        "Kostenlose Rechnungssoftware im Browser: Open Source (AGPL-3.0), ohne Abo, mit XRechnung/ZUGFeRD und DATEV-Export. Auch als Desktop-App für Windows und Mac.",
    path,
    type: "article",
    keywords: [
        "kostenlose Rechnungssoftware",
        "Rechnungsprogramm kostenlos Vollversion",
        "Rechnungsprogramm offline",
        "Open Source Rechnungsprogramm",
        "Rechnungssoftware kostenlos Vollversion",
        "gratis Rechnungsprogramm Vollversion",
        "Rechnungssoftware ohne Abo",
    ],
});

export default function KostenloseRechnungssoftwarePage() {
    return (
        <KeywordLandingPage
            path={path}
            eyebrow="KOSTENLOSE VOLLVERSION · OFFLINE & OPEN SOURCE"
            title="Kostenlose Rechnungssoftware: Open Source, im Browser und ohne Abo"
            intro="„Kostenlos“ bedeutet bei vielen Anbietern eine kurze Testphase oder ein hartes Rechnungslimit. Rechly ist eine kostenlose Vollversion (Open Source unter AGPL-3.0) – ohne Abo, mit XRechnung/ZUGFeRD und als Offline-Desktop-App für Windows und macOS."
            summary="Sie erhalten alle Kernfunktionen für Freelancer und kleine Unternehmen ohne Ablaufdatum: Rechnungen, Angebote, wiederkehrende Rechnungen, E-Rechnung, Bankabgleich und DATEV-Export im Browser; Rechly Desktop bietet lokal Rechnungen, Angebote, E-Rechnung und DATEV-Export."
            keywordPills={[
                "Rechnungsprogramm kostenlos Vollversion",
                "Rechnungsprogramm offline",
                "Open Source Rechnungsprogramm",
                "Rechnungssoftware ohne Abo",
                "E-Rechnung kostenlos",
            ]}
            sections={[
                {
                    title: "Die drei Gratis-Modelle am deutschen Markt",
                    body: [
                        "Lexware Office bietet eine 30-tägige Testphase, danach ist ein kostenpflichtiger Tarif nötig. sevdesk hat nach 14 Testtagen einen dauerhaft kostenlosen Tarif mit 3 Rechnungen pro Monat; DATEV-Export und Buchhaltung gibt es dort erst in Bezahltarifen (Stand: Dezember 2026, Angaben ohne Gewähr). Freemium-Anbieter setzen stattdessen Limits – etwa eine Handvoll Rechnungen pro Monat oder gesperrte Funktionen wie Zahlungsabgleich und Exporte.",
                        "Das dritte Modell ist Open Source: Die Software selbst ist frei und nicht darauf ausgelegt, Sie nach der zehnten Rechnung zur Kasse zu bitten. Rechly gehört zu dieser Kategorie.",
                    ],
                    bullets: [
                        "Testphase: kostenlos bis zum Stichtag, danach monatliches Abo",
                        "Freemium: dauerhaft gratis, aber mit Rechnungslimit oder Funktionssperren",
                        "Open Source (Rechly): echte Vollversion ohne Abo und ohne künstliche Grenzen",
                    ],
                },
                {
                    title: "Woran Sie eine echte kostenlose Vollversion erkennen",
                    body: [
                        "Entscheidend ist nicht das Preisschild am ersten Tag, sondern was passiert, wenn Ihr Geschäft wächst. Prüfen Sie drei Punkte, bevor Sie Ihre Rechnungsdaten in ein Tool eingeben.",
                    ],
                    bullets: [
                        "Gibt es ein Limit für Rechnungen, Kunden oder Belege?",
                        "Sind Exporte (PDF, DATEV, XRechnung/ZUGFeRD) im Gratis-Umfang enthalten – oder hinter einer Bezahlschranke?",
                        "Können Sie offline arbeiten und Ihre Daten jederzeit vollständig exportieren?",
                    ],
                },
                {
                    title: "Was in Rechly kostenlos enthalten ist (Web & Offline Desktop-App)",
                    body: [
                        "Rechly deckt den kompletten Rechnungsprozess für Freelancer, Selbstständige und kleine Unternehmen ab – auf Deutsch, nach deutschen Regeln (§ 14 UStG / § 19 UStG), im Web und als Desktop-App mit Offline-Modus.",
                    ],
                    bullets: [
                        "Rechnungen, Angebote und wiederkehrende Rechnungen mit fortlaufenden Nummern",
                        "E-Rechnung: XRechnung 3.0 und ZUGFeRD 2.3 (PDF/A-3b)",
                        "Rechnungskorrekturen und Gutschriften nach § 14 UStG",
                        "Ausgaben, Belegverwaltung und Bankabgleich per CSV-Import",
                        "DATEV-Export für die Übergabe an die Steuerberatung",
                        "Kleinunternehmer-Unterstützung nach § 19 UStG",
                    ],
                },
                {
                    title: "Warum Open Source & Offline-Betrieb dauerhaft Sicherheit geben",
                    body: [
                        "Bei Rechnungsdaten geht es um Ihr Geschäft und um personenbezogene Daten Ihrer Kunden. Offener Quellcode (AGPL-3.0) bedeutet: nachvollziehbare Datenverarbeitung statt Blackbox, EU-Hosting in der Web-Version, 100 % lokale SQLite-Speicherung in Rechly Desktop und kein Anbieter-Lock-in.",
                        "Wenn ein proprietärer Anbieter sein Gratis-Modell streicht, sitzen Sie fest. Bei Open-Source-Software bleibt Ihnen Ihre Arbeitsumgebung erhalten.",
                    ],
                },
            ]}
            faqs={[
                {
                    question:
                        "Gibt es wirklich Rechnungssoftware als kostenlose Vollversion ohne Abo?",
                    answer: "Ja. Während die meisten Gratis-Angebote Testphasen oder limitierte Freemium-Stufen sind, ist Rechly als Open-Source-Projekt (AGPL-3.0) kostenlos als Vollversion nutzbar – ohne Abo.",
                },
                {
                    question:
                        "Funktioniert das Rechnungsprogramm auch komplett offline ohne Cloud?",
                    answer: "Ja. Mit Rechly Desktop (kostenlos für Windows und macOS) speichern Sie alle Rechnungen, Kunden und Belege lokal auf Ihrem eigenen Rechner – komplett ohne Internetverbindung und ohne Benutzerkonto.",
                },
                {
                    question:
                        "Kann ich später von einer anderen Software zu Rechly wechseln?",
                    answer: "Ja. Kunden, Produkte und Belege aus Lexware Office, sevdesk, DATEV oder CSV lassen sich importieren, und bestehende Rechnungsnummernkreise können Sie nahtlos fortführen.",
                },
                {
                    question: "Ist die E-Rechnung im kostenlosen Umfang enthalten?",
                    answer: "Ja. XRechnung- und ZUGFeRD-Export gehören zum kostenlosen Kern von Rechly – gerade wegen der E-Rechnungspflicht im deutschen B2B-Geschäft.",
                },
            ]}
            clusterLinks={[
                {
                    href: "/desktop",
                    title: "Rechly Desktop Vollversion (offline, Win & Mac)",
                    description:
                        "Kostenloses Offline-Rechnungsprogramm ohne Cloud und ohne Abo direkt herunterladen.",
                },
                {
                    href: "/open-source",
                    title: "Open Source Rechnungsprogramm (AGPL-3.0)",
                    description:
                        "Quellcode einsehen, selbst hosten und dauerhaft unabhängig bleiben.",
                },
                {
                    href: "/lexoffice-alternative",
                    title: "lexoffice Alternative ohne Abo",
                    description:
                        "Der direkte Vergleich mit Lexware Office inklusive 2-Minuten-Datenimport.",
                },
                {
                    href: "/tools/ust-idnr-pruefen",
                    title: "Kostenloser USt-IdNr. Prüfer (VIES)",
                    description:
                        "Umsatzsteuer-IDs von Geschäftspartnern direkt online über EU-VIES prüfen.",
                },
            ]}
        />
    );
}
