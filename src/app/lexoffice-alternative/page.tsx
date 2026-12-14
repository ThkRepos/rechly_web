import KeywordLandingPage from "@/components/landing/KeywordLandingPage";
import { createPageMetadata } from "@/lib/seo";

const path = "/lexoffice-alternative";

export const metadata = createPageMetadata({
    title: "lexoffice Alternative kostenlos: Ohne Abo & Open Source",
    description:
        "Kostenlose lexoffice Alternative ohne Abo: Rechnungen, XRechnung/ZUGFeRD, DATEV-Export, CSV-Umzug aus Lexware Office & Offline-Desktop-App (Open Source).",
    path,
    type: "article",
    keywords: [
        "lexoffice Alternative",
        "lexoffice Alternative kostenlos",
        "Lexware Office Alternative",
        "Alternative zu lexoffice",
        "Rechnungssoftware ohne Abo",
        "Open Source Rechnungssoftware",
        "Rechnungsprogramm offline",
    ],
});

export default function LexofficeAlternativePage() {
    return (
        <KeywordLandingPage
            path={path}
            competitorNote="Angaben zu Lexware Office und sevdesk: Stand Dezember 2026, laut lexware.de/preise bzw. sevdesk.de/preise, ohne Gewähr."
            eyebrow="LEXOFFICE ALTERNATIVE · OHNE ABO & OPEN SOURCE"
            title="lexoffice Alternative kostenlos: Ohne Abo, Open Source & auch offline"
            intro="Sie suchen eine echte lexoffice Alternative ohne monatliches Abo? Rechly bietet Rechnungen, Angebote, XRechnung/ZUGFeRD, DATEV-Export und einen direkten Daten-Umzug aus Lexware Office – kostenlos, Open Source (AGPL-3.0) und wahlweise als Offline-Desktop-App."
            summary="Mit Rechly erhalten Sie eine schlanke, offene Vollversion ohne Rechnungslimit – im Browser auf EU-Servern oder komplett lokal auf Windows und macOS."
            keywordPills={[
                "lexoffice Alternative kostenlos",
                "Lexware Office Alternative",
                "Rechnungssoftware ohne Abo",
                "Open Source Rechnungssoftware",
                "Offline Desktop-App",
            ]}
            sections={[
                {
                    title: "Warum Unternehmer nach einer lexoffice Alternative suchen",
                    body: [
                        "Vergleichssuchen entstehen selten aus Neugier allein. Häufig steigen die laufenden Abo-Kosten, oder eine umfangreiche Oberfläche bremst den täglichen Rechnungsworkflow aus.",
                        "Gerade Freelancer, Selbstständige und kleine Unternehmen brauchen keine riesige Suite, sondern einen ruhigen Prozess mit unveränderbaren, fortlaufend nummerierten Rechnungen für Rechnungen, Angebote, E-Rechnungen (XRechnung & ZUGFeRD), Ausgaben und DATEV-Export.",
                    ],
                    bullets: [
                        "Kostenlos und Open Source – keine Testphase, kein Abo",
                        "XRechnung, ZUGFeRD und DATEV-Export von Anfang an enthalten",
                        "Wahlfreiheit: Cloud-Web-App oder Offline-Desktop-App für Windows & macOS",
                        "Offener Quellcode (AGPL-3.0) statt proprietärer Blackbox",
                    ],
                },
                {
                    title: "Wann Rechly als Alternative zu Lexware Office sinnvoll ist",
                    body: [
                        "Rechly passt besonders gut, wenn Sie einen fokussierten Rechnungsworkflow ohne Funktionsballast suchen und volle Kontrolle über Ihre Geschäftsdaten behalten möchten.",
                        "Durch den Open-Source-Ansatz können Sie den Quellcode nachvollziehen, die Web-App selbst hosten oder mit Rechly Desktop vollständig lokal und ohne Internetverbindung arbeiten. Optionale KI-Funktionen nutzen Ihren eigenen Anbieter oder ein lokales Ollama-Modell.",
                    ],
                    bullets: [
                        "Open Source (AGPL-3.0) statt geschlossener SaaS-Bindung",
                        "Optional lokal & offline auf dem eigenen Rechner (Rechly Desktop)",
                        "Geeignet für Freelancer, Solo-Selbstständige und kleine Unternehmen",
                        "Jederzeit Export als PDF, XML und DATEV sowie JSON-Backup von Firmendaten, Kunden, Produkten, Rechnungen, Angeboten und Ausgaben",
                    ],
                },
                {
                    title: "In 2 Minuten von Lexware Office (lexoffice) zu Rechly umziehen",
                    body: [
                        "Die größte Hürde beim Wechsel der Rechnungssoftware sind bestehende Stammdaten. Deshalb besitzt Rechly einen integrierten Daten-Umzugs-Assistenten speziell für Lexware Office (lexoffice), sevdesk, FastBill, Papierkram und DATEV.",
                        "Sie exportieren Ihre Kundenliste, Artikel und Rechnungen als CSV oder E-Rechnung (XRechnung / ZUGFeRD) und ziehen die Dateien per Drag & Drop in Rechly. Spalten, Steuersätze und Leitweg-IDs werden automatisch zugeordnet; die Zuordnung prüfen und anpassen Sie vor dem Import in der Vorschau.",
                    ],
                    bullets: [
                        "Automatische Spaltenerkennung für Lexware-Office-Exporte (inkl. Windows-1252-Umlaute)",
                        "Kunden, Artikel/Leistungen, Ausgangsrechnungen und Ausgaben in einem Schritt importieren",
                        "Batch-Import bestehender XRechnung- (.xml) und ZUGFeRD-Dateien (.pdf)",
                        "JSON-Backup von Firmendaten, Kunden, Produkten, Rechnungen, Angeboten und Ausgaben für den Wechsel zwischen Cloud & Desktop-App",
                    ],
                },
            ]}
            faqs={[
                {
                    question:
                        "Kann ich meine Kunden, Produkte und Rechnungen aus lexoffice importieren?",
                    answer: "Ja. Im Rechly-Dashboard finden Sie unter „Daten-Umzug & Import“ einen Assistenten für Lexware Office (lexoffice). Sie laden einfach Ihre exportierten CSV-Dateien oder ZUGFeRD-/XRechnung-Belege hoch und Rechly übernimmt Kunden, Produkte, Rechnungen und Ausgaben automatisch.",
                },
                {
                    question:
                        "Ist Rechly ein direkter 1:1-Ersatz für jede lexoffice-Nutzung?",
                    answer: "Nein. Rechly ist keine vollständige Buchhaltung: Es gibt keine ELSTER-Übermittlung der UStVA, keine Live-Bankanbindung (Kontoumsätze werden per CSV/CAMT importiert) und keine Lohnabrechnung. Rechly deckt Rechnungen, Angebote, E-Rechnungen, Ausgaben, eine vereinfachte EÜR-/UStVA-Auswertung und den DATEV-Export ab – ohne Abo.",
                },
                {
                    question:
                        "Warum ist Open Source bei einer lexoffice Alternative relevant?",
                    answer: "Open Source schafft Unabhängigkeit von Preiserhöhungen und Tarif-Sperren. Ihre Daten bleiben jederzeit vollständig exportierbar, die Software ist selbst hostbar und mit Rechly Desktop auch offline nutzbar.",
                },
                {
                    question:
                        "Für wen ist diese lexoffice Alternative gedacht?",
                    answer: "Vor allem für Freelancer, Selbstständige, Handwerker und kleine Unternehmen in Deutschland, die Rechnungen und E-Rechnungen erstellen wollen, ohne dauerhaft monatliche Abo-Gebühren zu zahlen.",
                },
            ]}
            clusterLinks={[
                {
                    href: "/desktop",
                    title: "Rechly Desktop (offline & kostenlos)",
                    description:
                        "Rechnungsprogramm als Offline-Vollversion für Windows & macOS – ohne Cloud-Zwang und ohne Abo.",
                },
                {
                    href: "/kostenlose-rechnungssoftware",
                    title: "Kostenlose Rechnungssoftware Vollversion",
                    description:
                        "Warum eine echte Open-Source-Vollversion Testphasen und Freemium-Limits schlägt.",
                },
                {
                    href: "/sevdesk-alternative",
                    title: "sevdesk Alternative ohne Abo",
                    description:
                        "Der direkte Vergleich mit sevdesk inklusive Daten-Umzug per CSV.",
                },
                {
                    href: "/tools/ust-idnr-pruefen",
                    title: "Kostenloser USt-IdNr. Prüfer (VIES)",
                    description:
                        "Umsatzsteuer-IDs europäischer Geschäftspartner kostenlos live prüfen.",
                },
            ]}
        />
    );
}
