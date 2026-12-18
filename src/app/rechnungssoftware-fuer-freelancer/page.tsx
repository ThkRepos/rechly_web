import KeywordLandingPage from "@/components/landing/KeywordLandingPage";
import { createPageMetadata } from "@/lib/seo";

const path = "/rechnungssoftware-fuer-freelancer";

export const metadata = createPageMetadata({
    title: "Rechnungssoftware für Freelancer & Freiberufler",
    description:
        "Rechnungssoftware für Freelancer & Freiberufler: Pflichtangaben, Kleinunternehmer, E-Rechnung, Zeiterfassung und DATEV-Export. Open Source, kostenlos starten.",
    path,
    type: "article",
    keywords: [
        "Rechnungssoftware für Freelancer",
        "Rechnungssoftware für Freiberufler",
        "Freelancer Rechnungsprogramm",
        "Rechnungsprogramm Freiberufler",
        "Open Source Rechnungssoftware",
    ],
});

export default function FreelancerPage() {
    return (
        <KeywordLandingPage
            path={path}
            eyebrow="RECHNUNGSSOFTWARE FÜR FREELANCER & FREIBERUFLER"
            title="Rechnungssoftware für Freelancer und Freiberufler"
            intro="Ob Designerin, Entwickler, Beraterin oder Dozent, im Haupt- oder Nebenberuf: Als Freelancer brauchst du eine Rechnungssoftware, die deutsche Pflichtangaben kennt, mit Kleinunternehmerregelung und E-Rechnung umgehen kann und dich nicht mit einer überladenen Buchhaltungs-Suite ausbremst."
            summary="Rechly ist eine Open-Source-Rechnungssoftware für genau diesen Alltag: Angebote und Rechnungen schreiben, Kunden verwalten, Zeiten abrechnen, offene Beträge nachfassen und alles per DATEV-Export an die Steuerberatung geben. Du kannst kostenlos im Browser starten oder die Desktop-App für Windows und macOS nutzen."
            keywordPills={[
                "Rechnungssoftware für Freelancer",
                "Rechnungsprogramm für Freiberufler",
                "Projekt- und Stundenabrechnung",
                "Kleinunternehmer § 19 UStG",
                "XRechnung & ZUGFeRD",
                "DATEV-Export",
            ]}
            howTo={{
                title: "In 5 Schritten zur ersten Rechnung als Freelancer",
                steps: [
                    {
                        name: "Firmendaten anlegen",
                        text: "Name, Anschrift, Steuernummer oder USt-IdNr. und Bankverbindung eintragen. Hier legst du auch fest, ob du die Kleinunternehmerregelung nach § 19 UStG nutzt.",
                    },
                    {
                        name: "Kunden einmal erfassen",
                        text: "Kundendaten mit Anschrift und bei Bedarf USt-IdNr. oder Leitweg-ID speichern. Bei jeder weiteren Rechnung wählst du den Kunden nur noch aus.",
                    },
                    {
                        name: "Angebot oder Rechnung erstellen",
                        text: "Positionen, Mengen und Preise eintragen oder erfasste Zeiten übernehmen. Rechnungsnummer, Datum und Steuerberechnung ergänzt Rechly automatisch.",
                    },
                    {
                        name: "Als PDF oder E-Rechnung versenden",
                        text: "Die Rechnung als PDF, als ZUGFeRD-PDF oder als XRechnung (XML) ausgeben, je nachdem, was dein Kunde verlangt.",
                    },
                    {
                        name: "Zahlung verfolgen und exportieren",
                        text: "Offene Rechnungen im Blick behalten, bei Verzug eine Zahlungserinnerung erstellen und die Daten per DATEV-Export an die Steuerberatung geben.",
                    },
                ],
            }}
            sections={[
                {
                    title: "Freiberufler, Gewerbetreibende, Freelancer: Für deine Rechnung gelten dieselben Regeln",
                    body: [
                        "„Selbstständig“ ist der Oberbegriff. Freiberufler nach § 18 EStG (zum Beispiel Designerinnen, Berater, Dozentinnen, Übersetzer, Heilberufe) melden kein Gewerbe an. Gewerbetreibende wie Handwerker, Händler oder Reinigungsbetriebe brauchen eine Gewerbeanmeldung. „Freelancer“ ist kein rechtlicher Begriff, sondern beschreibt meist Selbstständige, die projektweise für Auftraggeber arbeiten.",
                        "Für die Rechnung selbst ist dieser Unterschied fast egal: Alle Unternehmer stellen ihre Rechnungen nach dem Umsatzsteuergesetz aus. Wichtiger ist, ob du die Kleinunternehmerregelung nutzt oder Umsatzsteuer ausweist, und ob deine Kunden Unternehmen, Behörden oder Privatpersonen sind. Eine gute Rechnungssoftware für Selbstständige bildet genau diese Fälle ab.",
                    ],
                    bullets: [
                        "Freiberufler: keine Gewerbesteuer, Rechnungen trotzdem nach § 14 UStG",
                        "Gewerbetreibende: Gewerbeanmeldung, gleiche Pflichtangaben auf der Rechnung",
                        "Kleinunternehmer: keine Umsatzsteuer auf der Rechnung, dafür ein Hinweis auf § 19 UStG",
                        "Nebenberuflich selbstständig: dieselben Rechnungsregeln wie im Hauptberuf",
                    ],
                },
                {
                    title: "Was eine Rechnungssoftware für Selbstständige können muss",
                    body: [
                        "Am Anfang reicht vielen eine Word- oder Excel-Vorlage. Spätestens bei fortlaufenden Rechnungsnummern, wiederkehrenden Kunden, Korrekturen und E-Rechnungen wird das fehleranfällig. Diese Punkte sollte eine Rechnungssoftware für Selbstständige mindestens abdecken:",
                    ],
                    bullets: [
                        "Alle Pflichtangaben nach § 14 Abs. 4 UStG: Name und Anschrift beider Seiten, Steuernummer oder USt-IdNr., Rechnungsdatum, fortlaufende Rechnungsnummer, Leistung, Leistungszeitpunkt, Entgelt sowie Steuersatz und Steuerbetrag oder der Hinweis auf eine Steuerbefreiung",
                        "Kleinunternehmer und Regelbesteuerung sauber getrennt, inklusive Netto- und Bruttopreisen",
                        "E-Rechnung als XRechnung und ZUGFeRD für Kunden, die strukturierte Rechnungen verlangen",
                        "Angebote, die sich ohne Abtippen in Rechnungen umwandeln lassen",
                        "Zahlungserinnerungen und Mahnungen direkt aus der offenen Rechnung",
                        "Stornorechnungen oder Gutschriften statt nachträglich geänderter Rechnungen",
                        "Export für die Steuerberatung, zum Beispiel per DATEV",
                    ],
                },
                {
                    title: "Kleinunternehmer oder Regelbesteuerung?",
                    body: [
                        "Seit dem 1. Januar 2025 kannst du die Kleinunternehmerregelung nutzen, wenn dein Umsatz im Vorjahr höchstens 25.000 € betrug und im laufenden Jahr 100.000 € nicht übersteigt. Dann weist du keine Umsatzsteuer aus und schreibst stattdessen einen Hinweis wie „Gemäß § 19 UStG wird keine Umsatzsteuer berechnet“ auf die Rechnung.",
                        "Überschreitest du die Grenzen, stellst du auf Regelbesteuerung um und weist 19 % oder 7 % Umsatzsteuer aus. In Rechly ist das eine Einstellung in deinen Firmendaten: Rechnungen, Steuerhinweis und Summen passen sich daran an. Ob die Regelung für dich passt, kannst du mit dem Kleinunternehmer-Rechner grob prüfen. Die Entscheidung solltest du im Zweifel mit deiner Steuerberatung abstimmen.",
                    ],
                },
                {
                    title: "E-Rechnung: Was Selbstständige 2025 bis 2028 wissen müssen",
                    body: [
                        "Seit dem 1. Januar 2025 müssen alle inländischen Unternehmen E-Rechnungen empfangen können, auch Freiberufler und Kleinunternehmer. Beim Ausstellen gibt es Übergangsfristen: Ab 2027 müssen Unternehmen mit mehr als 800.000 € Vorjahresumsatz im inländischen B2B-Geschäft E-Rechnungen ausstellen, ab 2028 alle anderen.",
                        "Für Kleinunternehmer gibt es eine Ausnahme: Sie dürfen weiterhin Papier- oder PDF-Rechnungen ausstellen (§ 34a UStDV). Auch Kleinbetragsrechnungen bis 250 € und Rechnungen an Privatkunden sind von der Pflicht ausgenommen. Mit Rechly kannst du schon heute XRechnung und ZUGFeRD erzeugen und eingehende E-Rechnungen mit dem kostenlosen Viewer lesen.",
                    ],
                    bullets: [
                        "Seit 2025: E-Rechnungen empfangen können (alle Unternehmen)",
                        "Ab 2027: E-Rechnungen ausstellen bei über 800.000 € Vorjahresumsatz",
                        "Ab 2028: E-Rechnungen ausstellen für alle im inländischen B2B-Geschäft",
                        "Ausnahmen: Kleinunternehmer, Kleinbetragsrechnungen bis 250 €, Privatkunden",
                    ],
                },
                {
                    title: "Wie Rechly den Alltag von Solo-Selbstständigen vereinfacht",
                    body: [
                        "Rechly konzentriert sich auf die Aufgaben, die Selbstständige jede Woche erledigen: Angebot schreiben, Arbeit erfassen, abrechnen, Zahlungseingang prüfen. Was du nicht brauchst, bleibt aus dem Weg.",
                        "Wer gerne mit KI arbeitet, kann Rechly mit ChatGPT, Claude und anderen Assistenten verbinden und Rechnungsentwürfe per Chat anlegen. Das ist optional: Rechly funktioniert genauso ohne KI.",
                    ],
                    bullets: [
                        "Zeiterfassung mit Timer, ungeabrechnete Zeiten direkt in die Rechnung übernehmen",
                        "Wiederkehrende Rechnungen für Retainer, Wartungsverträge oder monatliche Kurse",
                        "Online-Terminbuchung für Beratung, Coaching oder Unterricht",
                        "Ausgaben erfassen, Bankumsätze importieren und Zahlungen abgleichen",
                        "Im Browser, als Desktop-App für Windows und macOS oder selbst gehostet",
                        "Open Source unter AGPL-3.0: Der Code ist öffentlich einsehbar",
                    ],
                },
                {
                    title: "Checkliste: So findest du die passende Rechnungssoftware",
                    body: [
                        "Viele Anbieter werben mit einem kostenlosen Einstieg. Entscheidend ist, was im Alltag passiert, wenn du mehr Rechnungen schreibst. Prüfe vor dem Start diese Fragen, egal für welches Programm du dich entscheidest:",
                    ],
                    bullets: [
                        "Gibt es ein Limit für Rechnungen, Kunden oder Angebote?",
                        "Sind E-Rechnung (XRechnung/ZUGFeRD) und DATEV-Export enthalten?",
                        "Kannst du deine Daten jederzeit vollständig exportieren?",
                        "Unterstützt die Software Kleinunternehmer und den Wechsel zur Regelbesteuerung?",
                        "Funktioniert sie auf dem Handy, wenn du unterwegs eine Rechnung schreiben musst?",
                        "Brauchst du Buchhaltung und Steuererklärung in einem Tool, oder reicht Rechnungsstellung plus Export an die Steuerberatung?",
                    ],
                },
            ]}
            faqs={[
                {
                    question: "Brauche ich als Selbstständiger eine Rechnungssoftware?",
                    answer: "Gesetzlich vorgeschrieben ist keine. Rechnungen müssen aber alle Pflichtangaben enthalten, fortlaufend nummeriert sein und aufbewahrt werden. Mit einer Rechnungssoftware passieren dabei weniger Fehler, und ab 2027/2028 brauchst du im B2B-Geschäft für E-Rechnungen ohnehin ein passendes Programm, sofern du kein Kleinunternehmer bist.",
                },
                {
                    question: "Ist Rechly auch für Freiberufler ohne Gewerbe geeignet?",
                    answer: "Ja. Für die Rechnung spielt es keine Rolle, ob du Freiberufler oder Gewerbetreibender bist. Rechly funktioniert für beide, ebenso für Nebenberufliche und kleine Teams.",
                },
                {
                    question: "Kann ich Rechly als Kleinunternehmer nutzen?",
                    answer: "Ja. Wenn du in den Firmendaten die Kleinunternehmerregelung aktivierst, weist Rechly keine Umsatzsteuer aus und setzt den Hinweis auf § 19 UStG auf die Rechnung.",
                },
                {
                    question: "Muss ich als Selbstständiger E-Rechnungen schreiben?",
                    answer: "Empfangen musst du E-Rechnungen schon seit 2025. Ausstellen musst du sie im inländischen B2B-Geschäft ab 2027 (über 800.000 € Vorjahresumsatz) beziehungsweise ab 2028. Kleinunternehmer, Kleinbetragsrechnungen bis 250 € und Rechnungen an Privatkunden sind ausgenommen.",
                },
                {
                    question: "Was kostet Rechly?",
                    answer: "Rechly ist Open Source (AGPL-3.0). Du kannst kostenlos im Browser starten, die Desktop-App für Windows und macOS herunterladen oder die Web-App selbst betreiben.",
                },
                {
                    question: "Kann meine Steuerberatung mit den Daten aus Rechly arbeiten?",
                    answer: "Ja. Rechly exportiert deine Rechnungen im DATEV-Format und packt auf Wunsch ein Steuerberater-Paket mit Rechnungen, E-Rechnungs-XML und Ausgabenbelegen für einen Zeitraum. Rechly ersetzt aber keine Steuerberatung und keine Buchhaltungssoftware für die Steuererklärung.",
                },
                {
                    question: "Wie lange muss ich Rechnungen aufbewahren?",
                    answer: "Für Rechnungen und andere Buchungsbelege gilt seit 2025 eine Aufbewahrungsfrist von 8 Jahren. Details findest du im Lexikon unter Aufbewahrungsfristen.",
                },
            ]}
            clusterLinks={[
                {
                    href: "/",
                    title: "Rechnungssoftware für Selbstständige",
                    description: "Alle Funktionen von Rechly im Überblick: Rechnungen, Angebote, E-Rechnung, Ausgaben und mehr.",
                },
                {
                    href: "/vorlagen/freiberufler",
                    title: "Rechnungsvorlage für Freiberufler",
                    description: "Muster mit Pflichtangaben, Stundensatz-Positionen und Hinweisen für freie Berufe.",
                },
                {
                    href: "/vorlagen/it-freelancer",
                    title: "Rechnungsvorlage für IT-Freelancer",
                    description: "Vorlage für Entwicklung, Beratung und Projektarbeit, auch mit Kunden im Ausland.",
                },
                {
                    href: "/kleinunternehmer-rechnung",
                    title: "Kleinunternehmer Rechnung",
                    description: "Welche Angaben auf Rechnungen nach § 19 UStG gehören und wie der Hinweis lautet.",
                },
                {
                    href: "/e-rechnung-software",
                    title: "E-Rechnung Software",
                    description: "XRechnung und ZUGFeRD erstellen, prüfen und exportieren, mit den Fristen bis 2028.",
                },
                {
                    href: "/tools/stundensatz-rechner",
                    title: "Stundensatz-Rechner",
                    description: "Welchen Stundensatz du als Selbstständiger brauchst, um deine Kosten zu decken.",
                },
                {
                    href: "/angebot-schreiben",
                    title: "Angebot schreiben",
                    description: "Aufbau, Inhalte und Muster für Angebote, die du später direkt abrechnen kannst.",
                },
            ]}
        />
    );
}
