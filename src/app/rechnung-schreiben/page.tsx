import KeywordLandingPage from "@/components/landing/KeywordLandingPage";
import { createPageMetadata } from "@/lib/seo";

const path = "/rechnung-schreiben";

export const metadata = createPageMetadata({
    title: "Rechnung schreiben: Pflichtangaben & Anleitung",
    description:
        "Rechnung schreiben nach § 14 UStG & DIN 5008: Schritt-für-Schritt-Anleitung, alle Pflichtangaben, kostenlose Muster-Vorlage & E-Rechnung für Selbstständige.",
    path,
    type: "article",
    keywords: [
        "Rechnung schreiben",
        "Abrechnung schreiben",
        "Rechnung stellen",
        "Rechnungen schreiben",
        "Rechnung nach DIN 5008",
        "Rechnung schreiben kostenlos",
        "Rechnung erstellen",
        "Rechnung online schreiben",
    ],
});

export default function RechnungSchreibenPage() {
    return (
        <KeywordLandingPage
            path={path}
            tutorial={{ slug: "rechnung-schreiben", heading: "Im Video: eine Rechnung in vier Schritten" }}
            eyebrow="RECHNUNG SCHREIBEN"
            title="Rechnung schreiben: kostenlos, korrekt und in 5 Minuten"
            intro="Eine Rechnung zu schreiben ist keine Kunst – aber eine mit Regeln. Wer die Pflichtangaben nach §14 UStG kennt und ein sauberes Werkzeug nutzt, erstellt in wenigen Minuten Rechnungen, die vor dem Finanzamt und den eigenen Kunden bestehen."
            summary="Diese Anleitung zeigt Schritt für Schritt, was in jede deutsche Rechnung gehört, welche Sonderfälle für Kleinunternehmer gelten und wie du mit Rechly kostenlos professionelle Rechnungen als PDF oder E-Rechnung erstellst."
            keywordPills={[
                "Rechnung schreiben kostenlos",
                "Rechnung nach DIN 5008",
                "Abrechnung schreiben",
                "Pflichtangaben §14 UStG",
                "Rechnung online erstellen",
            ]}
            howTo={{
                title: "Rechnung schreiben in 6 Schritten",
                steps: [
                    {
                        name: "Absender und Empfänger vollständig angeben",
                        text: "Vollständiger Name und Anschrift deines Unternehmens sowie des Kunden. Bei Geschäftskunden gehört die Firmierung dazu, wie sie im Handelsregister steht.",
                    },
                    {
                        name: "Steuernummer oder USt-IdNr. eintragen",
                        text: "Jede Rechnung über 250 € braucht deine Steuernummer oder deine Umsatzsteuer-Identifikationsnummer. Bei innergemeinschaftlichen Lieferungen und Reverse-Charge-Leistungen ist die USt-IdNr. beider Seiten Pflicht.",
                    },
                    {
                        name: "Fortlaufende Rechnungsnummer vergeben",
                        text: "Die Rechnungsnummer muss einmalig und fortlaufend sein, z. B. RE-2026-001. Lücken sind erlaubt, Dopplungen nicht – gute Software zählt automatisch hoch.",
                    },
                    {
                        name: "Leistung, Zeitraum und Datum beschreiben",
                        text: "Was wurde geliefert oder geleistet, in welcher Menge, wann? Rechnungsdatum und Liefer-/Leistungsdatum gehören auf jede Rechnung.",
                    },
                    {
                        name: "Beträge und Umsatzsteuer ausweisen",
                        text: "Nettobetrag, Steuersatz (19 %, 7 % oder steuerfrei), Steuerbetrag und Bruttosumme. Kleinunternehmer nach §19 UStG weisen keine Umsatzsteuer aus und ergänzen den Hinweis auf die Kleinunternehmerregelung.",
                    },
                    {
                        name: "Zahlungsziel angeben und Rechnung versenden",
                        text: "Zahlungsfrist und Bankverbindung angeben, dann als PDF oder E-Rechnung (XRechnung/ZUGFeRD) verschicken. Für Geschäfte mit öffentlichen Auftraggebern ist die E-Rechnung Pflicht.",
                    },
                ],
            }}
            sections={[
                {
                    title: "Pflichtangaben: das muss auf jede Rechnung",
                    body: [
                        "§14 Abs. 4 UStG definiert klar, was eine ordnungsgemäße Rechnung enthalten muss. Fehlt eine Pflichtangabe, riskierst du den Vorsteuerabzug deines Kunden – und unangenehme Rückfragen bei der nächsten Betriebsprüfung.",
                    ],
                    bullets: [
                        "Vollständiger Name und Anschrift von Aussteller und Empfänger",
                        "Steuernummer oder Umsatzsteuer-Identifikationsnummer",
                        "Rechnungsdatum und fortlaufende, einmalige Rechnungsnummer",
                        "Menge und Art der Leistung bzw. Lieferung",
                        "Liefer- oder Leistungszeitpunkt",
                        "Entgelt nach Steuersätzen aufgeschlüsselt (netto)",
                        "Steuersatz und Steuerbetrag – oder Hinweis auf Steuerbefreiung",
                    ],
                },
                {
                    title: "Sonderfall Kleinunternehmer: Rechnung ohne Umsatzsteuer",
                    body: [
                        "Wer die Kleinunternehmerregelung nach §19 UStG nutzt, weist keine Umsatzsteuer aus. Stattdessen gehört ein Hinweis auf die Regelung auf die Rechnung, etwa: „Für diesen Umsatz gilt die Steuerbefreiung für Kleinunternehmer gemäß § 19 UStG.“",
                        "Seit 2025 gelten für Kleinunternehmer vereinfachte Pflichtangaben nach § 34a UStDV; eine fortlaufende Rechnungsnummer ist trotzdem empfehlenswert.",
                    ],
                },
                {
                    title: "Rechnung nach DIN 5008: Struktur für Fensterbriefumschläge & PDF",
                    body: [
                        "Der Standard DIN 5008 regelt die Schreib- und Gestaltungsregeln für die Textverarbeitung im geschäftlichen Schriftverkehr. Ein sauberes Layout stellt sicher, dass Anschrift, Datum, Betreffzeile und Tabellen auf Anhieb lesbar sind und bei Briefversand exakt in das Adressfenster passen.",
                        "Rechly baut alle PDF-Dokumente automatisch nach DIN 5008 auf: Absenderzeile, Empfängerfeld, Betreff mit Rechnungsnummer, klare Positionstabelle und Fußzeile mit Bankverbindung und Pflichtangaben.",
                    ],
                    bullets: [
                        "Anschriftfeld mit korrekter Zusatz- und Vermerkzone",
                        "Hervorgehobene Betreffzeile (ohne das veraltete Wort „Betreff:“)",
                        "Übersichtliche Positionstabelle mit Einzel- und Gesamtpreisen",
                        "Dreispaltige Fußzeile: Firmendaten, Bankverbindung (IBAN/BIC), Steuerdaten",
                    ],
                },
                {
                    title: "Abrechnung schreiben vs. Rechnung stellen: Wo liegt der Unterschied?",
                    body: [
                        "Im Alltag werden die Begriffe „Abrechnung schreiben“ und „Rechnung stellen“ oft synonym verwendet. Rechtlich betrachtet ist die Rechnung nach § 14 UStG das Dokument, mit dem der leistende Unternehmer seine Forderung geltend macht.",
                        "Eine Abrechnung kann dagegen auch vom Auftraggeber als sogenannte Gutschrift nach § 14 Abs. 2 Satz 2 UStG erstellt werden (Self-Billing). Wer selbst Dienstleistungen oder Waren liefert, stellt eine Ausgangsrechnung aus.",
                    ],
                },
                {
                    title: "Rechnung kostenlos schreiben: Vorlage oder Software?",
                    body: [
                        "Word- und Excel-Vorlagen sind der klassische Einstieg, haben aber drei Schwächen: Rechnungsnummern musst du selbst verwalten, Änderungen an alten Rechnungen sind nicht nachvollziehbar, und für die kommende E-Rechnungspflicht im B2B-Geschäft fehlt das Format komplett.",
                        "Eine kostenlose Rechnungssoftware wie Rechly nimmt dir genau das ab: fortlaufende Nummern, saubere PDFs, XRechnung und ZUGFeRD auf Knopfdruck – und deine Kunden- und Rechnungsdaten bleiben an einem Ort.",
                    ],
                    bullets: [
                        "Automatisch fortlaufende Rechnungsnummern",
                        "Alle Pflichtangaben im Layout verankert",
                        "PDF, XRechnung und ZUGFeRD aus denselben Daten",
                        "Offene Posten und Zahlungserinnerungen im Blick",
                    ],
                },
            ]}
            faqs={[
                {
                    question: "Kann ich eine Rechnung wirklich kostenlos schreiben?",
                    answer: "Ja. Mit Rechly erstellst du Rechnungen kostenlos und ohne Limit – als Open-Source-Projekt gibt es keine künstliche Obergrenze oder Zwangs-Upgrades.",
                },
                {
                    question: "Was passiert, wenn eine Pflichtangabe fehlt?",
                    answer: "Der Kunde kann den Vorsteuerabzug verlieren und die Rechnung zurückweisen. Du musst dann eine korrigierte Rechnung ausstellen. Software mit fest verankerten Pflichtfeldern verhindert das von vornherein.",
                },
                {
                    question: "Darf ich Rechnungen nachträglich ändern?",
                    answer: "Eine bereits zugestellte Rechnung änderst du nicht einfach, sondern korrigierst sie mit einer Rechnungskorrektur oder Gutschrift, die auf die ursprüngliche Rechnungsnummer verweist.",
                },
                {
                    question: "Brauche ich 2026 eine E-Rechnung?",
                    answer: "Im B2B-Geschäft gilt die E-Rechnungspflicht stufenweise: Empfangen können müssen alle Unternehmen bereits; das Ausstellen wird ab 2027 bei über 800.000 € Vorjahresumsatz Pflicht, ab 2028 für alle. Mit XRechnung- und ZUGFeRD-Export bist du auf der sicheren Seite.",
                },
            ]}
            clusterLinks={[
                {
                    href: "/tools/rechnungsgenerator",
                    title: "Kostenloser Rechnungsgenerator",
                    description:
                        "Erstellen Sie Ihre Rechnung direkt im Browser ohne Anmeldung als druckfertiges PDF.",
                },
                {
                    href: "/tools/ust-idnr-pruefen",
                    title: "USt-IdNr. prüfen (VIES)",
                    description:
                        "Umsatzsteuer-IDs europäischer Geschäftspartner kostenlos live über EU-VIES prüfen.",
                },
                {
                    href: "/tools/girocode-generator",
                    title: "GiroCode Generator für Rechnungen",
                    description:
                        "SEPA-QR-Code kostenlos als PNG erzeugen und direkt auf Ihre Rechnung drucken.",
                },
                {
                    href: "/e-rechnung-software",
                    title: "E-Rechnung-Software (XRechnung & ZUGFeRD)",
                    description:
                        "XRechnung und ZUGFeRD kostenlos erstellen – im Browser oder offline.",
                },
                {
                    href: "/desktop",
                    title: "Rechly Desktop (offline nutzbar)",
                    description:
                        "Rechnungen lokal auf Windows und macOS schreiben – ohne Cloud und ohne Abo.",
                },
                {
                    href: "/kleinunternehmer-rechnung",
                    title: "Kleinunternehmer-Rechnung",
                    description:
                        "Alle Details zur Rechnung ohne Umsatzsteuer nach § 19 UStG.",
                },
            ]}
        />
    );
}
