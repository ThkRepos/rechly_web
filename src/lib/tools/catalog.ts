/**
 * Comprehensive catalog of German Business Superapp micro-tools.
 * Every tool runs client-side without registration, zero ads, zero tracking,
 * and feeds directly into Rechly's deterministic workflow.
 */

import { PER_DIEM_SOURCE, POPULAR_PER_DIEMS } from "./taxRates";

export interface ToolTableData {
    title?: string;
    caption: string;
    headers: string[];
    rows: string[][];
    source?: string;
}

export interface ToolDefinition {
    id: string;
    slug: string;
    path: string;
    title: string;
    shortTitle: string;
    eyebrow: string;
    category: "Tagesgeschäft & E-Rechnung" | "Finanzen & Steuern" | "Kalkulation & HR" | "Recht & Vorlagen";
    description: string;
    metaTitle: string;
    metaDescription: string;
    keywords: string[];
    badge?: string;
    /** "server": the input is sent to the Rechly server and not stored. Default: browser only. */
    processing?: "server";
    icon: string;
    lastModified?: string;
    guideSections: Array<{
        title: string;
        content: string[];
        bullets?: string[];
        table?: ToolTableData;
        links?: Array<{ href: string; label: string }>;
    }>;
    /** Short facts table shown above the tool */
    factTable?: ToolTableData;
    faqs: Array<{
        question: string;
        answer: string;
    }>;
    relatedToolIds: string[];
}

export const TOOLS_CATALOG: ToolDefinition[] = [
    {
        id: "e-rechnung-viewer",
        slug: "e-rechnung-viewer",
        path: "/tools/e-rechnung-viewer",
        title: "E-Rechnung Viewer kostenlos: XRechnung & ZUGFeRD online öffnen",
        shortTitle: "E-Rechnung & XRechnung Viewer",
        eyebrow: "E-RECHNUNG & XRECHNUNG ANZEIGEN",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Öffnen Sie XRechnung-XML (UBL oder CII) und unkomprimierte ZUGFeRD-PDFs kostenlos direkt im Browser. Rechnungsnummer, Aussteller, Beträge, Roh-XML und CSV-Export – ohne Anmeldung und ohne Datei-Upload.",
        metaTitle: "E-Rechnung & XRechnung Viewer kostenlos: XML ohne Upload",
        metaDescription:
            "E-Rechnung online öffnen: XRechnung-XML (UBL/CII) und unkomprimierte ZUGFeRD-PDFs kostenlos direkt im Browser lesbar anzeigen – ohne Anmeldung und Upload.",
        keywords: [
            "E-Rechnung Viewer",
            "E-Rechnung Viewer kostenlos",
            "XRechnung Viewer",
            "XRechnung Viewer kostenlos",
            "XRechnung öffnen",
            "ZUGFeRD Viewer online",
        ],
        icon: "FileSearchOutlined",
        lastModified: "2026-12-04",
        guideSections: [
            {
                title: "So öffnen Sie eine E-Rechnung (XRechnung & ZUGFeRD)",
                content: ["Eine XRechnung enthält strukturierte XML-Daten. Ein normaler PDF-Reader zeigt diese nicht als Rechnung an. Der E-Rechnung Viewer liest ausgewählte Rechnungsdaten aus UBL- und CII-XML und stellt sie direkt im Browser übersichtlich dar."],
                bullets: [
                    "Wählen Sie die XML-Datei von Ihrem Gerät oder ziehen Sie sie in das Dateifeld.",
                    "Vergleichen Sie Rechnungsnummer, Aussteller, Datum und Summen mit Ihrer Bestellung.",
                    "Öffnen Sie bei Bedarf die Roh-XML-Ansicht oder speichern Sie die angezeigten Eckdaten als CSV.",
                ],
            },
            {
                title: "XRechnung, ZUGFeRD und normale PDF: Was lässt sich öffnen?",
                content: [
                    "XRechnung-XML in UBL oder CII wird direkt gelesen. Bei ZUGFeRD-/Factur-X-PDFs versucht der Viewer, unkomprimiert eingebettete XML zu finden. Komprimierte Anhänge und andere PDF-Strukturen werden derzeit nicht zuverlässig ausgelesen. Extrahieren Sie in diesem Fall die eingebettete XML mit einem geeigneten PDF-Programm und öffnen Sie sie separat.",
                    "Eine gewöhnliche PDF oder ein Scan enthält nicht automatisch strukturierte Rechnungsdaten. Dieser Viewer führt keine Texterkennung (OCR) durch. Er zeigt ausgewählte Kopfdaten und Summen; eine vollständige Positionsdarstellung ist nicht enthalten.",
                ],
            },
            {
                title: "Anzeigen ist keine vollständige E-Rechnungsvalidierung",
                content: [
                    "Ein erfolgreiches Einlesen bestätigt weder die Vollständigkeit einer Rechnung noch ihre Konformität mit EN 16931 oder XRechnung. Auch die PDF/A-3-Konformität wird hier nicht geprüft. Für eine technische Prüfung nutzen Sie den kostenlosen E-Rechnung Validator von Rechly oder einen anderen Validator mit passender KoSIT-Konfiguration.",
                    "Die Datei wird lokal auf Ihrem Gerät verarbeitet. Der Viewer lädt sie nicht auf den Rechly-Server hoch. Eine lesbare Anzeige ersetzt außerdem kein revisionsgerechtes Archiv: Bewahren Sie die Originaldatei in Ihrem dafür vorgesehenen System auf.",
                ],
                links: [
                    { href: "/tools/e-rechnung-validator", label: "E-Rechnung Validator: XRechnung & ZUGFeRD kostenlos prüfen" },
                    { href: "https://github.com/itplr-kosit/validator", label: "KoSIT Validator: technische Prüfung von XML-Dokumenten" },
                    { href: "/e-rechnung-software", label: "E-Rechnungen mit Rechly erstellen und verwalten" },
                    { href: "/desktop", label: "Rechly Desktop: E-Rechnungen offline erstellen" },
                    { href: "/open-source", label: "Quellcode und Selbsthosting von Rechly" },
                ],
            },
        ],
        faqs: [
            { question: "Wie kann ich eine XRechnung kostenlos öffnen?", answer: "Wählen Sie hier eine XRechnung-XML in UBL oder CII aus. Der Viewer zeigt ausgewählte Rechnungsdaten direkt im Browser an. Sie benötigen kein Konto und laden die Datei nicht auf einen Server hoch." },
            { question: "Kann ich eine XRechnung als PDF speichern?", answer: "Mit der Druckfunktion Ihres Browsers können Sie die Anzeige als PDF speichern. Diese Ansicht ist keine neue E-Rechnung und ersetzt die ursprüngliche XML-Datei nicht. Ein gestalteter Rechnungs-PDF-Export ist in diesem Viewer nicht enthalten." },
            { question: "Kann ich eine ZUGFeRD-PDF online ansehen?", answer: "Der Viewer kann bestimmte PDFs mit unkomprimiert eingebetteter Rechnungs-XML auslesen. Nicht alle ZUGFeRD-PDFs werden unterstützt. Wird kein Anhang erkannt, extrahieren Sie die XML mit einem geeigneten PDF-Programm und öffnen Sie diese Datei hier separat." },
            { question: "Prüft der Viewer die Gültigkeit meiner E-Rechnung?", answer: "Nein. Er liest Daten aus unterstützten XML-Strukturen. Eine vollständige Prüfung gegen XRechnung, EN 16931, KoSIT-Regeln oder PDF/A-3 findet nicht statt." },
            { question: "Werden meine Rechnungsdateien hochgeladen?", answer: "Nein. Das Einlesen erfolgt lokal im Browser. Die ausgewählte Rechnungsdatei wird durch diesen Viewer nicht an den Rechly-Server gesendet." },
        ],
        relatedToolIds: ["e-rechnung-validator", "e-rechnungspflicht-check", "ust-idnr-pruefen", "girocode-generator", "leitweg-id-pruefen"],
    },
    {
        id: "e-rechnung-validator",
        slug: "e-rechnung-validator",
        path: "/tools/e-rechnung-validator",
        processing: "server",
        title: "E-Rechnung Validator kostenlos: XRechnung & ZUGFeRD online prüfen",
        shortTitle: "E-Rechnung Validator",
        eyebrow: "XRECHNUNG & ZUGFERD PRÜFEN",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Prüfen Sie XRechnung (XML) und ZUGFeRD-/Factur-X-PDFs kostenlos mit dem KoSIT-Validator und Mustang. Sie erhalten einen verständlichen Prüfbericht mit Erklärung zu jedem Fehler. Ohne Anmeldung; die Datei wird nicht gespeichert.",
        metaTitle: "E-Rechnung Validator: XRechnung & ZUGFeRD kostenlos prüfen",
        metaDescription:
            "XRechnung und ZUGFeRD online validieren: Prüfung mit KoSIT-Validator und Mustang, Bericht auf Deutsch mit Erklärungen. Kostenlos, ohne Anmeldung, ohne Speicherung.",
        keywords: [
            "E-Rechnung Validator",
            "XRechnung Validator",
            "XRechnung prüfen",
            "XRechnung validieren",
            "ZUGFeRD Validator",
            "ZUGFeRD prüfen",
            "E-Rechnung prüfen kostenlos",
            "KoSIT Validator online",
        ],
        badge: "Neu",
        icon: "FileSearchOutlined",
        lastModified: "2026-12-12",
        guideSections: [
            {
                title: "So prüfen Sie eine E-Rechnung",
                content: [
                    "Laden Sie eine XRechnung als XML-Datei oder eine ZUGFeRD-/Factur-X-Rechnung als PDF hoch. Der Validator erkennt das Format am Inhalt der Datei, prüft sie und zeigt das Ergebnis: gültig, gültig mit Warnungen oder ungültig.",
                    "Zu jedem Fehler sehen Sie die Regel (zum Beispiel BR-DE-15), eine kurze Erklärung auf Deutsch, die Originalmeldung des Prüfwerkzeugs und die Stelle im Dokument.",
                ],
                bullets: [
                    "XRechnung in CII- oder UBL-Syntax: Prüfung mit dem KoSIT-Validator und der XRechnung-Konfiguration",
                    "ZUGFeRD / Factur-X (PDF): Prüfung der eingebetteten XML und des PDF/A-3 mit Mustang",
                    "Hinweis, wenn eine PDF-Datei keine Rechnungsdaten enthält oder das Profil (MINIMUM, BASIC WL) nicht als E-Rechnung gilt",
                ],
            },
            {
                title: "Womit wird geprüft?",
                content: [
                    "Die Prüfung nutzt dieselben frei verfügbaren Werkzeuge, mit denen Rechly seine eigenen E-Rechnungen testet: den KoSIT-Validator 1.6.3 mit der XRechnung-Konfiguration 3.0.2 (Stand 31.08.2026) und Mustang 2.26.0.",
                    "Der KoSIT-Validator prüft XML-Schema, die Regeln der europäischen Norm EN 16931 und die deutschen XRechnung-Regeln. Er ist nur für Dokumente anwendbar, die sich als XRechnung ausweisen. Mustang prüft EN-16931-Regeln und bei PDF-Dateien zusätzlich das PDF/A-3 und die Metadaten.",
                ],
                links: [
                    { href: "https://github.com/itplr-kosit/validator", label: "KoSIT-Validator (Open Source)" },
                    { href: "https://github.com/itplr-kosit/validator-configuration-xrechnung", label: "Prüfkonfiguration XRechnung" },
                    { href: "https://www.mustangproject.org/", label: "Mustang-Projekt (Open Source)" },
                ],
            },
            {
                title: "Was passiert mit meiner Datei?",
                content: [
                    "Die Datei wird zur Prüfung an den Rechly-Server übertragen, dort im Arbeitsspeicher geprüft und nicht gespeichert. Zum Schutz vor Missbrauch gelten eine Größengrenze von 10 MB und eine Begrenzung der Anzahl der Prüfungen.",
                    "Die Prüfung ist technisch: Sie sagt nichts über die inhaltliche Richtigkeit, die steuerliche Behandlung oder besondere Anforderungen des Empfängers. Sie ist keine Steuer- oder Rechtsberatung.",
                ],
                links: [
                    { href: "/tools/e-rechnung-viewer", label: "E-Rechnung im Browser ansehen (ohne Upload)" },
                    { href: "/tools/e-rechnungspflicht-check", label: "E-Rechnungspflicht-Check: Ab wann gilt die Pflicht?" },
                    { href: "/e-rechnung-software", label: "Gültige E-Rechnungen mit Rechly erstellen" },
                ],
            },
        ],
        faqs: [
            { question: "Wie kann ich eine XRechnung kostenlos prüfen?", answer: "Laden Sie die XML-Datei hier hoch. Der Validator prüft sie mit dem KoSIT-Validator und der XRechnung-Konfiguration sowie mit Mustang und zeigt einen Bericht mit Erklärungen. Sie brauchen kein Konto." },
            { question: "Kann ich auch eine ZUGFeRD-PDF prüfen?", answer: "Ja. Bei PDF-Dateien prüft Mustang die eingebettete Rechnungs-XML gegen die Norm EN 16931 und zusätzlich, ob die Datei ein gültiges PDF/A-3 ist." },
            { question: "Wird meine Rechnung gespeichert?", answer: "Nein. Die Datei wird nur für die Prüfung im Arbeitsspeicher verarbeitet und danach verworfen. Sie wird nicht gespeichert." },
            { question: "Was bedeutet ein Fehler wie BR-DE-15?", answer: "Das ist die Nummer einer Prüfregel. BR-DE-Regeln stammen aus dem deutschen Standard XRechnung, BR- und BR-CO-Regeln aus der europäischen Norm EN 16931. Der Bericht erklärt die häufigsten Regeln auf Deutsch." },
            { question: "Warum ist der KoSIT-Validator bei meiner ZUGFeRD-Rechnung nicht anwendbar?", answer: "Die XRechnung-Konfiguration des KoSIT-Validators prüft nur Dokumente, die sich als XRechnung ausweisen. Eine ZUGFeRD-Rechnung im Profil EN 16931 wird deshalb mit Mustang geprüft." },
            { question: "Ist eine gültige Prüfung eine Garantie?", answer: "Nein. Die Prüfung ist technisch. Sie bestätigt nicht die inhaltliche Richtigkeit oder die steuerliche Behandlung und ersetzt keine Steuer- oder Rechtsberatung." },
        ],
        relatedToolIds: ["e-rechnung-viewer", "e-rechnungspflicht-check", "leitweg-id-pruefen"],
    },
    {
        id: "e-rechnungspflicht-check",
        slug: "e-rechnungspflicht-check",
        path: "/tools/e-rechnungspflicht-check",
        title: "E-Rechnungspflicht-Check: Ab wann muss ich E-Rechnungen ausstellen?",
        shortTitle: "E-Rechnungspflicht-Check",
        eyebrow: "E-RECHNUNGSPFLICHT 2027 / 2028",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Prüfen Sie in 30 Sekunden, ab wann Sie E-Rechnungen ausstellen müssen: ab 1. Januar 2027 bei mehr als 800.000 € Gesamtumsatz 2026, sonst ab 1. Januar 2028. Mit Ausnahmen für Kleinunternehmer, Privatkunden und Kleinbeträge – ohne Anmeldung, nichts wird gespeichert.",
        metaTitle: "E-Rechnungspflicht-Check 2027/2028: Bin ich betroffen?",
        metaDescription:
            "E-Rechnungspflicht kostenlos prüfen: Ausstellen ab 2027 (über 800.000 € Umsatz) oder 2028, Empfang seit 2025. Mit Ausnahmen für Kleinunternehmer und B2C.",
        keywords: [
            "E-Rechnungspflicht",
            "E-Rechnungspflicht 2027",
            "E-Rechnungspflicht 2028",
            "E-Rechnung Pflicht ab wann",
            "E-Rechnung Kleinunternehmer",
            "E-Rechnung 800.000 Euro",
            "E-Rechnung Übergangsfrist",
        ],
        badge: "Neu",
        icon: "FileSearchOutlined",
        lastModified: "2026-12-12",
        guideSections: [
            {
                title: "Ab wann gilt die E-Rechnungspflicht?",
                content: [
                    "Seit dem 1. Januar 2025 müssen alle inländischen Unternehmen E-Rechnungen empfangen können. Für das Ausstellen gelten Übergangsfristen nach § 27 Abs. 38 UStG.",
                    "Bis zum 31. Dezember 2026 dürfen alle Unternehmen weiter Papierrechnungen oder, mit Zustimmung des Empfängers, PDF-Rechnungen ausstellen. Im Jahr 2027 gilt das nur noch für Unternehmen, deren Gesamtumsatz im Vorjahr (2026) nicht mehr als 800.000 € betragen hat. Ab dem 1. Januar 2028 müssen alle Unternehmen für Leistungen an inländische Unternehmer E-Rechnungen ausstellen.",
                ],
                bullets: [
                    "Seit 1. Januar 2025: E-Rechnungen empfangen können (alle Unternehmen)",
                    "Ab 1. Januar 2027: E-Rechnungen ausstellen bei mehr als 800.000 € Gesamtumsatz 2026",
                    "Ab 1. Januar 2028: E-Rechnungen ausstellen für alle übrigen Unternehmen",
                ],
            },
            {
                title: "Wer ist ausgenommen?",
                content: [
                    "Die Pflicht betrifft nur Leistungen zwischen Unternehmern, die beide im Inland ansässig sind (B2B). Rechnungen an Privatkunden und an Empfänger im Ausland sind nicht betroffen.",
                    "Kleinunternehmer nach § 19 UStG dürfen ihre Rechnungen immer als sonstige Rechnung ausstellen (§ 34a UStDV). Empfangen können müssen sie E-Rechnungen trotzdem. Kleinbetragsrechnungen bis 250 € (§ 33 UStDV), Fahrausweise (§ 34 UStDV) und nach § 4 Nr. 8 bis 29 UStG steuerfreie Umsätze sind ebenfalls ausgenommen.",
                ],
            },
            {
                title: "Was zählt als E-Rechnung?",
                content: [
                    "Eine E-Rechnung ist ein strukturierter Datensatz nach der europäischen Norm EN 16931, zum Beispiel eine XRechnung (XML) oder eine ZUGFeRD-Rechnung ab Version 2.0.1 (PDF mit eingebetteter XML, nicht in den Profilen MINIMUM und BASIC-WL). Eine einfache PDF-Datei ist keine E-Rechnung.",
                    "Mit Rechly erstellen Sie XRechnung und ZUGFeRD kostenlos. Dieser Check ist eine allgemeine Information und keine Steuer- oder Rechtsberatung.",
                ],
                links: [
                    { href: "/tools/e-rechnung-validator", label: "E-Rechnung kostenlos prüfen (KoSIT & Mustang)" },
                    { href: "/tools/e-rechnung-viewer", label: "E-Rechnung im Browser ansehen" },
                    { href: "/lexikon/e-rechnung-pflicht", label: "Lexikon: E-Rechnungspflicht im Detail" },
                    { href: "/e-rechnung-software", label: "E-Rechnungen mit Rechly erstellen" },
                ],
            },
            {
                title: "Quellen (Stand: 12.12.2026)",
                content: [
                    "Die Grenzwerte und Stichtage in diesem Check stammen aus den folgenden Vorschriften. Die Verwaltungsauffassung steht in den BMF-Schreiben vom 15.10.2024, 15.10.2025 und 15.10.2026 zur Einführung der E-Rechnung sowie in den FAQ des Bundesfinanzministeriums.",
                ],
                links: [
                    { href: "https://www.gesetze-im-internet.de/ustg_1980/__27.html", label: "§ 27 Abs. 38 UStG: Übergangsregeln und 800.000-€-Grenze" },
                    { href: "https://www.gesetze-im-internet.de/ustg_1980/__14.html", label: "§ 14 UStG: E-Rechnung zwischen inländischen Unternehmern" },
                    { href: "https://www.gesetze-im-internet.de/ustg_1980/__19.html", label: "§ 19 UStG: Kleinunternehmer und Gesamtumsatz" },
                    { href: "https://www.gesetze-im-internet.de/ustdv_1980/__34a.html", label: "§ 34a UStDV: Rechnungen von Kleinunternehmern" },
                    { href: "https://www.gesetze-im-internet.de/ustdv_1980/__33.html", label: "§ 33 UStDV: Kleinbetragsrechnungen bis 250 €" },
                    { href: "https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html", label: "Bundesfinanzministerium: FAQ zur E-Rechnung" },
                ],
            },
        ],
        faqs: [
            { question: "Ab wann muss ich E-Rechnungen ausstellen?", answer: "Ab dem 1. Januar 2027, wenn Ihr Gesamtumsatz im Jahr 2026 mehr als 800.000 € betragen hat. Alle anderen Unternehmen müssen ab dem 1. Januar 2028 E-Rechnungen ausstellen. Das gilt für Leistungen an Unternehmer im Inland (§ 27 Abs. 38 UStG)." },
            { question: "Müssen Kleinunternehmer E-Rechnungen ausstellen?", answer: "Nein. Kleinunternehmer nach § 19 UStG dürfen ihre Rechnungen immer als sonstige Rechnung, also auf Papier oder als PDF, ausstellen (§ 34a UStDV). Empfangen können müssen sie E-Rechnungen aber seit dem 1. Januar 2025." },
            { question: "Gilt die E-Rechnungspflicht auch für Rechnungen an Privatkunden?", answer: "Nein. Die Pflicht gilt nur für Leistungen an andere Unternehmer, wenn beide im Inland ansässig sind. Rechnungen an Privatkunden (B2C) sind nicht betroffen." },
            { question: "Was gilt bei genau 800.000 € Umsatz?", answer: "Die Übergangsregel für 2027 gilt, wenn der Gesamtumsatz 2026 nicht mehr als 800.000 € betragen hat. Bei genau 800.000 € beginnt die Ausstellungspflicht also erst am 1. Januar 2028." },
            { question: "Muss ich schon jetzt E-Rechnungen empfangen können?", answer: "Ja. Seit dem 1. Januar 2025 muss jedes inländische Unternehmen E-Rechnungen empfangen können. Dafür genügt ein E-Mail-Postfach." },
            { question: "Werden meine Angaben gespeichert?", answer: "Nein. Der Check rechnet nur in Ihrem Browser. Ihre Angaben werden nicht an Rechly übertragen und nicht gespeichert." },
        ],
        relatedToolIds: ["e-rechnung-validator", "e-rechnung-viewer", "kleinunternehmer-rechner"],
    },
    {
        id: "girocode-generator",
        slug: "girocode-generator",
        path: "/tools/girocode-generator",
        title: "GiroCode Generator für Rechnungen: SEPA-QR-Code kostenlos erstellen",
        shortTitle: "GiroCode Generator",
        eyebrow: "EPC-QR-CODE FÜR RECHNUNGEN & SEPA",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Erstellen Sie kostenlos einen GiroCode (EPC-QR-Code) mit Empfänger, IBAN, Betrag und Verwendungszweck für Ihre Rechnung. Sofort als PNG herunterladen – ohne Anmeldung und direkt im Browser.",
        metaTitle: "GiroCode für Rechnung erstellen – kostenloser Generator",
        metaDescription:
            "GiroCode (EPC-QR-Code) für Rechnungen & SEPA-Überweisungen kostenlos im Browser erstellen und als PNG herunterladen – ohne Anmeldung und ohne Datenupload.",
        keywords: [
            "GiroCode für Rechnung erstellen",
            "GiroCode erstellen",
            "Giro Code Generator",
            "EPC QR Code Generator",
            "SEPA QR Code kostenlos",
            "QR-Code für Überweisung erstellen",
        ],
        badge: "Beliebt",
        icon: "QrcodeOutlined",
        lastModified: "2026-12-04",
        guideSections: [
            {
                title: "GiroCode für Ihre Rechnung in drei Schritten erstellen",
                content: ["Ein GiroCode speichert Überweisungsdaten als genormten EPC-QR-Code. Eine kompatible Banking-App übernimmt die Angaben direkt in eine SEPA-Überweisung. Ihr Kunde prüft die Daten und gibt die Zahlung selbst frei – Zahlendreher bei IBAN und Rechnungsnummer entfallen."],
                bullets: [
                    "Tragen Sie Empfängername und IBAN ein; ergänzen Sie Betrag, Verwendungszweck und bei Bedarf den BIC.",
                    "Prüfen Sie die Angaben und laden Sie den erzeugten GiroCode als PNG herunter.",
                    "Fügen Sie die Grafik gut lesbar in Ihre Rechnung ein und testen Sie sie mit Ihrer Banking-App.",
                ],
                links: [
                    { href: "/tools/rechnungsgenerator", label: "Eine Rechnung mit Zahlungsdaten erstellen" },
                    { href: "/rechnung-schreiben", label: "Pflichtangaben auf Rechnungen (§ 14 UStG)" },
                    { href: "/desktop", label: "GiroCode automatisch auf PDF-Rechnungen mit Rechly Desktop" },
                ],
            },
            {
                title: "Beispiel: Eine Rechnung per QR-Code bezahlen",
                content: [
                    "Bei einer Rechnung über 119,00 € kann der Verwendungszweck beispielsweise „Rechnung RE-2026-042“ lauten. Nach dem Scan erscheinen Empfänger, IBAN, 119,00 € und diese Rechnungsnummer direkt in der Überweisungsmaske.",
                    "Ein GiroCode ist keine Zahlungsbestätigung und löst selbst keine Überweisung aus. Seine Unterstützung hängt von der Banking-App ab. Verwenden Sie möglichst deren Überweisungs-Scanner und prüfen Sie die Daten vor der Freigabe.",
                ],
            },
        ],
        faqs: [
            { question: "Ist der GiroCode Generator kostenlos und ohne Anmeldung nutzbar?", answer: "Ja. Sie können den GiroCode direkt im Browser erstellen und als PNG herunterladen. Eine Registrierung bei Rechly ist dafür nicht erforderlich." },
            { question: "Kann ich den QR-Code als SVG herunterladen?", answer: "Der Online-Generator bietet derzeit einen PNG-Download an. In Rechly Web und Rechly Desktop wird der GiroCode beim Rechnungs-PDF-Export direkt eingebettet." },
            { question: "Funktioniert ein GiroCode mit jeder Banking-App?", answer: "Die App muss EPC-QR-Codes für SEPA-Überweisungen unterstützen. Nutzen Sie den Überweisungs-Scanner Ihrer App und testen Sie den Code vor dem Versand. Ein allgemeiner Kamera-Scanner erkennt das Zahlungsformat nicht immer." },
            { question: "Kann ich den GiroCode direkt auf meine Rechly-Rechnungen drucken?", answer: "Ja. Hinterlegen Sie Ihre Bankverbindung in Rechly (Web oder Desktop) und aktivieren Sie den GiroCode für den Rechnungs-PDF-Export. Prüfen Sie vor dem Versand die hinterlegten Zahlungsdaten." },
        ],
        relatedToolIds: ["e-rechnung-viewer", "ust-idnr-pruefen", "skontorechner"],
    },
    {
        id: "verzugszinsen-rechner",
        slug: "verzugszinsen-rechner",
        path: "/tools/verzugszinsen-rechner",
        title: "Verzugszinsen-Rechner: Gesetzliche Zinsen & 40 € Mahnpauschale berechnen",
        shortTitle: "Verzugszinsen-Rechner",
        eyebrow: "§ 288 BGB & BUNDESBANK",
        category: "Finanzen & Steuern",
        description:
            "Berechne tagesgenaue gesetzliche Verzugszinsen nach §§ 286, 288 BGB mit den aktuellen Basiszinssätzen der Deutschen Bundesbank. Inklusive 40 € Verzugspauschale für B2B und fertigem Mahnschreiben-Generator.",
        metaTitle: "Verzugszinsen-Rechner: BGB-Zinsen & 40 € Pauschale",
        metaDescription:
            "Tagesgenauer Verzugszinsen-Rechner nach § 288 BGB mit aktuellen Bundesbank-Basiszinssätzen, 40 € Verzugspauschale (B2B) und kostenloser Mahnvorlage.",
        keywords: [
            "Verzugszinsen berechnen",
            "Verzugszinsen Rechner aktuell",
            "Verzugskosten berechnen",
            "Zahlungsverzug berechnen",
            "Basiszinssatz Bundesbank",
            "40 Euro Verzugspauschale B2B",
            "Mahnung Verzugszinsen Muster",
            "§ 288 BGB Zinsen",
        ],
        badge: "§ 288 BGB",
        lastModified: "2026-11-28",
        icon: "DollarOutlined",
        guideSections: [
            {
                title: "Gesetzliche Grundlagen für Verzugszinsen in Deutschland",
                content: [
                    "Gerät ein Kunde mit der Begleichung einer fälligen Rechnung in Verzug, steht dem Gläubiger kraft Gesetzes ein Zinsanspruch nach § 288 BGB zu. Eine Mahnung ist oft nicht einmal erforderlich, wenn das Zahlungsziel kalendermäßig bestimmt war (§ 286 Abs. 2 Nr. 1 BGB).",
                    "Die Höhe des Verzugszinssatzes richtet sich nach dem halbjährlich von der Deutschen Bundesbank bekannt gegebenen Basiszinssatz nach § 247 BGB:",
                ],
                bullets: [
                    "B2B (Geschäftskunden): Basiszinssatz + 9 Prozentpunkte (§ 288 Abs. 2 BGB)",
                    "B2C (Verbraucher): Basiszinssatz + 5 Prozentpunkte (§ 288 Abs. 1 BGB)",
                    "Gesetzliche Verzugspauschale von 40 € bei Geschäftskunden (§ 288 Abs. 5 BGB) – ohne Schadensnachweis sofort fällig!",
                ],
            },
        ],
        faqs: [
            {
                question: "Wann genau beginnt der Zahlungsverzug?",
                answer: "Der Verzug beginnt am Tag nach dem vertraglich vereinbarten Fälligkeitsdatum. Bei Entgeltforderungen gerät ein Schuldner spätestens 30 Tage nach Zugang der Rechnung in Verzug (§ 286 Abs. 3 BGB).",
            },
            {
                question: "Darf ich die 40 € Verzugspauschale auch bei Verbrauchern verlangen?",
                answer: "Nein, die 40 € Verzugspauschale nach § 288 Abs. 5 BGB gilt ausschließlich für Forderungen gegen andere Unternehmer (B2B). Bei Verbrauchern können nur tatsächliche Mahnkosten (z. B. Porto) geltend gemacht werden.",
            },
        ],
        relatedToolIds: ["skontorechner", "girocode-generator", "e-rechnung-viewer"],
    },
    {
        id: "ust-idnr-pruefen",
        slug: "ust-idnr-pruefen",
        processing: "server",
        path: "/tools/ust-idnr-pruefen",
        title: "USt-IdNr. prüfen (VIES) – kostenloser EU-Prüfer mit Nachweis",
        shortTitle: "USt-IdNr. Prüfer (VIES)",
        eyebrow: "VIES & § 6a / § 13b UStG",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Prüfen Sie Umsatzsteuer-Identifikationsnummern (USt-IdNr. / UID) von Geschäftspartnern in Deutschland und der EU kostenlos in Echtzeit über das offizielle VIES-System der Europäischen Kommission – ohne Anmeldung und mit druckfertigem Prüfnachweis.",
        metaTitle: "USt-IdNr. prüfen (VIES) – kostenlos",
        metaDescription:
            "USt-IdNr. & UID-Nummer (Deutschland & EU) kostenlos und ohne Anmeldung live über die offizielle EU-VIES-Schnittstelle prüfen – inkl. Druck-Prüfnachweis.",
        keywords: [
            "USt-IdNr prüfen",
            "USt ID Prüfer",
            "VIES USt ID prüfen",
            "USt Prüfer",
            "UID Prüfer",
            "VIES UID Prüfung",
            "UID Nummer Deutschland prüfen",
            "Umsatzsteuer-Identifikationsnummer prüfen",
            "VIES VAT check",
        ],
        badge: "Offizielle EU VIES",
        lastModified: "2026-12-04",
        icon: "SafetyCertificateOutlined",
        guideSections: [
            {
                title: "So funktioniert die VIES-Prüfung Ihrer USt-IdNr.",
                content: [
                    "Geben Sie das Länderkürzel (z. B. DE, AT, NL, FR) und die Umsatzsteuer-Identifikationsnummer Ihres Geschäftspartners ein. Der Prüfer sendet eine Live-Anfrage an das offizielle VIES-Register (VAT Information Exchange System) der Europäischen Kommission.",
                    "Innerhalb von Sekunden erhalten Sie den aktuellen Gültigkeitsstatus sowie – soweit vom jeweiligen Mitgliedstaat freigegeben – Firmenname, Anschrift und einen druckfertigen Prüfnachweis mit Zeitstempel für Ihre Buchhaltung.",
                ],
                bullets: [
                    "Echtzeit-Abfrage direkt über das offizielle EU-VIES-Register",
                    "Kostenlos und ohne Anmeldung für alle 27 EU-Mitgliedstaaten nutzbar",
                    "Druckfertiger Prüfnachweis mit Zeitstempel für die 10-jährige Aufbewahrung",
                ],
                links: [
                    { href: "/rechnung-schreiben", label: "Pflichtangaben auf EU- und Inlandsrechnungen (§ 14 UStG)" },
                    { href: "/e-rechnung-software", label: "E-Rechnungen (XRechnung & ZUGFeRD) kostenlos erstellen" },
                    { href: "/tools/e-rechnung-viewer", label: "XRechnung & E-Rechnung Viewer" },
                ],
            },
            {
                title: "Warum die USt-IdNr.-Prüfung bei EU-Geschäften Pflicht ist",
                content: [
                    "Liefern Sie Waren oder Dienstleistungen steuerfrei an ein Unternehmen im EU-Ausland (innergemeinschaftliche Lieferung nach § 6a UStG oder B2B-Dienstleistung nach § 13b UStG / Reverse Charge), haften Sie für die deutsche Umsatzsteuer, falls die USt-IdNr. Ihres Kunden ungültig ist.",
                    "Finanzämter und Bundesfinanzhof (BFH) verlangen, dass Unternehmer die Prüfung zum Zeitpunkt der Leistungserbringung dokumentieren und die Nachweise gemäß § 14b UStG aufbewahren. Für eine amtliche qualifizierte Bestätigung mit deutscher Absender-USt-IdNr. steht zusätzlich das Portal des Bundeszentralamts für Steuern (BZSt) bereit.",
                ],
                bullets: [
                    "Schützt vor 19 % Umsatzsteuer-Nachzahlungen bei Betriebsprüfungen",
                    "Dokumentiert Gültigkeit und Abfragedatum sauber je Geschäftspartner",
                    "Ideal vor der ersten steuerfreien EU-Rechnung oder Reverse-Charge-Abrechnung",
                ],
            },
        ],
        faqs: [
            {
                question: "Wie funktioniert die kostenlose VIES USt-IdNr.-Prüfung?",
                answer: "Sie wählen das EU-Land und geben die USt-IdNr. Ihres Kunden ein. Der Prüfer fragt den aktuellen Status live beim offiziellen VIES-Dienst der EU-Kommission ab und erstellt eine druckbare Übersicht mit Datum und Ergebnis – kostenlos und ohne Anmeldung.",
            },
            {
                question: "Warum wird bei manchen deutschen Nummern kein Name angezeigt?",
                answer: "Deutschland und einige weitere EU-Staaten gestatten aus Datenschutzgründen keine unbeschränkte Namensoffenlegung im automatisierten VIES-Verfahren. Der Status „GÜLTIG“ bestätigt dennoch die aktive amtliche Registrierung der Nummer.",
            },
            {
                question: "Wie lange muss ich den Prüfnachweis der USt-IdNr. aufbewahren?",
                answer: "Bewahren Sie den Nachweis der USt-IdNr.-Prüfung zusammen mit den jeweiligen Ausgangsrechnungen als Buchungsbeleg auf, damit Sie bei einer Betriebsprüfung die Steuerfreiheit nach § 6a oder § 13b UStG zweifelsfrei belegen können.",
            },
        ],
        relatedToolIds: ["leitweg-id-pruefen", "e-rechnung-viewer", "girocode-generator"],
    },
    {
        id: "skontorechner",
        slug: "skontorechner",
        path: "/tools/skontorechner",
        title: "Skontorechner: Skonto, Effektivzins & Vorsteuerkorrektur (§ 17 UStG)",
        shortTitle: "Skontorechner",
        eyebrow: "SKONTO & FINANZIERUNG",
        category: "Finanzen & Steuern",
        description:
            "Berechne Skonto-Ersparnis, Zahlungsbetrag, den enormen effektiven Jahreszins (p. a.) und den Vorsteuerabzug nach § 17 UStG. Finde heraus, ob sich die Nutzung von Kontokorrentkrediten für Skontoabzug lohnt.",
        metaTitle: "Skontorechner kostenlos: 2 % & 3 % Skonto + Effektivzins",
        metaDescription:
            "Kostenloser Skontorechner online: Skonto-Abzug (z. B. 2 % oder 3 %), Zahlbetrag, Vorsteuerkorrektur (§ 17 UStG) & Effektivzins p. a. sofort berechnen.",
        keywords: [
            "Skontorechner",
            "Skonto berechnen",
            "Effektivzins Skonto",
            "Lieferantenkredit Zinsen",
            "Vorsteuerkorrektur § 17 UStG",
            "Skontoabzug Formel",
        ],
        badge: "Cashflow-Tipp",
        icon: "PercentageOutlined",
        lastModified: "2026-12-10",
        guideSections: [
            {
                title: "Skonto berechnen: Formel und Rechenbeispiel",
                content: [
                    "Skonto ist ein Preisnachlass für schnelle Zahlung. Die Formel lautet: Skontobetrag = Rechnungsbetrag × Skontosatz ÷ 100. Der Zahlbetrag ist der Rechnungsbetrag minus Skontobetrag.",
                    "Beispiel: Rechnung über 1.190,00 € brutto (1.000,00 € netto plus 190,00 € Umsatzsteuer) mit 2 % Skonto. Der Skontobetrag beträgt 23,80 €, zu zahlen sind 1.166,20 €. Darin stecken 980,00 € netto und 186,20 € Umsatzsteuer; die Vorsteuer sinkt also um 3,80 €.",
                    "Den Effektivzins des Lieferantenkredits schätzen Sie so: Skontosatz ÷ (100 − Skontosatz) × 360 ÷ (Zahlungsziel − Skontofrist). Bei 2 % Skonto, 10 Tagen Skontofrist und 30 Tagen Zahlungsziel sind das 2 ÷ 98 × 360 ÷ 20 = rund 36,7 % pro Jahr.",
                ],
                bullets: [
                    "Formulierung für die eigene Rechnung: „Zahlbar innerhalb von 10 Tagen mit 2 % Skonto oder innerhalb von 30 Tagen ohne Abzug.“",
                ],
                links: [
                    { href: "/lexikon/zahlungsziel-und-verzug", label: "Lexikon: Zahlungsziel auf der Rechnung formulieren" },
                    { href: "/tools/mehrwertsteuer-rechner", label: "Brutto und Netto umrechnen" },
                ],
            },
            {
                title: "Die Macht des Skontos: Warum Lieferantenkredit so teuer ist",
                content: [
                    "Gewährt ein Lieferant z. B. 2 % Skonto bei Zahlung innerhalb von 10 Tagen statt 30 Tagen Zahlungsziel, beträgt die Fristverlängerung lediglich 20 Tage. Rechnet man diesen Satz auf ein ganzes Jahr hoch (360 / 20 = 18-fache Umschlagshäufigkeit), ergibt sich ein astronomischer Effektivzins von ca. 36,7 % p. a.!",
                    "Kaum ein Unternehmer kann am Kapitalmarkt eine garantierte risikolose Rendite von über 30 % erzielen. Selbst wenn das eigene Bankkonto vorübergehend überzogen werden muss (z. B. zu 9 % bis 12 % Kontokorrentzins), bleibt ein erheblicher Gewinnüberschuss.",
                ],
            },
        ],
        faqs: [
            {
                question: "Muss bei Skontoabzug die Umsatzsteuer korrigiert werden?",
                answer: "Ja. Nach § 17 Abs. 1 UStG mindert der Skontoabzug die Bemessungsgrundlage. Der Käufer muss seinen Vorsteuerabzug und der Verkäufer seine abzuführende Umsatzsteuer im entsprechenden Voranmeldungszeitraum korrigieren.",
            },
            {
                question: "Wird Skonto vom Brutto- oder vom Nettobetrag berechnet?",
                answer: "Üblich ist der Abzug vom Bruttorechnungsbetrag. Netto und Umsatzsteuer verringern sich dann im gleichen Verhältnis. Maßgeblich ist, was auf der Rechnung oder im Vertrag vereinbart wurde.",
            },
            {
                question: "Wie berechne ich 2 % Skonto?",
                answer: "Multiplizieren Sie den Rechnungsbetrag mit 0,02. Bei 1.190,00 € sind das 23,80 € Skonto, der Zahlbetrag liegt bei 1.166,20 €.",
            },
        ],
        relatedToolIds: ["verzugszinsen-rechner", "girocode-generator", "stundensatz-rechner"],
    },
    {
        id: "stundensatz-rechner",
        slug: "stundensatz-rechner",
        path: "/tools/stundensatz-rechner",
        title: "Stundensatz-Rechner für Freelancer, Selbstständige & Handwerker",
        shortTitle: "Stundensatz-Rechner",
        eyebrow: "KALKULATION & KAPAZITÄT",
        category: "Kalkulation & HR",
        description:
            "Ermittle deinen realistischen Mindest- und Markt-Stundensatz sowie Tagessatz. Berücksichtigt Wunsch-Nettoeinkommen, betriebliche Fixkosten, Vorsorge, Urlaub, Krankheit und die reale fakturierbare Auslastung.",
        metaTitle: "Stundensatz-Rechner für Freelancer & Handwerker",
        metaDescription:
            "Berechne deinen optimalen Stundensatz und Tagessatz als Freelancer oder Handwerker: Mit Fixkosten, Steuern, Vorsorge, Urlaub und realistischer Auslastung.",
        keywords: [
            "Stundensatz berechnen",
            "Stundensatzrechner",
            "Stundensatz Rechner Freelancer",
            "Handwerker Stundensatz kalkulieren",
            "Stundensatz kalkulieren",
            "Tagessatz Rechner",
            "Mindesthonorar Selbstständige",
            "Kalkulation Stundensatz",
        ],
        badge: "Sehr gefragt",
        icon: "CalculatorOutlined",
        lastModified: "2026-12-10",
        guideSections: [
            {
                title: "Stundensatz berechnen: Formel und Rechenbeispiel für Freelancer",
                content: [
                    "Die Grundformel lautet: Stundensatz = (gewünschter Jahresgewinn vor Steuern + jährliche Betriebskosten) ÷ fakturierbare Stunden pro Jahr.",
                    "Beispiel mit angenommenen Werten: Du möchtest 60.000 € Gewinn vor Steuern erzielen, davon zahlst du auch Krankenversicherung und Altersvorsorge. Deine Betriebskosten (Software, Versicherungen, Arbeitsplatz, Fortbildung) liegen bei 12.000 € im Jahr. Bei 1.000 fakturierbaren Stunden ergibt das (60.000 + 12.000) ÷ 1.000 = 72 € netto pro Stunde. Ein Tagessatz mit 8 Stunden läge bei 576 € netto.",
                    "Die Zahlen sind ein Rechenbeispiel und keine Empfehlung. Trage im Rechner deine eigenen Kosten und deine realistische Auslastung ein.",
                ],
                links: [
                    { href: "/tools/arbeitstage-rechner", label: "Arbeitstage pro Jahr im eigenen Bundesland berechnen" },
                    { href: "/tools/angebotsgenerator", label: "Mit dem Stundensatz ein Angebot erstellen" },
                    { href: "/rechnungssoftware-fuer-freelancer", label: "Rechnungssoftware für Freelancer" },
                ],
            },
            {
                title: "Der größte Denkfehler bei der Stundensatzkalkulation",
                content: [
                    "Viele Gründer und Selbstständige teilen ihr Wunsch-Jahreseinkommen fälschlicherweise durch 1.600 bis 1.800 Stunden (Vollzeitangestellte). Doch als Unternehmer ist man nicht zu 100 % fakturierbar.",
                    "Nach Abzug von Feiertagen, Urlaub, Krankheit sowie unbezahlten Stunden für Buchhaltung, Marketing, Akquise und Weiterbildung liegt die reale fakturierbare Quote typischerweise nur bei 60 % bis maximal 70 % der Gesamtarbeitszeit (ca. 900 bis 1.100 abrechenbare Stunden im Jahr).",
                ],
            },
        ],
        faqs: [
            {
                question: "Wie berechnet sich der Tagessatz aus dem Stundensatz?",
                answer: "Der Tagessatz entspricht im deutschen Beratungs- und Agenturmarkt typischerweise dem 8-fachen des Netto-Stundensatzes.",
            },
            {
                question: "Wie viele Stunden kann ich als Freelancer im Jahr abrechnen?",
                answer: "Das hängt von Urlaub, Feiertagen, Krankheit und der Zeit für Akquise und Verwaltung ab. Viele Selbstständige kalkulieren mit etwa 900 bis 1.100 fakturierbaren Stunden. Rechne mit deinen eigenen Werten.",
            },
        ],
        relatedToolIds: ["arbeitstage-rechner", "kleinunternehmer-rechner", "gewerbesteuer-rechner"],
    },
    {
        id: "kleinunternehmer-rechner",
        slug: "kleinunternehmer-rechner",
        path: "/tools/kleinunternehmer-rechner",
        title: "Kleinunternehmer-Rechner: § 19 UStG Grenzwerte (25.000 € / 100.000 €)",
        shortTitle: "Kleinunternehmer-Rechner",
        eyebrow: "§ 19 UStG REFORM",
        category: "Finanzen & Steuern",
        description:
            "Überprüfe deine Berechtigung für die Kleinunternehmerregelung nach den neuen gesetzlichen Grenzwerten (25.000 € Vorjahr / 100.000 € lfd. Jahr). Simuliere Preisvorteil bei Privatkunden vs. Vorsteuerabzug.",
        metaTitle: "Kleinunternehmer-Rechner: 25.000-€-Grenze § 19 UStG",
        metaDescription:
            "Kleinunternehmer-Rechner (§ 19 UStG) mit den Grenzen 25.000 € Vorjahr & 100.000 € laufendes Jahr: Berechtigung und Preisvorteil vs. Regelbesteuerung.",
        keywords: [
            "Kleinunternehmer Rechner",
            "Kleinunternehmer Grenze 2027",
            "25000 Euro Grenze § 19 UStG",
            "Kleinunternehmerregelung Vor- und Nachteile",
            "Kleinunternehmer Rechnung Pflichtangaben",
            "Wachstumschancengesetz Kleinunternehmer",
        ],
        badge: "Gesetzesreform",
        lastModified: "2026-11-28",
        icon: "ShopOutlined",
        guideSections: [
            {
                title: "Die reformierten Grenzwerte nach § 19 UStG",
                content: [
                    "Durch das Jahressteuergesetz 2024 wurden die Schwellenwerte für die Kleinunternehmerregelung zum 1. Januar 2025 deutlich angehoben. Der Vorjahresumsatz darf nun bis zu 25.000 € betragen (früher 22.000 €), der Umsatz im laufenden Kalenderjahr darf 100.000 € nicht überschreiten (früher Prognose 50.000 €). Im Gründungsjahr gilt eine Grenze von 25.000 €.",
                    "Zudem entfällt für viele Kleinunternehmer die Pflicht zur jährlichen Abgabe einer Umsatzsteuererklärung, sofern das Finanzamt nicht ausdrücklich dazu auffordert.",
                ],
            },
        ],
        faqs: [
            {
                question: "Muss ich als Kleinunternehmer dennoch E-Rechnungen empfangen können?",
                answer: "Ja! Die gesetzliche Pflicht zum Empfang von E-Rechnungen nach § 14 UStG gilt seit 01.01.2025 auch für Kleinunternehmer.",
            },
        ],
        relatedToolIds: ["e-rechnungspflicht-check", "stundensatz-rechner", "gewerbesteuer-rechner", "impressum-generator"],
    },
    {
        id: "impressum-generator",
        slug: "impressum-generator",
        path: "/tools/impressum-generator",
        title: "Impressum-Generator (§ 5 DDG): Impressum mit den Pflichtangaben erstellen",
        shortTitle: "Impressum Generator (§ 5 DDG)",
        eyebrow: "DIGITALE-DIENSTE-GESETZ",
        category: "Recht & Vorlagen",
        description:
            "Erstelle in 2 Minuten einen Impressum-Entwurf mit den Pflichtangaben nach dem Digitale-Dienste-Gesetz (§ 5 DDG, Nachfolger des TMG). Für Freelancer, Gewerbetreibende, GbR und GmbH. Sofort kopierbar als Text oder HTML.",
        metaTitle: "Impressum-Generator kostenlos – § 5 DDG Vorlage",
        metaDescription:
            "Kostenloser Impressum Generator nach aktuellem Recht (§ 5 DDG statt § 5 TMG). Erstelle einen Impressum-Entwurf für Website, Webshop und Social Media.",
        keywords: [
            "Impressum Generator",
            "Impressum erstellen kostenlos",
            "Digitale-Dienste-Gesetz § 5 DDG Impressum",
            "Impressum Muster Einzelunternehmen",
            "Impressum Vorlage Website",
            "Impressumspflicht Deutschland",
        ],
        badge: "Rechtsupdate 2025",
        icon: "FileProtectOutlined",
        guideSections: [
            {
                title: "Vom TMG zum DDG: Wichtige Änderungen für Webseiten-Betreiber",
                content: [
                    "Am 14. Mai 2024 ist in Deutschland das Digitale-Dienste-Gesetz (DDG) in Kraft getreten. Es hat das bisherige Telemediengesetz (TMG) abgelöst. Webseitenbetreiber, die in ihrem Impressum noch auf '§ 5 TMG' verweisen, sollten diesen Verweis zügig auf '§ 5 DDG' aktualisieren.",
                    "Ein fehlendes oder unvollständiges Impressum stellt einen abmahnfähigen Wettbewerbsverstoß dar.",
                ],
            },
        ],
        faqs: [
            {
                question: "Braucht jedes Unternehmen ein Impressum?",
                answer: "Ja, jede geschäftsmäßig betriebene Online-Präsenz (Webseite, Online-Shop, Social-Media-Profil wie LinkedIn, Instagram oder YouTube) benötigt ein leicht erreichbares Impressum.",
            },
        ],
        relatedToolIds: ["kleinunternehmer-rechner", "e-rechnung-viewer", "leitweg-id-pruefen"],
    },
    {
        id: "bewirtungsbeleg-rechner",
        slug: "bewirtungsbeleg-rechner",
        path: "/tools/bewirtungsbeleg-rechner",
        title: "Bewirtungsbeleg Rechner: 70/30 Steuer-Split, Trinkgeld & PDF-Vorlage",
        shortTitle: "Bewirtungsbeleg Rechner",
        eyebrow: "§ 4 ABS. 5 NR. 2 ESTG",
        category: "Finanzen & Steuern",
        description:
            "Teile Geschäftsessen vorschriftsmäßig in 70 % abzugsfähige und 30 % nicht abzugsfähige Betriebsausgaben nach § 4 Abs. 5 Nr. 2 EStG auf. Mit 100% Vorsteuerabzug, Trinkgeld-Erfassung und druckfertigem Bewirtungsbeleg mit allen Pflichtangaben.",
        metaTitle: "Bewirtungsbeleg-Rechner – 70/30-Split & Vorlage",
        metaDescription:
            "Bewirtungskosten nach § 4 Abs. 5 Nr. 2 EStG exakt aufteilen: 70% Betriebsausgabe, 30% Eigenanteil und voller Vorsteuerabzug.",
        keywords: [
            "Bewirtungsbeleg Rechner",
            "Bewirtungsbeleg 70 30 Split",
            "Bewirtungskosten Trinkgeld buchen",
            "Bewirtungsbeleg Vorlage PDF",
            "Bewirtung Betriebsausgabe Vorsteuer",
        ],
        badge: "70/30-Aufteilung",
        icon: "CoffeeOutlined",
        guideSections: [
            {
                title: "Die steuerlichen Spielregeln bei Bewirtungskosten",
                content: [
                    "Bewirtungen von Geschäftspartnern aus geschäftlichem Anlass können zu 70 % als Betriebsausgaben geltend gemacht werden (§ 4 Abs. 5 Nr. 2 EStG). Die restlichen 30 % sind nicht abzugsfähige Betriebsausgaben.",
                    "Entscheidender Vorteil: Ist der Unternehmer zum Vorsteuerabzug berechtigt, kann die gesamte auf der Gaststättenrechnung ausgewiesene Vorsteuer zu 100 % geltend gemacht werden!",
                ],
            },
        ],
        faqs: [
            {
                question: "Muss der Gaststättenbeleg maschinell erstellt sein?",
                answer: "Nutzt die Gaststätte ein elektronisches Kassensystem, muss der Bewirtungsbeleg seit 2023 maschinell erstellt und über die TSE registriert sein (BMF-Schreiben vom 30.06.2021, KassenSichV). Ohne elektronische Kasse genügt weiterhin eine handschriftliche Rechnung.",
            },
        ],
        relatedToolIds: ["verpflegungsmehraufwand-rechner", "kassenbuch-vorlage", "skontorechner"],
    },
    {
        id: "arbeitstage-rechner",
        slug: "arbeitstage-rechner",
        path: "/tools/arbeitstage-rechner",
        title: "Arbeitstage-Rechner 2027: Gesetzliche Feiertage & Werktage aller 16 Bundesländer",
        shortTitle: "Arbeitstage-Rechner 2027",
        eyebrow: "WERKTAGE & FEIERTAGSKALENDER",
        category: "Kalkulation & HR",
        description:
            "Ermittle tagesgenau die Arbeitstage und gesetzlichen Feiertage für 2025, 2026 und 2027 in allen 16 Bundesländern. Inklusive monatlicher Aufschlüsselung, CSV-Export und Umsatzpotenzial-Berechnung.",
        metaTitle: "Arbeitstage-Rechner 2026 & 2027 – Feiertage Bundesländer",
        metaDescription:
            "Kostenloser Arbeitstage-Rechner für 2025, 2026 & 2027: Arbeitstage, Werktage & gesetzliche Feiertage für alle 16 Bundesländer (5-Tage-Woche).",
        keywords: [
            "Arbeitstage Rechner 2027",
            "Arbeitstage Bayern 2027",
            "Arbeitstage NRW 2027",
            "Feiertage Deutschland 2027",
            "Arbeitstage Baden-Württemberg",
            "Werktage 2027 berechnen",
        ],
        badge: "Aktualisiert für 2027",
        lastModified: "2026-11-28",
        icon: "CalendarOutlined",
        guideSections: [
            {
                title: "Regionale Unterschiede bei Feiertagen in Deutschland",
                content: [
                    "In Deutschland gibt es 9 bundeseinheitliche gesetzliche Feiertage. Je nach Bundesland kommen jedoch bis zu 5 weitere landesspezifische Feiertage hinzu (z. B. Heilige Drei Könige, Fronleichnam, Reformationstag, Allerheiligen oder Buß- und Bettag).",
                    "Bayern (insb. Augsburg mit 14 Feiertagen) und Baden-Württemberg haben die meisten Feiertage, während Bundesländer wie Berlin, Hamburg oder Niedersachsen weniger freie Tage aufweisen.",
                ],
            },
        ],
        faqs: [
            {
                question: "Werden Feiertage abgezogen, die auf ein Wochenende fallen?",
                answer: "Nein, unser Rechner zieht nur Feiertage von den Arbeitstagen ab, die tatsächlich auf einen Wochentag von Montag bis Freitag fallen.",
            },
        ],
        relatedToolIds: ["stundensatz-rechner", "bautagebuch-vorlage", "verpflegungsmehraufwand-rechner"],
    },
    {
        id: "leitweg-id-pruefen",
        slug: "leitweg-id-pruefen",
        path: "/tools/leitweg-id-pruefen",
        title: "Leitweg-ID Prüfer & Generator: B2G XRechnung Mod-97 Checksumme validieren",
        shortTitle: "Leitweg-ID Prüfer",
        eyebrow: "B2G XRECHNUNG & KOSIT",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Validiere jede B2G Leitweg-ID für öffentliche Auftraggeber in Deutschland. Prüft die Struktur, ermittelt das Bundesland und berechnet die mathematische Prüfziffer nach ISO 7064 Mod 97-10.",
        metaTitle: "Leitweg-ID prüfen – XRechnung-Validator",
        metaDescription:
            "Kostenloser Leitweg-ID Prüfer: Validiere Leitweg-IDs für Behörden-Rechnungen (ZRE / OZG-RE). Prüft Format, Bundesland und ISO 7064 Mod 97-10 Prüfziffer.",
        keywords: [
            "Leitweg-ID prüfen",
            "Leitweg-ID XRechnung",
            "Leitweg-ID Prüfziffer berechnen",
            "KoSIT Leitweg-ID Format",
            "B2G Rechnung Bund Länder",
        ],
        badge: "KoSIT 3.0",
        lastModified: "2026-12-14",
        icon: "AuditOutlined",
        guideSections: [
            {
                title: "Was ist die Leitweg-ID bei elektronischen Behördenrechnungen?",
                content: [
                    "Die Leitweg-ID ist die eindeutige Adressierungsnummer einer öffentlichen Dienststelle in Deutschland. Sie ist in jeder XRechnung an Bundes-, Landes- oder Kommunalbehörden im Feld BuyerReference (BT-10) zwingend erforderlich.",
                    "Eine Leitweg-ID gliedert sich in: Grobadressierung (Bundesland + Kennziffer), Feinadressierung und eine 2-stellige Prüfziffer nach ISO 7064 Mod 97-10.",
                ],
            },
            {
                title: "Aufbau der Leitweg-ID: Grobadressierung, Feinadressierung, Prüfziffer",
                content: [
                    "Die drei Teile werden durch Bindestriche getrennt, zum Beispiel in der Form 04011000-12345-03 (frei gewähltes Beispiel mit rechnerisch stimmiger Prüfziffer). Geben Sie die Leitweg-ID genau so in das Prüffeld ein, wie Ihr Auftraggeber sie mitgeteilt hat.",
                ],
                table: {
                    caption: "Bestandteile einer Leitweg-ID",
                    headers: ["Teil", "Inhalt", "Länge"],
                    rows: [
                        ["Grobadressierung", "Ziffern; die ersten zwei stehen für das Bundesland (01 bis 16) oder 99 für den Bund", "2 bis 12 Stellen"],
                        ["Feinadressierung", "Buchstaben und Ziffern, vom Auftraggeber vergeben; kann entfallen", "bis zu 30 Stellen"],
                        ["Prüfziffer", "Zwei Ziffern, berechnet nach ISO 7064 Mod 97-10", "2 Stellen"],
                    ],
                    source: "Formatspezifikation Leitweg-ID der KoSIT",
                },
            },
            {
                title: "Was tun, wenn die Leitweg-ID als ungültig angezeigt wird?",
                content: [
                    "Meist liegt ein Tippfehler vor. Der Prüfer rechnet die Prüfziffer nach und zeigt an, welche Ziffern er erwartet hätte. Ob die Leitweg-ID tatsächlich an eine Behörde vergeben ist, kann er nicht feststellen; das weiß nur der Auftraggeber.",
                ],
                bullets: [
                    "Bindestriche und Reihenfolge der drei Teile prüfen",
                    "Die Ziffer 0 und den Buchstaben O sowie die Ziffer 1 und den Buchstaben I vergleichen",
                    "Leitweg-ID in der Bestellung oder im Auftragsschreiben nachlesen und bei der Behörde nachfragen",
                ],
                links: [
                    { href: "/tools/e-rechnung-viewer", label: "XRechnung öffnen und das Feld BT-10 ansehen" },
                    { href: "/lexikon/xrechnung-vs-zugferd", label: "XRechnung und ZUGFeRD im Vergleich" },
                ],
            },
        ],
        faqs: [
            {
                question: "Woher bekomme ich die Leitweg-ID meiner Kundenbehörde?",
                answer: "Die Leitweg-ID wird vom öffentlichen Auftraggeber bei der Auftragserteilung oder in der schriftlichen Bestellung mitgeteilt.",
            },
            {
                question: "Wie ist eine Leitweg-ID aufgebaut?",
                answer: "Sie besteht aus der Grobadressierung (2 bis 12 Ziffern, beginnend mit der Kennung des Bundeslandes oder 99 für den Bund), einer optionalen Feinadressierung (bis zu 30 Buchstaben und Ziffern) und einer zweistelligen Prüfziffer. Die Teile sind durch Bindestriche getrennt.",
            },
            {
                question: "Wo trage ich die Leitweg-ID in der XRechnung ein?",
                answer: "Im Feld BT-10 „Buyer reference“ (Käuferreferenz). Ohne dieses Feld ist eine XRechnung nicht gültig; bei Rechnungen an Behörden steht dort die Leitweg-ID.",
            },
            {
                question: "Ist die Leitweg-ID dasselbe wie die USt-IdNr. oder die Steuernummer?",
                answer: "Nein. Die Leitweg-ID adressiert die Rechnung an die richtige Stelle der Verwaltung. Steuernummer und USt-IdNr. bezeichnen dagegen Unternehmen gegenüber dem Finanzamt.",
            },
        ],
        relatedToolIds: ["e-rechnung-viewer", "ust-idnr-pruefen", "girocode-generator"],
    },
    {
        id: "gewerbesteuer-rechner",
        slug: "gewerbesteuer-rechner",
        path: "/tools/gewerbesteuer-rechner",
        title: "Gewerbesteuer-Rechner: Hebesätze, Freibetrag & § 35 EStG Anrechnung",
        shortTitle: "Gewerbesteuer-Rechner",
        eyebrow: "GEWERBESTEUER & HEBESATZ",
        category: "Finanzen & Steuern",
        description:
            "Berechne die Gewerbesteuer für Einzelunternehmen, Personengesellschaften und GmbHs. Mit automatischen Hebesätzen deutscher Großstädte, 24.500 € Freibetrag und § 35 EStG Einkommensteuer-Anrechnung.",
        metaTitle: "Gewerbesteuer-Rechner – Hebesätze berechnen",
        metaDescription:
            "Gewerbesteuer berechnen mit aktuellen Hebesätzen deutscher Städte. Inklusive Freibetrag von 24.500 €, Steuermessbetrag und Steuerermäßigung nach § 35 EStG.",
        keywords: [
            "Gewerbesteuer Rechner",
            "Gewerbesteuer Hebesatz aktuell",
            "Gewerbesteuer Freibetrag 24500",
            "Gewerbesteuer Anrechnung § 35 EStG",
            "Gewerbesteuer GmbH berechnen",
        ],
        badge: "Hebesatz-Finder",
        lastModified: "2026-11-28",
        icon: "BankOutlined",
        guideSections: [
            {
                title: "Wie die Gewerbesteuer in Deutschland berechnet wird",
                content: [
                    "Die Gewerbesteuer ist eine Realsteuer der Gemeinden. Einzelunternehmer und Personengesellschaften (GbR, OHG, KG) erhalten einen gesetzlichen Freibetrag von 24.500 € (§ 11 Abs. 1 GewStG). Kapitalgesellschaften wie die GmbH oder UG haben keinen Freibetrag.",
                    "Auf den übersteigenden Gewerbeertrag wird die bundeseinheitliche Steuermesszahl von 3,5 % angewendet. Dieser Steuermessbetrag wird anschließend mit dem individuellen Hebesatz der jeweiligen Gemeinde multipliziert.",
                ],
            },
        ],
        faqs: [
            {
                question: "Zahlen Freiberufler Gewerbesteuer?",
                answer: "Nein! Freiberufler nach § 18 EStG (z. B. IT-Berater, Journalisten, Designer, Ärzte, Anwälte) unterliegen kraft Gesetzes nicht der Gewerbesteuer.",
            },
        ],
        relatedToolIds: ["kleinunternehmer-rechner", "stundensatz-rechner", "verzugszinsen-rechner"],
    },
    {
        id: "verpflegungsmehraufwand-rechner",
        slug: "verpflegungsmehraufwand-rechner",
        path: "/tools/verpflegungsmehraufwand-rechner",
        title: "Verpflegungsmehraufwand 2027 Rechner: 28 € / 14 € Spesen & BMF-Pauschalen",
        shortTitle: "Spesenrechner 2027",
        eyebrow: "SPESEN 2027 · OFFIZIELLE BMF-PAUSCHALEN (§ 9 ABS. 4A ESTG)",
        category: "Kalkulation & HR",
        description:
            "Berechnen Sie Ihren Verpflegungsmehraufwand 2027 für In- und Auslandsdienstreisen kostenlos ohne Anmeldung: Inland 28 € (24 Std.) / 14 € (ab 8 Std. & An-/Abreisetag) sowie Auslandspauschalen und Mahlzeitenkürzung. Unabhängiger Rechner auf Basis der offiziellen BMF-Pauschalen.",
        metaTitle: "Verpflegungsmehraufwand 2027: Rechner (28 € / 14 € BMF)",
        metaDescription:
            "Kostenloser Spesenrechner 2027 & 2026 mit offiziellen BMF-Pauschalen (Inland 28 € / 14 € & Ausland) – Mahlzeitenkürzung sofort ohne Anmeldung berechnen.",
        keywords: [
            "Verpflegungsmehraufwand 2027",
            "Verpflegungsmehraufwand 2027 Bundesfinanzministerium",
            "Verpflegungsmehraufwand 2027 Ausland BMF",
            "Spesensätze 2027",
            "Spesen 2027",
            "Spesenrechner 2027",
            "Spesenrechner 2026",
            "Spesen Rechner 2027",
            "Verpflegungspauschale 2027 28 Euro 14 Euro",
            "Spesenrechner Inland Ausland",
            "Tagegeld BMF Pauschale",
            "Reisekostenabrechnung Vorlage",
        ],
        badge: "2027: 28 € / 14 €",
        lastModified: "2026-12-14",
        icon: "CompassOutlined",
        factTable: {
            title: "Verpflegungspauschalen 2027 auf einen Blick",
            caption: "Inland, je Kalendertag",
            headers: ["Fall", "Pauschale 2027"],
            rows: [
                ["Abwesenheit 24 Stunden", "28 €"],
                ["Eintägige Reise, mehr als 8 Stunden", "14 €"],
                ["An- und Abreisetag bei Übernachtung", "14 €"],
                ["Kürzung für gestelltes Frühstück", "− 5,60 €"],
                ["Kürzung für gestelltes Mittag- oder Abendessen", "je − 11,20 €"],
            ],
            source: "§ 9 Abs. 4a EStG. Die Auslandssätze stehen in der Tabelle weiter unten.",
        },
        guideSections: [
            {
                title: "Spesensätze 2027 im Inland: 28 € und 14 € (§ 9 Abs. 4a EStG)",
                content: [
                    "Unternehmer, Selbstständige und Arbeitnehmer können beruflich veranlasste Mehraufwendungen für Verpflegung steuerfrei erstatten bzw. als Betriebsausgabe oder Werbungskosten geltend machen (§ 9 Abs. 4a EStG). Die deutschen Inlandspauschalen betragen auch 2027 unverändert 28 € bei 24 Stunden Abwesenheit sowie 14 € für eintägige Reisen über 8 Stunden und für jeden An- und Abreisetag einer mehrtägigen Reise.",
                    "Hinweis zur Quelle: Dies ist ein kostenloser, unabhängiger Online-Rechner von Rechly (nicht die Website des Bundesministeriums der Finanzen). Die hinterlegten Inlandssätze beruhen auf § 9 Abs. 4a EStG, die Auslands-Verpflegungspauschalen auf den offiziellen BMF-Schreiben zu den steuerlichen Pauschbeträgen für Auslandsdienstreisen.",
                ],
                bullets: [
                    "Inland 2027 (24 Stunden Abwesenheit): 28 € pro vollem Kalendertag",
                    "Inland 2027 (über 8 Stunden sowie An- und Abreisetag): 14 € pauschal",
                    "Kürzung bei gestellten Mahlzeiten: 20 % Frühstück, 40 % Mittagessen, 40 % Abendessen",
                    "Auslandsdienstreisen: länderspezifische BMF-Pauschalen (BMF-Schreiben vom 05.12.2025, gültig ab 2026) direkt im Rechner auswählbar",
                ],
            },
            {
                title: "Auslandspauschalen: Verpflegungsmehraufwand im Ausland nach BMF",
                content: [
                    "Für Dienstreisen ins Ausland gelten keine einheitlichen Sätze. Das Bundesfinanzministerium legt die Pauschbeträge je Land und teilweise je Stadt in einem eigenen BMF-Schreiben fest. Die Tabelle zeigt häufig gesuchte Ziele; dieselben Werte sind im Rechner oben hinterlegt.",
                    "Am Anreisetag gilt der Satz des Ortes, den Sie vor 24 Uhr Ortszeit erreichen. Am Rückreisetag aus dem Ausland gilt der Satz des letzten Tätigkeitsortes im Ausland. Für Länder, die im BMF-Schreiben nicht genannt sind, ist der Satz für Luxemburg maßgebend.",
                    "Die Sätze für 2027 übernehmen wir, sobald das BMF sie veröffentlicht. Bis dahin zeigt die Tabelle die Werte aus dem zuletzt veröffentlichten Schreiben.",
                ],
                table: {
                    caption: "Verpflegungspauschalen für häufige Auslandsziele",
                    headers: ["Land / Ort", "24 Stunden", "An-/Abreisetag, über 8 Stunden"],
                    rows: POPULAR_PER_DIEMS.filter((p) => p.country !== "Deutschland").map((p) => [
                        p.country,
                        `${p.fullDay} €`,
                        `${p.partialDay} €`,
                    ]),
                    source: PER_DIEM_SOURCE,
                },
            },
            {
                title: "Kürzung bei gestellten Mahlzeiten: Frühstück, Mittag- und Abendessen",
                content: [
                    "Wurden Mahlzeiten vom Kunden, Arbeitgeber, Veranstalter oder Hotel gestellt, schreibt das Gesetz feste Kürzungen bezogen auf die volle 24-Stunden-Pauschale vor: 20 % für ein Frühstück (5,60 € im Inland) sowie jeweils 40 % für ein Mittag- oder Abendessen (je 11,20 € im Inland). Im Ausland wird mit denselben Prozentsätzen vom 24-Stunden-Satz des jeweiligen Landes gekürzt.",
                    "Beispiel: Zweitägige Reise im Inland mit einer Übernachtung, das Hotelfrühstück am zweiten Tag ist im Preis enthalten. Anreisetag 14 €, Abreisetag 14 € abzüglich 5,60 € = 8,40 €. Zusammen 22,40 €. Die Kürzung kann die Tagespauschale höchstens auf 0 € senken.",
                ],
            },
            {
                title: "An- und Abreisetag, 8-Stunden-Regel und Dreimonatsfrist",
                content: [
                    "Bei einer eintägigen Reise ohne Übernachtung gibt es die 14 € erst bei mehr als 8 Stunden Abwesenheit von der Wohnung und der ersten Tätigkeitsstätte. Bei mehrtägigen Reisen mit Übernachtung gelten die 14 € für den An- und den Abreisetag unabhängig von der Uhrzeit.",
                    "Bei einer längeren Tätigkeit an derselben auswärtigen Tätigkeitsstätte sind die Pauschalen auf die ersten drei Monate begrenzt. Eine Unterbrechung von mindestens vier Wochen lässt die Frist neu beginnen (§ 9 Abs. 4a Satz 6 und 7 EStG).",
                ],
                links: [
                    { href: "/tools/bewirtungsbeleg-rechner", label: "Bewirtungsbeleg-Rechner für Geschäftsessen" },
                    { href: "/tools/steuerkalender-2027", label: "Steuerkalender 2027 mit allen Fristen" },
                    { href: "/desktop", label: "Reisekosten & Ausgaben lokal verwalten mit Rechly Desktop" },
                ],
            },
        ],
        faqs: [
            {
                question: "Wie hoch ist der Verpflegungsmehraufwand 2027 in Deutschland?",
                answer: "Im Inland gelten 2027 die gesetzlichen Pauschalen nach § 9 Abs. 4a EStG: 28 € für jeden vollen Kalendertag mit 24 Stunden Abwesenheit sowie 14 € für eintägige Dienstreisen mit mehr als 8 Stunden Abwesenheit und für den An- und Abreisetag mehrtägiger Reisen.",
            },
            {
                question: "Ab wie vielen Stunden Abwesenheit gibt es Tagegeld?",
                answer: "Eine Pauschale von 14 € steht Steuerpflichtigen bei eintägigen Dienstreisen ab einer Abwesenheitsdauer von mehr als 8 Stunden von der Wohnung und ersten Tätigkeitsstätte zu. Bei mehrtägigen Reisen mit Übernachtung gelten für An- und Abreisetag unabhängig von der Uhrzeit pauschal 14 €.",
            },
            {
                question: "Wie werden gestellte Mahlzeiten bei den Spesen 2027 gekürzt?",
                answer: "Wird eine Mahlzeit vom Arbeitgeber, Kunden oder im Hotelpreis gestellt, wird die jeweilige Tagespauschale gekürzt: um 20 % der 24-Stunden-Pauschale für Frühstück (5,60 € im Inland) und um jeweils 40 % für Mittag- oder Abendessen (je 11,20 € im Inland).",
            },
            {
                question: "Stammen die Sätze im Rechner vom Bundesfinanzministerium (BMF)?",
                answer: "Ja, der Rechner nutzt die gesetzlichen Inlandspauschalen nach § 9 Abs. 4a EStG sowie die amtlichen BMF-Auslandspauschalen aus dem BMF-Schreiben vom 05.12.2025 (gültig ab 1. Januar 2026; die Sätze für 2027 übernehmen wir, sobald das BMF sie veröffentlicht). Rechly ist ein kostenloser, unabhängiger Online-Rechner und kein Portal des Bundesministeriums der Finanzen.",
            },
        ],
        relatedToolIds: ["bewirtungsbeleg-rechner", "steuerkalender-2027", "arbeitstage-rechner"],
    },
    {
        id: "kassenbuch-vorlage",
        slug: "kassenbuch-vorlage",
        path: "/tools/kassenbuch-vorlage",
        title: "Kassenbuch & Eigenbeleg Generator: Vorlage ausfüllen und drucken",
        shortTitle: "Kassenbuch & Eigenbeleg",
        eyebrow: "GOBD & EIGENBELEG",
        category: "Recht & Vorlagen",
        description:
            "Erstelle einen Eigenbeleg (Ersatzbeleg) für verlorene Kassenbons, Parkgebühren oder Trinkgelder. Drucken oder als PDF speichern. Ob das Finanzamt einen Eigenbeleg anerkennt, hängt vom Einzelfall ab.",
        metaTitle: "Eigenbeleg-Vorlage kostenlos – Ersatzbeleg nach GoBD",
        metaDescription:
            "Kostenloser Eigenbeleg-Generator nach den GoBD: Erstelle gültige Ersatzbelege bei verlorenen Kassenbons oder Automaten ohne Quittung.",
        keywords: [
            "Eigenbeleg Vorlage PDF",
            "Ersatzbeleg erstellen GoBD",
            "Kassenbon verloren Eigenbeleg",
            "Kassenbuch Vorlage kostenlos",
            "GoBD Kassenbuch Excel PDF",
        ],
        badge: "Steuer-Notfallhilfe",
        icon: "SolutionOutlined",
        guideSections: [
            {
                title: "Wann das Finanzamt einen Eigenbeleg akzeptiert",
                content: [
                    "Geht ein Originalbeleg verloren oder stellt ein Münzautomat keine Quittung aus, greift der Grundsatz 'Keine Buchung ohne Beleg'. In diesem Fall können Sie nach den Grundsätzen ordnungsmäßiger Buchführung (GoBD) einen Eigenbeleg (Ersatzbeleg) ausstellen.",
                    "Der Eigenbeleg muss Datum, Zahlungsempfänger, Verwendungszweck, gezahlten Betrag, den Grund für das Fehlen des Originalbelegs und die eigenhändige Unterschrift des Steuerpflichtigen enthalten.",
                ],
            },
        ],
        faqs: [
            {
                question: "Darf ich auf einem Eigenbeleg Vorsteuer abziehen?",
                answer: "Nein, ein Vorsteuerabzug nach § 15 UStG erfordert zwingend eine ordnungsgemäße Rechnung mit ausgewiesener Steuer. Ob der Betrag als Betriebsausgabe anerkannt wird, entscheidet das Finanzamt im Einzelfall.",
            },
        ],
        relatedToolIds: ["bewirtungsbeleg-rechner", "bautagebuch-vorlage", "verzugszinsen-rechner"],
    },
    {
        id: "bautagebuch-vorlage",
        slug: "bautagebuch-vorlage",
        path: "/tools/bautagebuch-vorlage",
        title: "Digitales Bautagebuch & Regiebericht (§ 2 / § 6 VOB/B): Handwerker Vorlage",
        shortTitle: "Bautagebuch & Regiebericht",
        eyebrow: "VOB/B & HANDWERK",
        category: "Recht & Vorlagen",
        description:
            "Erstelle lückenlose Bautagesberichte und Regieberichte nach VOB/B. Dokumentiere Witterung, Personal, Baufortschritt, Behinderungsanzeigen nach § 6 VOB/B und Materiallieferungen druckfertig.",
        metaTitle: "Bautagebuch-Vorlage PDF – Bericht nach VOB/B",
        metaDescription:
            "Kostenlose Bautagebuch & Regiebericht Vorlage nach § 2 & § 6 VOB/B: Witterung, Personal, Bauleistung & Behinderungen lückenlos dokumentieren.",
        keywords: [
            "Bautagebuch Vorlage PDF",
            "Bautagesbericht VOB Vorlage",
            "Regiebericht Vorlage kostenlos",
            "Behinderungsanzeige § 6 VOB/B",
            "Bautagebuch Handwerker",
        ],
        badge: "Für Handwerker",
        icon: "ToolOutlined",
        guideSections: [
            {
                title: "Die rechtliche Bedeutung des Bautagebuchs nach VOB/B",
                content: [
                    "Auf Baustellen entscheiden eine lückenlose Dokumentation und tägliche Bautagesberichte über die Durchsetzbarkeit von Nachträgen, Mehrkosten und Bauzeitverlängerungen.",
                    "Besonders Behinderungen nach § 6 VOB/B (z. B. fehlende Vorarbeiten, extreme Witterung oder bauseitige Planungsverzögerungen) müssen taggenau festgehalten werden, um Vertragsstrafen abzuwenden.",
                ],
            },
        ],
        faqs: [
            {
                question: "Wer muss das Bautagebuch unterschreiben?",
                answer: "Im Idealfall wird der Bautagesbericht täglich vom Bauleiter des Auftragnehmers unterzeichnet und der Bauleitung des Auftraggebers zur Kenntnisnahme vorgelegt.",
            },
        ],
        relatedToolIds: ["arbeitstage-rechner", "stundensatz-rechner", "kassenbuch-vorlage"],
    },
    {
        id: "steuerkalender-2026",
        slug: "steuerkalender-2026",
        path: "/tools/steuerkalender-2026",
        title: "Steuerkalender 2026: Alle Steuertermine & Fristen für Selbstständige mit .ics Export",
        shortTitle: "Steuerkalender 2026",
        eyebrow: "STEUERFRISTEN & TERMINPLANUNG",
        category: "Finanzen & Steuern",
        description:
            "Alle gesetzlichen Fristen 2026 für USt-VA, ESt, GewSt, KSt und Lohnsteuer. Inklusive 3-Tage-Schonfrist nach § 240 AO, Feiertagsverschiebung nach § 108 AO und 1-Klick Kalender-Download (.ics).",
        metaTitle: "Steuerkalender 2026 Selbstständige: Alle Termine & .ics",
        metaDescription:
            "Steuerkalender 2026 für Selbstständige: Alle Abgabefristen für USt-VA, ESt & Gewerbesteuer inkl. Schonfrist (§ 240 AO), PDF-Druck und .ics-Download.",
        keywords: [
            "Steuerkalender 2026",
            "Steuerfristen Selbstständige 2026",
            "USt-VA Termine 2026",
            "Einkommensteuer Vorauszahlung Termine",
            "Schonfrist Finanzamt § 240 AO",
            "Dauerfristverlängerung UStDV",
        ],
        badge: "Neu 2026",
        icon: "CalendarOutlined",
        guideSections: [
            {
                title: "Die wichtigsten Steuertermine für Selbstständige in 2026",
                content: [
                    "Als Selbstständiger oder Unternehmer in Deutschland unterliegen Sie strengen Fälligkeitsterminen für Steuervorauszahlungen und Anmeldungssteuern.",
                    "Zahlen Sie zu spät, fallen automatisch Säumniszuschläge (§ 240 AO) von 1 % pro angefangenem Monat auf den rückständigen Betrag an. Bei verspäteter Abgabe kann das Finanzamt Verspätungszuschläge festsetzen (§ 152 AO); bei Jahressteuererklärungen, die mehr als 14 Monate zu spät kommen, geschieht das automatisch.",
                ],
                bullets: [
                    "Einkommensteuer & Körperschaftsteuer Vorauszahlung: 10. März, 10. Juni, 10. September, 10. Dezember (§ 37 Abs. 1 EStG).",
                    "Gewerbesteuer Vorauszahlung: 15. Februar, 15. Mai, 15. August, 15. November (§ 19 GewStG).",
                    "Umsatzsteuer-Voranmeldung (USt-VA): Zum 10. des Folgemonats (monatlich) bzw. 10. April, Juli, Oktober, Januar (vierteljährlich).",
                    "Dauerfristverlängerung (§ 46 UStDV): Verschiebt jede USt-Voranmeldung um genau einen Monat.",
                ],
            },
            {
                title: "Fristverschiebung und 3-tägige Schonfrist",
                content: [
                    "Gemäß § 108 Abs. 3 Abgabenordnung (AO) verschiebt sich eine Frist automatisch auf den nächsten Werktag, falls der Fälligkeitstag auf einen Samstag, Sonntag oder gesetzlichen Feiertag fällt.",
                    "Bei Zahlung per Banküberweisung gewährt das Finanzamt eine gesetzliche Schonfrist von drei Tagen (§ 240 Abs. 3 AO). Geht der Betrag innerhalb von 3 Tagen nach Fälligkeit ein, entfällt der Säumniszuschlag.",
                ],
            },
        ],
        faqs: [
            {
                question: "Gilt die 3-tägige Schonfrist auch für Barzahlung oder Scheck?",
                answer: "Nein, die 3-Tage-Schonfrist nach § 240 Abs. 3 AO gilt ausschließlich bei unbarer Zahlung (Banküberweisung). Bei Lastschrifteinzug durch das Finanzamt bucht die Behörde ohnehin fristgerecht ab.",
            },
            {
                question: "Wie importiere ich die Termine in Google Kalender oder Outlook?",
                answer: "Klicken Sie einfach auf 'Kalenderdatei herunterladen (.ics)'. Öffnen Sie die heruntergeladene Datei oder importieren Sie sie direkt in Ihren Apple-, Google- oder Outlook-Kalender mit integrierten 3-Tage-Voralarmen.",
            },
        ],
        relatedToolIds: ["euer-rechner", "gewerbesteuer-rechner", "kleinunternehmer-rechner"],
    },
    {
        id: "steuerkalender-2027",
        slug: "steuerkalender-2027",
        path: "/tools/steuerkalender-2027",
        title: "Steuerkalender 2027: Alle Steuertermine & Fristen für Selbstständige mit .ics Export",
        shortTitle: "Steuerkalender 2027",
        eyebrow: "STEUERFRISTEN & TERMINPLANUNG",
        category: "Finanzen & Steuern",
        description:
            "Alle gesetzlichen Fristen 2027 für USt-VA, ESt, GewSt, KSt und Lohnsteuer. Inklusive 3-Tage-Schonfrist nach § 240 AO, Feiertagsverschiebung nach § 108 AO und 1-Klick Kalender-Download (.ics).",
        metaTitle: "Steuerkalender 2027: Alle Steuertermine als PDF & .ics",
        metaDescription:
            "Steuerkalender 2027 als PDF & .ics: Alle Steuertermine für USt-Voranmeldung, Einkommensteuer & Gewerbesteuer inkl. 3-Tage-Schonfrist nach § 240 AO.",
        keywords: [
            "Steuerkalender 2027",
            "Steuerfristen Selbstständige 2027",
            "USt-VA Termine 2027",
            "Einkommensteuer Vorauszahlung Termine",
            "Schonfrist Finanzamt § 240 AO",
            "Dauerfristverlängerung UStDV",
        ],
        badge: "Neu 2027",
        lastModified: "2026-11-28",
        icon: "CalendarOutlined",
        guideSections: [
            {
                title: "Die wichtigsten Steuertermine für Selbstständige in 2027",
                content: [
                    "Als Selbstständiger oder Unternehmer in Deutschland unterliegen Sie strengen Fälligkeitsterminen für Steuervorauszahlungen und Anmeldungssteuern.",
                    "Zahlen Sie zu spät, fallen automatisch Säumniszuschläge (§ 240 AO) von 1 % pro angefangenem Monat auf den rückständigen Betrag an. Bei verspäteter Abgabe kann das Finanzamt Verspätungszuschläge festsetzen (§ 152 AO); bei Jahressteuererklärungen, die mehr als 14 Monate zu spät kommen, geschieht das automatisch.",
                ],
                bullets: [
                    "Einkommensteuer & Körperschaftsteuer Vorauszahlung: 10. März, 10. Juni, 10. September, 10. Dezember (§ 37 Abs. 1 EStG).",
                    "Gewerbesteuer Vorauszahlung: 15. Februar, 15. Mai, 15. August, 15. November (§ 19 GewStG).",
                    "Umsatzsteuer-Voranmeldung (USt-VA): Zum 10. des Folgemonats (monatlich) bzw. 10. April, Juli, Oktober, Januar (vierteljährlich).",
                    "Dauerfristverlängerung (§ 46 UStDV): Verschiebt jede USt-Voranmeldung um genau einen Monat.",
                ],
            },
            {
                title: "Fristverschiebung und 3-tägige Schonfrist",
                content: [
                    "Gemäß § 108 Abs. 3 Abgabenordnung (AO) verschiebt sich eine Frist automatisch auf den nächsten Werktag, falls der Fälligkeitstag auf einen Samstag, Sonntag oder gesetzlichen Feiertag fällt.",
                    "Bei Zahlung per Banküberweisung gewährt das Finanzamt eine gesetzliche Schonfrist von drei Tagen (§ 240 Abs. 3 AO). Geht der Betrag innerhalb von 3 Tagen nach Fälligkeit ein, entfällt der Säumniszuschlag.",
                ],
            },
        ],
        faqs: [
            {
                question: "Gilt die 3-tägige Schonfrist auch für Barzahlung oder Scheck?",
                answer: "Nein, die 3-Tage-Schonfrist nach § 240 Abs. 3 AO gilt ausschließlich bei unbarer Zahlung (Banküberweisung). Bei Lastschrifteinzug durch das Finanzamt bucht die Behörde ohnehin fristgerecht ab.",
            },
            {
                question: "Wie importiere ich die Termine in Google Kalender oder Outlook?",
                answer: "Klicken Sie einfach auf 'Kalenderdatei herunterladen (.ics)'. Öffnen Sie die heruntergeladene Datei oder importieren Sie sie direkt in Ihren Apple-, Google- oder Outlook-Kalender mit integrierten 3-Tage-Voralarmen.",
            },
        ],
        relatedToolIds: ["euer-rechner", "gewerbesteuer-rechner", "kleinunternehmer-rechner"],
    },
    {
        id: "mahnung-generator",
        slug: "mahnung-generator",
        path: "/tools/mahnung-generator",
        title: "Mahnung schreiben: Zahlungserinnerung, 1., 2. und letzte Mahnung als Vorlage (§ 286 BGB)",
        lastModified: "2026-12-10",
        shortTitle: "Mahnung Generator",
        eyebrow: "FORDERUNGSMANAGEMENT & VERZUG",
        category: "Recht & Vorlagen",
        description:
            "Erstellen Sie Zahlungserinnerungen, 1. Mahnungen und letzte Mahnungen vor Inkasso nach DIN 5008. Mit automatischer Verzugszins- und 40 € Pauschalen-Berechnung (§ 288 BGB).",
        metaTitle: "Mahnung schreiben: 1., 2. & 3. Mahnung Vorlage",
        metaDescription:
            "Mahnung schreiben mit Vorlage: Zahlungserinnerung sowie 1., 2. und 3. Mahnung mit Mustertexten, Verzugszinsen und 40-€-Pauschale als PDF.",
        keywords: [
            "Mahnung Vorlage kostenlos",
            "Mahnung schreiben Vorlage kostenlos",
            "1. 2. 3. letzte Mahnung Muster",
            "Letzte Mahnung Vorlage",
            "Zahlungserinnerung Vorlage kostenlos",
            "Mahnschreiben Vorlage kostenlos",
            "Mahnungs Generator",
            "1. Mahnung Muster",
        ],
        badge: "§ 286 BGB",
        icon: "ExclamationCircleOutlined",
        guideSections: [
            {
                title: "Das dreistufige deutsche Mahnwesen nach BGB",
                content: [
                    "Zahlt ein Kunde nicht fristgerecht, regelt § 286 Bürgerliches Gesetzbuch (BGB) den Eintritt des Verzugs.",
                    "In der Geschäftspraxis hat sich ein dreistufiger Mahnprozess etabliert, der die Kundenbeziehung schont, aber rechtlich alle Weichen für Inkasso und gerichtliche Schritte stellt.",
                ],
                bullets: [
                    "Stufe 1 (Zahlungserinnerung): Freundlicher Hinweis ohne Verzugskosten. Typische Zahlungsfrist: 7 bis 10 Tage.",
                    "Stufe 2 (1. Mahnung): Bestimmte Aufforderung mit Geltendmachung von Verzugszinsen und Mahnspesen. Frist: 7 Tage.",
                    "Stufe 3 (2. / 3. Letzte Mahnung): Letzte Fristsetzung (3 bis 5 Tage) mit unmissverständlicher Androhung des gerichtlichen Mahnbescheids oder Inkassoübergabe.",
                ],
            },
            {
                title: "Kopiervorlagen: Mustertexte für Zahlungserinnerung sowie 1., 2. & 3. (Letzte) Mahnung",
                content: [
                    "Unser Generator fügt den passenden Rechtstext je nach gewählter Mahnstufe automatisch in Ihr DIN-5008-PDF ein. Wenn Sie den Text direkt für eine E-Mail oder einen Brief kopieren möchten, nutzen Sie diese bewährten Vorlagen:",
                ],
                bullets: [
                    "Freundliche Zahlungserinnerung: „Sicherlich ist es im Rahmen Ihres Tagesgeschäfts untergegangen, dass unsere Rechnung Nr. [RE-Nr.] vom [Datum] über [Betrag €] seit dem [Fälligkeitsdatum] zur Zahlung fällig ist. Bitte überweisen Sie den Betrag bis zum [Datum, +7 Tage].“",
                    "1. Mahnung (Bestimmt): „Leider konnten wir bis heute keinen Zahlungseingang zu unserer Rechnung Nr. [RE-Nr.] vom [Datum] feststellen. Wir bitten Sie, den offenen Betrag von [Betrag €] bis spätestens zum [Datum, +7 Tage] auszugleichen.“",
                    "2. Mahnung (Mit Verzugszinsen): „Da unsere Rechnung Nr. [RE-Nr.] trotz Erinnerung weiterhin offen ist, befinden Sie sich gemäß § 286 BGB in Zahlungsverzug. Bitte begleichen Sie die Gesamtforderung inkl. gesetzlicher Verzugszinsen nach § 288 BGB bis zum [Datum, +5 Tage].“",
                    "3. / Letzte Mahnung (Vor Inkasso / Mahnbescheid): „Unsere bisherigen Zahlungsaufforderungen zur Rechnung Nr. [RE-Nr.] blieben unbeantwortet. Wir setzen Ihnen hiermit eine letzte Zahlungsfrist bis zum [Datum, +5 Tage]. Nach fruchtlosem Fristablauf übergeben wir den Vorgang ohne weitere Ankündigung an unseren Rechtsanwalt zur Einleitung des gerichtlichen Mahnverfahrens.“",
                ],
            },
            {
                title: "Die 40 € Verzugspauschale im B2B-Geschäft (§ 288 Abs. 5 BGB)",
                content: [
                    "Gegenüber anderen Unternehmern (B2B) haben Gläubiger bei Zahlungsverzug einen gesetzlichen Anspruch auf eine Pauschale von mindestens 40 Euro. Dies gilt ohne Nachweis eines konkreten Schadens.",
                    "Gegenüber Verbrauchern (B2C) dürfen dagegen nur tatsächliche, angemessene Mahnkosten (in der Praxis 2,50 € bis 5,00 € für Porto und Papier) geltend gemacht werden.",
                ],
            },
            {
                title: "Wann gerät ein Kunde in Verzug? (§ 286 BGB)",
                content: [
                    "Verzug setzt eine fällige Forderung voraus. In der Regel tritt er ein, wenn Sie nach Fälligkeit mahnen und der Kunde trotzdem nicht zahlt (§ 286 Abs. 1 BGB). Eine bestimmte Form schreibt das Gesetz für die Mahnung nicht vor; schriftlich lässt sie sich aber am besten nachweisen.",
                    "Ohne Mahnung kommt der Kunde in Verzug, wenn für die Zahlung ein Termin nach dem Kalender bestimmt ist (§ 286 Abs. 2 Nr. 1 BGB), zum Beispiel „zahlbar bis zum 15.03.2027“. Außerdem tritt Verzug spätestens 30 Tage nach Fälligkeit und Zugang der Rechnung ein (§ 286 Abs. 3 BGB). Gegenüber Verbrauchern gilt diese 30-Tage-Regel nur, wenn in der Rechnung besonders darauf hingewiesen wurde.",
                    "Stand: 10.12.2026. Diese Übersicht ersetzt keine Rechtsberatung. Maßgeblich ist der Gesetzestext.",
                ],
                links: [
                    { href: "https://www.gesetze-im-internet.de/bgb/__286.html", label: "§ 286 BGB im Wortlaut (gesetze-im-internet.de)" },
                    { href: "https://www.gesetze-im-internet.de/bgb/__288.html", label: "§ 288 BGB: Verzugszinsen und Pauschale im Wortlaut" },
                    { href: "/lexikon/zahlungsziel-und-verzug", label: "Lexikon: Zahlungsziel und Verzug" },
                    { href: "/tools/verzugszinsen-rechner", label: "Verzugszinsen berechnen" },
                ],
            },
            {
                title: "Checkliste: Was gehört in eine Mahnung?",
                content: [
                    "Eine Mahnung muss dem Kunden eindeutig sagen, welche Forderung gemeint ist und dass Sie die Zahlung jetzt verlangen. Diese Angaben haben sich bewährt:",
                ],
                bullets: [
                    "Ihre Kontaktdaten und die Anschrift des Kunden",
                    "Datum der Mahnung und eine klare Betreffzeile (z. B. „Zahlungserinnerung zur Rechnung RE-2027-014“)",
                    "Rechnungsnummer, Rechnungsdatum und ursprüngliches Fälligkeitsdatum",
                    "Offener Betrag, bei späteren Stufen zusätzlich Verzugszinsen und Mahnkosten getrennt ausgewiesen",
                    "Neue Zahlungsfrist mit konkretem Datum statt „umgehend“",
                    "Bankverbindung oder GiroCode, damit die Überweisung ohne Tippfehler klappt",
                    "Hinweis, dass die Mahnung gegenstandslos ist, falls die Zahlung bereits unterwegs ist",
                ],
                links: [
                    { href: "/tools/girocode-generator", label: "GiroCode für die Überweisung erstellen" },
                ],
            },
            {
                title: "Wenn auch die letzte Mahnung erfolglos bleibt",
                content: [
                    "Zahlt der Kunde nach der letzten Mahnung nicht, können Sie ein gerichtliches Mahnverfahren einleiten (§§ 688 ff. ZPO). Der Antrag auf Erlass eines Mahnbescheids wird bei den zentralen Mahngerichten gestellt, auch online. Alternativ können Sie die Forderung einem Inkassounternehmen oder einer Anwaltskanzlei übergeben.",
                    "Achten Sie auf die Verjährung: Die regelmäßige Verjährungsfrist beträgt drei Jahre (§ 195 BGB) und beginnt in der Regel mit dem Schluss des Jahres, in dem die Forderung entstanden ist (§ 199 Abs. 1 BGB). Eine einfache Mahnung hemmt die Verjährung nicht.",
                ],
                links: [
                    { href: "https://www.gesetze-im-internet.de/zpo/__688.html", label: "§ 688 ZPO: Zulässigkeit des Mahnverfahrens" },
                    { href: "https://www.gesetze-im-internet.de/bgb/__195.html", label: "§ 195 BGB: Regelmäßige Verjährungsfrist" },
                ],
            },
        ],
        faqs: [
            {
                question: "Ist eine Mahnung vor einem gerichtlichen Mahnbescheid zwingend erforderlich?",
                answer: "Ist auf der Originalrechnung ein kalendermäßig bestimmtes Zahlungsziel vereinbart (z. B. 'Zahlbar bis zum 15.03.2026') oder greift die 30-Tage-Klausel nach § 286 Abs. 3 BGB, tritt Verzug auch ohne Mahnung ein. Eine schriftliche Mahnung ist jedoch aus Beweisgründen und zur Vermeidung von Prozesskosten zwingend ratsam.",
            },
            {
                question: "Wie hoch sind die gesetzlichen Verzugszinsen?",
                answer: "Im B2B-Bereich betragen die Verzugszinsen 9 Prozentpunkte über dem Bundesbank-Basiszinssatz. Gegenüber Privatkunden (B2C) sind es 5 Prozentpunkte über Basiszinssatz.",
            },
            {
                question: "Was ist der Unterschied zwischen Zahlungserinnerung und Mahnung?",
                answer: "Die Zahlungserinnerung ist ein freundlicher Hinweis ohne Verzugskosten. Bleibt die Zahlung aus, folgen die 1., 2. und 3. (letzte) Mahnung mit steigender Dringlichkeit, Verzugszinsen nach § 288 BGB und – im B2B – der 40-€-Pauschale nach § 288 Abs. 5 BGB.",
            },
            {
                question: "Wie viele Mahnungen muss ich schreiben?",
                answer: "Das Gesetz schreibt keine Anzahl vor. Für den Verzug genügt eine Mahnung nach Fälligkeit, und bei einem kalendermäßig bestimmten Zahlungstermin ist nicht einmal diese nötig (§ 286 BGB). Die drei Stufen aus Zahlungserinnerung, Mahnung und letzter Mahnung sind kaufmännische Praxis.",
            },
            {
                question: "Soll eine Zahlungserinnerung schon wie eine Mahnung klingen?",
                answer: "Nein. Beginnen Sie freundlich und sachlich, benennen Sie Rechnung, Betrag und Fälligkeit klar und setzen Sie eine neue Frist. Den Ton steigern Sie erst in der 1. bis 3. Mahnung.",
            },
        ],
        relatedToolIds: ["verzugszinsen-rechner", "girocode-generator", "e-rechnung-viewer"],
    },
    {
        id: "euer-rechner",
        slug: "euer-rechner",
        path: "/tools/euer-rechner",
        title: "EÜR & USt-VA Rechner: Einnahmen-Überschuss-Rechnung nach § 4 Abs. 3 EStG",
        shortTitle: "EÜR & USt-VA Rechner",
        eyebrow: "GEWINNERMITTLUNG & ELSTER",
        category: "Finanzen & Steuern",
        description:
            "Ermitteln Sie Ihren steuerlichen Gewinn nach § 4 Abs. 3 EStG und berechnen Sie sofort alle offiziellen ELSTER USt-VA Kennziffern (Kz 81, Kz 86, Kz 66 und Kz 83 Zahllast). Kostenlos & ohne Login.",
        metaTitle: "EÜR-Rechner: Gewinn & USt-VA berechnen",
        metaDescription:
            "Kostenloser EÜR-Rechner für Freiberufler, Gewerbe & Kleinunternehmer: Gewinn nach § 4 Abs. 3 EStG und ELSTER USt-VA Kennziffern sofort online berechnen.",
        keywords: [
            "EÜR Rechner kostenlos",
            "Einnahmen Überschuss Rechnung Vorlage",
            "ELSTER Kennziffern USt-VA",
            "Gewinnermittlung Freiberufler",
            "USt Zahllast berechnen Kz 83",
            "Betriebsausgaben EÜR",
        ],
        badge: "ELSTER-kompatibel",
        icon: "AccountBookOutlined",
        guideSections: [
            {
                title: "Funktionsweise der Einnahmen-Überschuss-Rechnung (EÜR)",
                content: [
                    "Die Einnahmen-Überschuss-Rechnung nach § 4 Abs. 3 Einkommensteuergesetz (EStG) ist die vereinfachte Methode der Gewinnermittlung für Freiberufler, Kleingewerbetreibende und nicht im Handelsregister eingetragene Unternehmer.",
                    "Sie basiert auf dem Zufluss- und Abflussprinzip (§ 11 EStG): Betriebseinnahmen werden in dem Zeitpunkt erfasst, in dem sie auf Ihrem Konto eingehen; Ausgaben in dem Moment, in dem sie bezahlt werden.",
                ],
            },
            {
                title: "Die ELSTER-Kennziffern für die Umsatzsteuer-Voranmeldung",
                content: [
                    "In der USt-VA tragen Sie nicht nur den Gesamtbetrag ein, sondern getrennt nach amtlichen Kennziffern (Kz):",
                ],
                bullets: [
                    "Kz 81: Umsätze zu 19 % (Bemessungsgrundlage netto)",
                    "Kz 86: Umsätze zu 7 % (Bemessungsgrundlage netto)",
                    "Kz 66: Abziehbare Vorsteuerbeträge aus Rechnungen anderer Unternehmen",
                    "Kz 83: Verbleibende Zahllast (bzw. Erstattungsanspruch bei negativem Saldo)",
                ],
            },
        ],
        faqs: [
            {
                question: "Wer darf seinen Gewinn mit einer EÜR ermitteln?",
                answer: "Alle Freiberufler (unabhängig vom Umsatz) sowie Gewerbetreibende, die nicht kaufmännisch buchführungspflichtig sind (Schwellenwerte nach § 141 AO: max. 800.000 € Umsatz und 80.000 € Gewinn pro Jahr).",
            },
        ],
        relatedToolIds: ["kleinunternehmer-rechner", "gewerbesteuer-rechner", "afa-rechner"],
    },
    {
        id: "reverse-charge-rechner",
        slug: "reverse-charge-rechner",
        path: "/tools/reverse-charge-rechner",
        title: "Reverse-Charge & Drittland Rechner: B2B Umsatzsteuer im Ausland (§ 13b & § 3a UStG)",
        shortTitle: "Reverse-Charge Rechner",
        eyebrow: "INTERNATIONALES STEUERRECHT",
        category: "Finanzen & Steuern",
        description:
            "Ermitteln Sie mit wenigen Klicks die korrekte steuerliche Behandlung für grenzüberschreitende Rechnungen in die EU (Reverse Charge) und Drittländer (USA, UK, Schweiz) inklusive amtlicher Pflichttexte.",
        metaTitle: "Reverse-Charge-Rechner – EU & Drittland (B2B)",
        metaDescription:
            "Reverse-Charge-Rechner für B2B-Leistungen ins EU-Ausland & Drittland: Steuerbarkeit (§ 3a & § 13b UStG), Pflichthinweise und ZM-Pflicht sofort prüfen.",
        keywords: [
            "Reverse Charge Rechner",
            "§ 13b UStG Steuerschuldnerschaft",
            "Rechnung EU B2B Pflichtangaben",
            "Rechnung USA Schweiz Umsatzsteuer",
            "Zusammenfassende Meldung ZM Pflicht",
            "Reverse Charge Rechnung Vorlage",
        ],
        badge: "EU & Drittland",
        icon: "GlobalOutlined",
        guideSections: [
            {
                title: "Das Reverse-Charge-Verfahren im europäischen B2B-Verkehr",
                content: [
                    "Erbringen Sie als deutsches Unternehmen Dienstleistungen (z. B. IT-Beratung, Design, Software) an ein anderes Unternehmen in einem EU-Mitgliedstaat, greift das sogenannte Reverse-Charge-Verfahren (Umkehr der Steuerschuldnerschaft).",
                    "Gemäß § 3a Abs. 2 UStG i.V.m. Art. 196 der EU-Mehrwertsteuersystemrichtlinie 2006/112/EG schuldet der ausländische Leistungsempfänger die Umsatzsteuer in seinem Heimatland. Sie stellen eine Netto-Rechnung ohne deutsche Mehrwertsteuer aus.",
                ],
                bullets: [
                    "Pflicht: Sie müssen die gültige USt-IdNr. des Kunden vor Rechnungsstellung qualifiziert prüfen.",
                    "Pflicht: Auf der Rechnung muss der gesetzliche Hinweis 'Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge)' stehen.",
                    "Pflicht: Der Nettoumsatz muss in Zeile 41 (Kz 21) der USt-VA und in der monatlichen/quartalsweisen Zusammenfassenden Meldung (ZM) beim BZSt gemeldet werden.",
                ],
            },
            {
                title: "Rechnungen an Kunden im Drittland (USA, UK, Schweiz)",
                content: [
                    "Bei B2B-Kunden außerhalb der EU (Drittland) liegt der Leistungsort für sonstige Leistungen am Sitz des Leistungsempfängers (§ 3a Abs. 2 UStG). Die Leistung ist in Deutschland nicht steuerbar.",
                    "Sie weisen keine deutsche Umsatzsteuer aus. Empfehlenswert ist der Hinweis, dass es sich um eine im Inland nicht steuerbare Leistung handelt. Eine Meldung in der ZM entfällt.",
                ],
            },
        ],
        faqs: [
            {
                question: "Was passiert, wenn der EU-Kunde keine gültige USt-IdNr. hat?",
                answer: "Ohne Nachweis einer gültigen ausländischen USt-IdNr. gilt der Kunde umsatzsteuerlich als Privatperson (B2C). In diesem Fall müssen Sie deutsche Umsatzsteuer (19 %) ausweisen und abführen bzw. die OSS-Regelung beachten.",
            },
        ],
        relatedToolIds: ["ust-idnr-pruefen", "e-rechnung-viewer", "kleinunternehmer-rechner"],
    },
    {
        id: "afa-rechner",
        slug: "afa-rechner",
        path: "/tools/afa-rechner",
        title: "AfA- & GWG-Rechner: Lineare Abschreibung & BMF Nutzungsdauer berechnen",
        shortTitle: "AfA- & GWG-Rechner",
        eyebrow: "ABSCHREIBUNG & ANLAGEVERMÖGEN",
        category: "Finanzen & Steuern",
        description:
            "Berechnen Sie die lineare Abschreibung nach amtlicher BMF AfA-Tabelle, prüfen Sie GWG-Sofortabschreibung (bis 800 € netto nach § 6 Abs. 2 EStG) und erstellen Sie den vollständigen Abschreibungsplan.",
        metaTitle: "AfA-Rechner: Lineare Abschreibung & 800 € GWG",
        metaDescription:
            "AfA Rechner für Selbstständige: Lineare Abschreibung nach amtlicher BMF-Tabelle, GWG-Sofortabschreibung bis 800 € und Sammelposten berechnen.",
        keywords: [
            "AfA Rechner aktuell",
            "GWG Grenze 800 Euro",
            "Lineare Abschreibung berechnen",
            "Laptop AfA 1 Jahr BMF",
            "Abschreibungsplan Excel",
            "Sammelposten § 6 Abs. 2a EStG",
        ],
        badge: "BMF AfA-Tabelle",
        lastModified: "2026-11-28",
        icon: "CalculatorOutlined",
        guideSections: [
            {
                title: "Abschreibung von Wirtschaftsgütern nach deutschem Steuerrecht",
                content: [
                    "Kaufen Sie betriebliche Arbeitsmittel (z. B. Computer, Büromöbel, Fahrzeug), dürfen die Kosten ab einer gewissen Höhe nicht sofort im Kaufmonat voll als Betriebsausgabe abgezogen werden, sondern müssen über die Nutzungsdauer verteilt abgeschrieben werden (AfA = Absetzung für Abnutzung, § 7 EStG).",
                ],
                bullets: [
                    "Bis 800 € netto (GWG nach § 6 Abs. 2 EStG): 100 % Sofortabschreibung im Anschaffungsjahr möglich.",
                    "250,01 € bis 1.000 € netto (Sammelposten nach § 6 Abs. 2a EStG): Wahlrecht für 5-jährige Poolabschreibung mit pauschal 20 % pro Jahr.",
                    "Über 800 € / 1.000 € netto: Reguläre lineare Abschreibung nach amtlicher BMF-Tabelle.",
                    "Sonderregelung Computer/Software: Durch BMF-Schreiben vom 22.02.2022 gilt für Computerhardware und Software eine fiktive Nutzungsdauer von 1 Jahr (faktische Sofortabschreibung).",
                ],
            },
            {
                title: "Monatsgenaue Abschreibung im ersten Jahr (Pro-rata temporis)",
                content: [
                    "Erfolgt die Anschaffung unterjährig, wird die AfA im Anschaffungsjahr monatsgenau ab dem Kaufmonat berechnet (§ 7 Abs. 1 Satz 4 EStG). Ein im Juli gekauftes Wirtschaftsgut wird im ersten Jahr mit 6/12 der Jahres-AfA abgeschrieben.",
                ],
            },
        ],
        faqs: [
            {
                question: "Gilt für die 800 € GWG-Grenze der Netto- oder Bruttobetrag?",
                answer: "Maßgeblich ist immer der Nettobetrag (800,00 €), auch für Kleinunternehmer (§ 6 Abs. 2 EStG, R 9b Abs. 2 EStR). Wer keinen Vorsteuerabzug hat, schreibt dann den Bruttobetrag ab.",
            },
        ],
        relatedToolIds: ["euer-rechner", "gewerbesteuer-rechner", "stundensatz-rechner"],
    },
    {
        id: "sepa-xml-generator",
        slug: "sepa-xml-generator",
        path: "/tools/sepa-xml-generator",
        title: "SEPA XML Generator: pain.001 Überweisung & pain.008 Lastschrift erstellen",
        shortTitle: "SEPA XML Generator",
        eyebrow: "OPEN BANKING & SEPA ISO 20022",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Erstellen Sie standardkonforme ISO 20022 XML-Dateien für Sammelüberweisungen (pain.001.001.09) und SEPA-Lastschriften (pain.008.001.08) in den aktuellen Formaten der Deutschen Kreditwirtschaft.",
        metaTitle: "SEPA XML Generator kostenlos: pain.001 & pain.008 online",
        metaDescription:
            "Kostenloser SEPA-XML-Generator: pain.001 Sammelüberweisungen und pain.008 Lastschriften (ISO 20022) lokal im Browser erstellen und herunterladen.",
        keywords: [
            "SEPA XML Generator kostenlos",
            "pain.001 erstellen online",
            "pain.008 Lastschrift XML",
            "Sammelüberweisung XML Datei erstellen",
            "ISO 20022 SEPA Generator",
            "DTAUS Nachfolger XML",
        ],
        badge: "ISO 20022",
        icon: "BankOutlined",
        guideSections: [
            {
                title: "SEPA-Sammelaufträge nach dem Standard ISO 20022",
                content: [
                    "Das SEPA-XML-Format (pain = Payment Initiation) ist der verbindliche europäische Bankenstandard für Sammelüberweisungen und Lastschriften.",
                    "Anstatt Rechnungen oder Honorare einzeln per Hand im Online-Banking einzutippen, bündeln Sie beliebig viele Zahlungsempfänger in einer einzigen XML-Datei und führen alle Transaktionen mit einer einzigen Freigabe (z. B. pushTAN) aus.",
                ],
                bullets: [
                    "pain.001.001.09: SEPA-Sammelüberweisung (Credit Transfer) – Zur Bezahlung von Lieferanten, Freelancern oder Gehältern.",
                    "pain.008.001.08: SEPA-Basislastschrift CORE (Direct Debit) – Zum Einzug wiederkehrender Mitgliedsbeiträge, Retainer oder Rechnungen mit Lastschriftmandat.",
                ],
            },
            {
                title: "Vorteile der browser-seitigen XML-Generierung",
                content: [
                    "Die Generierung erfolgt zu 100 % lokal in Ihrem Webbrowser. Es werden keinerlei vertrauliche Bankdaten (IBAN, Namen oder Beträge) auf externe Server übertragen. Die Datei ist sofort bereit für das Firmenkundenportal Ihrer Sparkasse, Deutschen Bank, Commerzbank oder Volksbank.",
                ],
            },
        ],
        faqs: [
            {
                question: "Was brauche ich für eine SEPA-Lastschriftdatei (pain.008)?",
                answer: "Sie benötigen eine Gläubiger-Identifikationsnummer (Gläubiger-ID) der Deutschen Bundesbank, eine eindeutige Mandatsreferenz sowie das Datum der Mandatsunterschrift des Kunden.",
            },
            {
                question: "Unterstützen alle deutschen Banken diesen XML-Standard?",
                answer: "Ja. Der Generator erzeugt die aktuellen Formate pain.001.001.09 (Überweisung) und pain.008.001.08 (Lastschrift), auf die die Deutsche Kreditwirtschaft (DK) umgestellt hat; die Dateien sind gegen die offiziellen ISO-20022-Schemas geprüft. Ältere Banksoftware, die nur pain.001.001.03 / pain.008.001.02 kennt, nimmt sie eventuell nicht an.",
            },
        ],
        relatedToolIds: ["girocode-generator", "e-rechnung-viewer", "mahnung-generator"],
    },
    // =========================================================================
    // 22. RECHNUNGSGENERATOR KOSTENLOS (DIN 5008 + XRECHNUNG + GIROCODE)
    // =========================================================================
    {
        id: "rechnungsgenerator",
        slug: "rechnungsgenerator",
        path: "/tools/rechnungsgenerator",
        title: "Kostenloser Rechnungsgenerator (PDF & XRechnung 3.0)",
        shortTitle: "Rechnung schreiben",
        eyebrow: "DIN 5008 & § 14 USTG RECHNUNGSGENERATOR",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Schreiben Sie Rechnungen mit den Pflichtangaben nach § 14 UStG direkt im Browser – komplett kostenlos und ohne Anmeldung. Mit Live-Vorschau nach DIN 5008, integriertem SEPA-GiroCode QR-Code, 18 Vorlagen (§ 19 UStG, § 13b Bau, § 35a Handwerk) und 1-Klick XRechnung 3.0 XML-Export.",
        metaTitle: "Rechnungsgenerator kostenlos: Online Rechnung (PDF/XML)",
        metaDescription:
            "Kostenloser Online-Rechnungsgenerator ohne Anmeldung: Rechnung nach § 14 UStG & DIN 5008 ausfüllen und sofort als PDF (mit GiroCode) oder XRechnung laden.",
        keywords: [
            "Rechnung schreiben kostenlos",
            "Rechnungsgenerator online ohne Anmeldung",
            "Rechnung erstellen PDF kostenlos",
            "Kleinunternehmer Rechnung Generator",
            "Handwerkerrechnung online erstellen",
            "XRechnung kostenlos erstellen",
            "Rechnungsvorlage online ausfüllen",
        ],
        badge: "Nr. 1 Generator",
        icon: "FileTextOutlined",
        guideSections: [
            {
                title: "Rechnung schreiben mit Pflichtangaben nach § 14 UStG und DIN 5008",
                content: [
                    "Mit dem kostenlosen Rechly Rechnungsgenerator erstellen Sie in wenigen Minuten eine Rechnung mit den Pflichtangaben nach § 14 UStG – direkt im Browser, ohne Registrierung und ohne Wasserzeichen.",
                    "Der Generator prüft Ihre Eingaben in Echtzeit auf zentrale Pflichtangaben nach § 14 Abs. 4 UStG und formatiert das Dokument automatisch im professionellen DIN-5008-Brieflayout inklusive klickbarem SEPA-GiroCode QR-Code für schnelles Bezahlen per Banking-App.",
                ],
                bullets: [
                    "4 Steuer-Modi auf Knopfdruck: Regelbesteuerung (19 % / 7 %), Kleinunternehmer (§ 19 UStG), Reverse Charge (§ 13b UStG Bauleistungen & EU) sowie steuerfreie Leistungen (§ 4 UStG).",
                    "Handwerker-Bonus (§ 35a EStG): Markieren Sie Arbeits- und Fahrtkosten per Checkbox – der Generator weist den begünstigten Lohnanteil automatisch separat in der Fußzeile aus.",
                    "E-Rechnung inklusive: Laden Sie Ihre Rechnung wahlweise als klassisches PDF oder als strukturiertes XRechnung 3.0 XML (EN 16931) für Behörden und B2B-Kunden herunter.",
                ],
            },
        ],
        faqs: [
            {
                question: "Ist der Rechnungsgenerator wirklich zu 100 % kostenlos und ohne Anmeldung?",
                answer: "Ja. Sie können unbegrenzt viele Rechnungen direkt im Browser erstellen, als PDF speichern oder als XRechnung-XML exportieren – ohne Registrierung, ohne Wasserzeichen und ohne versteckte Kosten.",
            },
            {
                question: "Werden meine eingegebenen Kundendaten auf einem Server gespeichert?",
                answer: "Nein. Alle Berechnungen, die QR-Code-Erzeugung und der XML-/PDF-Export laufen lokal in Ihrem Browser ab (Zero-Data-Retention). Ihre Geschäftsdaten verlassen Ihr Gerät nicht.",
            },
            {
                question: "Kann ich auch als Kleinunternehmer nach § 19 UStG eine Rechnung erstellen?",
                answer: "Ja. Wählen Sie oben im Steuer-Modus einfach 'Kleinunternehmer (§ 19 UStG)' aus. Die Mehrwertsteuerspalte wird automatisch ausgeblendet und der gesetzlich vorgeschriebene Hinweis auf § 19 UStG eingefügt.",
            },
        ],
        relatedToolIds: ["angebotsgenerator", "e-rechnung-viewer", "girocode-generator", "mahnung-generator"],
    },
    // =========================================================================
    // 23. ANGEBOTSGENERATOR & KOSTENVORANSCHLAG
    // =========================================================================
    {
        id: "angebotsgenerator",
        slug: "angebotsgenerator",
        path: "/tools/angebotsgenerator",
        title: "Angebot erstellen: Angebotsgenerator & Kostenvoranschlag (PDF)",
        shortTitle: "Angebot erstellen",
        eyebrow: "ANGEBOT & KOSTENVORANSCHLAG NACH § 145 BGB",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Erstellen Sie überzeugende Angebote, freibleibende Angebote und Kostenvoranschläge mit Bindefrist, Eventualpositionen und Unterschriftsfeld zur Auftragsbestätigung – inklusive 1-Klick-Umwandlung in eine Rechnung.",
        metaTitle: "Angebot erstellen kostenlos – Vorlage & Generator",
        metaDescription:
            "Angebot erstellen kostenlos: Angebotsvorlage online ausfüllen, als PDF herunterladen und später in eine Rechnung umwandeln. Ohne Anmeldung.",
        keywords: [
            "Angebotsgenerator",
            "Angebotsgenerator kostenlos",
            "Angebot schreiben kostenlos",
            "Angebot erstellen",
            "Angebotsgenerator online",
            "Kostenvoranschlag erstellen PDF",
            "Angebot Vorlage Handwerk",
            "Angebot schreiben Freiberufler",
            "Angebotsvorlage kostenlos",
        ],
        badge: "PDF + 1-Klick Rechnung",
        icon: "FileProtectOutlined",
        lastModified: "2026-12-10",
        guideSections: [
            {
                title: "Verbindliches Angebot, freibleibendes Angebot oder Kostenvoranschlag?",
                links: [
                    { href: "/angebot-schreiben", label: "Angebot schreiben Muster" },
                ],
                content: [
                    "Nach § 145 BGB ist ein kaufmännisches Angebot grundsätzlich rechtlich bindend, sobald es dem Kunden zugeht. Um sich gegen Preisschwankungen bei Material oder Auslastungsänderungen abzusichern, sollten Sie entweder eine klare Bindefrist ('Gültig bis...') definieren oder das Angebot als 'freibleibend' kennzeichnen.",
                    "Ein Kostenvoranschlag (§ 649 BGB, häufig im Handwerk und bei Werkverträgen) ist dagegen eine fachmännische Kostenprognose, bei der eine Überschreitung von mehr als 15–20 % dem Auftraggeber unverzüglich angezeigt werden muss.",
                ],
                bullets: [
                    "Eventual- & Alternativpositionen: Bieten Sie Zusatzleistungen (z. B. Wartungsvertrag) direkt im Angebot an, ohne die Hauptsumme optisch aufzublähen.",
                    "Unterschriftsfeld zur Auftragserteilung: Ihr Kunde kann das PDF direkt gegenzeichnen und als Auftragsbestätigung zurücksenden.",
                    "1-Klick Rechnungs-Konverter: Wurde das Angebot angenommen, wandeln Sie alle Positionen mit einem Klick direkt in den Rechly Rechnungsgenerator um.",
                ],
            },
            {
                title: "Angebot online erstellen in 5 Schritten",
                content: [
                    "Der Generator läuft im Browser. Sie brauchen kein Konto, und das PDF trägt kein Wasserzeichen.",
                ],
                bullets: [
                    "1. Absender und Kunde eintragen: Name, Anschrift und Kontaktdaten beider Seiten.",
                    "2. Angebotsnummer und Datum vergeben, damit sich das Angebot später eindeutig zuordnen lässt.",
                    "3. Positionen erfassen: Leistung, Menge, Einheit und Einzelpreis. Die Summen rechnet der Generator selbst.",
                    "4. Steuer und Gültigkeit wählen: 19 %, 7 % oder Kleinunternehmerregelung sowie ein konkretes „Gültig bis“-Datum.",
                    "5. Als PDF herunterladen und versenden. Nimmt der Kunde an, übernehmen Sie die Positionen in die Rechnung.",
                ],
                links: [
                    { href: "/angebot-schreiben", label: "Ratgeber: Angebot schreiben mit Aufbau und Formulierungen" },
                    { href: "/tools/stundensatz-rechner", label: "Stundensatz kalkulieren, bevor Sie Preise nennen" },
                ],
            },
            {
                title: "Checkliste: Was gehört in ein Angebot?",
                content: [
                    "Für Angebote gibt es keine gesetzlichen Pflichtangaben wie bei Rechnungen nach § 14 UStG. Damit später kein Streit über Umfang und Preis entsteht, sollten diese Punkte enthalten sein:",
                ],
                bullets: [
                    "Anbieter und Kunde mit vollständiger Anschrift",
                    "Angebotsnummer, Angebotsdatum und Betreff",
                    "Leistungsbeschreibung je Position mit Menge, Einheit und Preis",
                    "Nettosumme, Umsatzsteuer und Bruttosumme oder der Hinweis auf § 19 UStG",
                    "Ausführungs- oder Lieferzeitraum",
                    "Gültigkeit des Angebots (Bindefrist) und Zahlungsbedingungen",
                ],
            },
            {
                title: "Angebot als Kleinunternehmer erstellen",
                content: [
                    "Wer die Kleinunternehmerregelung nach § 19 UStG nutzt, weist auch im Angebot keine Umsatzsteuer aus. Nennen Sie Endpreise und ergänzen Sie einen Hinweis wie „Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.“ Im Generator wählen Sie dafür den Kleinunternehmer-Modus.",
                ],
                links: [
                    { href: "/kleinunternehmer-rechnung", label: "Kleinunternehmer-Rechnung: Pflichtangaben und Hinweis" },
                    { href: "/lexikon/kleinunternehmerregelung", label: "Lexikon: Kleinunternehmerregelung" },
                ],
            },
        ],
        faqs: [
            {
                question: "Wie lange ist ein Angebot ohne Fristangabe gültig?",
                answer: "Nach § 147 BGB muss ein unter Anwesenden (z. B. am Telefon) gemachtes Angebot sofort angenommen werden. Bei schriftlichen Angeboten per E-Mail oder Brief gilt ohne explizite Bindefrist üblicherweise eine Frist von 1 bis 2 Wochen als angemessen.",
            },
            {
                question: "Kann ich ein Angebot kostenlos und ohne Anmeldung erstellen?",
                answer: "Ja. Der Angebotsgenerator läuft im Browser, verlangt kein Konto und gibt das Angebot als PDF ohne Wasserzeichen aus.",
            },
            {
                question: "Was ist der Unterschied zwischen Angebot und Kostenvoranschlag?",
                answer: "Ein Angebot nach § 145 BGB bindet den Anbieter an Preis und Leistung, solange es nicht als freibleibend gekennzeichnet ist. Ein Kostenvoranschlag (§ 649 BGB) ist eine Schätzung der voraussichtlichen Kosten bei einem Werkvertrag; eine wesentliche Überschreitung muss der Unternehmer unverzüglich anzeigen.",
            },
            {
                question: "Darf ein Kostenvoranschlag in Rechnung gestellt werden?",
                answer: "Nach § 632 Abs. 3 BGB ist ein Kostenvoranschlag im Zweifel kostenlos – er darf nur dann berechnet werden, wenn dies vorab ausdrücklich mit dem Kunden vereinbart wurde.",
            },
        ],
        relatedToolIds: ["rechnungsgenerator", "stundensatz-rechner", "marge-rechner"],
    },
    // =========================================================================
    // 24. MEHRWERTSTEUER-RECHNER (BRUTTO-NETTO 19% / 7%)
    // =========================================================================
    {
        id: "mehrwertsteuer-rechner",
        slug: "mehrwertsteuer-rechner",
        path: "/tools/mehrwertsteuer-rechner",
        title: "Mehrwertsteuer-Rechner (Brutto ↔ Netto · 19 % & 7 %)",
        shortTitle: "Mehrwertsteuer-Rechner",
        eyebrow: "UMSATZSTEUER & VORSTEUER EXAKT BERECHNEN",
        category: "Finanzen & Steuern",
        description:
            "Berechnen Sie blitzschnell Netto aus Brutto, Brutto aus Netto oder den Gesamtwert aus dem reinen Mehrwertsteuerbetrag – mit 19 %, 7 %, 0 % oder individuellem Steuersatz sowie praktischer Umrechnungstabelle.",
        metaTitle: "Mehrwertsteuer-Rechner (19 % & 7 %): Brutto-Netto online",
        metaDescription:
            "Kostenloser Mehrwertsteuer-Rechner (19 % & 7 %): Blitzschnell Netto in Brutto umrechnen oder MwSt. / Vorsteuer aus Brutto herausrechnen – ohne Anmeldung.",
        lastModified: "2026-12-04",
        keywords: [
            "Mehrwertsteuer Rechner",
            "Umsatzsteuer Rechner 19 Prozent",
            "Brutto Netto Rechner MwSt",
            "MwSt aus Brutto herausrechnen",
            "7 Prozent Mehrwertsteuer berechnen",
        ],
        badge: "19% & 7% Live",
        icon: "PercentageOutlined",
        guideSections: [
            {
                title: "Brutto und Netto: Formeln und Rechenbeispiele",
                content: [
                    "Netto zu Brutto: Brutto = Netto × (1 + Steuersatz / 100). Aus 100,00 € netto werden bei 19 % Umsatzsteuer 119,00 € brutto; der Steuerbetrag beträgt 19,00 €. Bei 7 % sind es 107,00 € brutto und 7,00 € Umsatzsteuer.",
                    "Brutto zu Netto: Netto = Brutto ÷ (1 + Steuersatz / 100). Aus 119,00 € brutto werden bei 19 % genau 100,00 € netto. Ziehe nicht einfach 19 % vom Bruttobetrag ab: Die Steuer bezieht sich auf den Nettobetrag.",
                    "„Zzgl. MwSt.“ bedeutet, dass die Steuer noch zum Nettopreis hinzukommt. Bei „inkl. MwSt.“ ist sie bereits im angegebenen Bruttopreis enthalten. Geldbeträge werden auf Cent gerundet; beim Runden einzelner Positionen können Differenzen zur Berechnung aus einer Gesamtsumme entstehen.",
                ],
                links: [
                    { href: "/tools/rechnungsgenerator", label: "Berechnete Beträge in einer Rechnung verwenden" },
                    { href: "https://www.gesetze-im-internet.de/ustg_1980/__12.html", label: "§ 12 UStG: Steuersätze und Voraussetzungen" },
                ],
            },
            {
                title: "So berechnen Sie die Mehrwertsteuer (19 % und 7 %) fehlerfrei",
                content: [
                    "Der häufigste Rechenfehler im Büroalltag passiert beim Herausrechnen der Mehrwertsteuer aus einem Bruttobetrag: Wer von 100,00 € Brutto einfach 19 % abzieht (81,00 €), rechnet falsch! Denn der Bruttobetrag entspricht 119 % des Nettowerts.",
                    "Korrekt teilen Sie den Bruttobetrag durch 1,19 (bei 19 % Regelsteuersatz) bzw. durch 1,07 (bei 7 % ermäßigtem Steuersatz nach § 12 Abs. 2 UStG). Aus 100,00 € Brutto ergeben sich somit exakt 84,03 € Netto und 15,97 € Umsatzsteuer.",
                ],
                bullets: [
                    "19 % Regelsteuersatz (§ 12 Abs. 1 UStG): Gilt für fast alle gewerblichen Dienstleistungen, Handwerksarbeiten, Software, Beratung und Warenverkäufe.",
                    "7 % Ermäßigter Steuersatz (§ 12 Abs. 2 UStG): Gilt u. a. für Grundnahrungsmittel, Bücher, Zeitungen, Kunstgegenstände, Urheberrechte sowie den öffentlichen Nahverkehr.",
                    "0 % Nullsteuersatz (§ 12 Abs. 3 UStG): Kann für bestimmte Photovoltaikanlagen gelten, wenn die gesetzlichen Voraussetzungen erfüllt sind. Eine Steuerbefreiung, etwa als Kleinunternehmer, ist davon zu unterscheiden.",
                ],
            },
        ],
        faqs: [
            {
                question: "Wie rechne ich 19 % MwSt. aus einem Bruttobetrag heraus?",
                answer: "Teilen Sie den Bruttobetrag durch 1,19. Die Differenz zwischen Brutto und dem errechneten Netto ist der exakte Mehrwertsteuerbetrag (Formel: MwSt = Brutto - (Brutto / 1,19)).",
            },
            {
                question: "Was ist der Unterschied zwischen Mehrwertsteuer, Umsatzsteuer und Vorsteuer?",
                answer: "Alle drei Begriffe bezeichnen dieselbe Steuer: 'Mehrwertsteuer' ist der umgangssprachliche Begriff. 'Umsatzsteuer' ist der steuerrechtliche Fachbegriff für die Steuer auf Ihre Verkäufe, während 'Vorsteuer' die Umsatzsteuer bezeichnet, die Sie selbst beim Einkauf an andere Unternehmen gezahlt haben.",
            },
        ],
        relatedToolIds: ["rechnungsgenerator", "skontorechner", "kleinunternehmer-rechner"],
    },
    // =========================================================================
    // 25. QUITTUNG ERSTELLEN (MIT ZAHLWORT-KONVERTER)
    // =========================================================================
    {
        id: "quittung-erstellen",
        slug: "quittung-erstellen",
        path: "/tools/quittung-erstellen",
        title: "Quittung online erstellen & als PDF herunterladen (kostenlos)",
        shortTitle: "Quittung online erstellen",
        eyebrow: "EMPFANGSBESTÄTIGUNG NACH § 368 BGB & § 33 USTDV",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Erstellen Sie Ihre Quittung direkt online und laden Sie sie sofort als druckfertiges PDF herunter – 100 % kostenlos und ohne Anmeldung. Mit automatischer Umwandlung des Euro-Betrags in deutsche Zahlwörter, MwSt.-Aufschlüsselung sowie Original und Durchschlag auf einer A4-Seite.",
        metaTitle: "Quittung online erstellen & ausdrucken – PDF ohne Konto",
        metaDescription:
            "Quittung online ausfüllen, sofort ausdrucken oder als PDF herunterladen – 100 % kostenlos, ohne Anmeldung, mit MwSt. und Betrag automatisch in Worten.",
        keywords: [
            "Quittung online",
            "Quittung online erstellen",
            "Quittung online ausdrucken",
            "Quittung erstellen kostenlos",
            "Quittung Vorlage PDF ausfüllen",
            "Quittungsgenerator online",
            "Barquittung mit MwSt Muster",
            "Betrag in Worten Quittung",
        ],
        badge: "PDF ohne Anmeldung",
        lastModified: "2026-12-14",
        icon: "SnippetsOutlined",
        guideSections: [
            {
                title: "Wann hat der Kunde Anspruch auf eine Quittung (§ 368 BGB)?",
                content: [
                    "Nach § 368 des Bürgerlichen Gesetzbuches (BGB) hat jeder Schuldner bei Barzahlung einen gesetzlichen Anspruch auf ein schriftliches Empfangsbekenntnis (Quittung) gegen den Zahlungsempfänger.",
                    "Damit das Finanzamt die Quittung beim zahlenden Unternehmer außerdem zum Vorsteuerabzug und als Betriebsausgabe anerkennt, muss sie bei Beträgen bis 250 € Brutto die Anforderungen einer Kleinbetragsrechnung nach § 33 UStDV erfüllen (Name/Anschrift des Ausstellers, Leistungsbeschreibung, Steuersatz und Ausstellungsdatum).",
                ],
                links: [
                    { href: "/tools/rechnungsgenerator", label: "Rechnung über 250 € online erstellen" },
                    { href: "/rechnung-schreiben", label: "Pflichtangaben für reguläre Rechnungen (§ 14 UStG)" },
                ],
            },
            {
                title: "Was muss auf einer Quittung stehen?",
                content: [
                    "Eine Quittung bestätigt, dass eine Zahlung angekommen ist. Soll sie beim zahlenden Unternehmen zugleich als Kleinbetragsrechnung dienen (bis 250 € brutto), gehören die Angaben aus § 33 UStDV dazu.",
                ],
                bullets: [
                    "Name und Anschrift des Ausstellers (Zahlungsempfänger)",
                    "Ausstellungsdatum und Ort",
                    "Betrag in Ziffern und in Worten",
                    "Wofür gezahlt wurde: Art und Menge der Ware oder Umfang der Leistung",
                    "Von wem das Geld kam",
                    "Steuersatz, oder ein Hinweis auf die Steuerbefreiung",
                    "Unterschrift des Zahlungsempfängers",
                ],
                links: [
                    { href: "/lexikon/kleinbetragsrechnung", label: "Kleinbetragsrechnung bis 250 €: alle Angaben" },
                ],
            },
            {
                title: "Quittung ohne Mehrwertsteuer: Kleinunternehmer und Privatpersonen",
                content: [
                    "Kleinunternehmer nach § 19 UStG weisen keine Umsatzsteuer aus. Auf der Quittung steht dann kein Steuersatz, sondern ein Hinweis auf die Steuerbefreiung für Kleinunternehmer. Wählen Sie dafür im Formular unter „Besteuerung“ die Option „§ 19 UStG Kleinunternehmer“.",
                    "Auch Privatpersonen können eine Quittung ausstellen, zum Beispiel beim Verkauf eines gebrauchten Fahrrads oder Möbelstücks oder bei einer Mietkaution in bar. Eine Privatquittung enthält keine Umsatzsteuer. Wählen Sie dafür „Privatquittung“.",
                ],
                links: [
                    { href: "/lexikon/kleinunternehmerregelung", label: "Kleinunternehmerregelung nach § 19 UStG erklärt" },
                    { href: "/vorlagen/privatperson", label: "Rechnungsvorlage für Privatpersonen" },
                ],
            },
            {
                title: "Quittung oder Rechnung: der Unterschied",
                content: [
                    "Die Rechnung fordert eine Zahlung an und beschreibt die Leistung. Die Quittung bestätigt, dass die Zahlung eingegangen ist. Bei Barzahlung kann ein Beleg beides sein, wenn er die nötigen Rechnungsangaben enthält. Über 250 € brutto braucht es für den Vorsteuerabzug eine vollständige Rechnung nach § 14 UStG.",
                ],
                links: [
                    { href: "/lexikon/aufbewahrungsfristen", label: "Wie lange Quittungen und Belege aufbewahrt werden" },
                ],
            },
        ],
        faqs: [
            {
                question: "Kann ich eine Quittung online kostenlos und ohne Anmeldung als PDF herunterladen?",
                answer: "Ja. Füllen Sie die Felder direkt im Browser aus und speichern oder drucken Sie die fertige Quittung sofort als PDF (Original und Durchschlag auf einer A4-Seite) – komplett kostenlos, ohne Benutzerkonto und ohne Wasserzeichen.",
            },
            {
                question: "Warum schreibt man auf einer Quittung den Betrag in Worten aus?",
                answer: "Das Ausschreiben des Euro-Betrags in Buchstaben (z. B. 'zweihundertachtunddreißig') verhindert nachträgliche Manipulationen der Ziffern auf dem Papierbeleg.",
            },
            {
                question: "Reicht eine Quittung über 250 Euro für das Finanzamt aus?",
                answer: "Nein. Ab einem Bruttobetrag von 250,01 Euro greifen die vollen Pflichtangaben einer regulären Rechnung nach § 14 Abs. 4 UStG (insbesondere Name und Anschrift des Empfängers sowie eine fortlaufende Rechnungsnummer). Nutzen Sie dafür unseren kostenlosen Rechnungsgenerator.",
            },
            {
                question: "Kann ich eine Quittung ohne Mehrwertsteuer ausstellen?",
                answer: "Ja. Kleinunternehmer nach § 19 UStG und Privatpersonen stellen Quittungen ohne Umsatzsteuer aus. Kleinunternehmer vermerken statt eines Steuersatzes den Hinweis auf die Steuerbefreiung. Im Formular wählen Sie dafür unter „Besteuerung“ die passende Option.",
            },
            {
                question: "Darf eine Privatperson eine Quittung ausstellen?",
                answer: "Ja. Wer eine Zahlung erhält, muss dem Zahlenden auf Verlangen eine Quittung geben (§ 368 BGB). Das gilt auch zwischen Privatpersonen, etwa beim Verkauf gebrauchter Gegenstände.",
            },
            {
                question: "Muss eine Quittung unterschrieben sein?",
                answer: "§ 368 BGB verlangt ein schriftliches Empfangsbekenntnis. Dazu gehört in der Regel die eigenhändige Unterschrift des Zahlungsempfängers. Drucken Sie die Quittung deshalb aus und unterschreiben Sie Original und Durchschlag.",
            },
        ],
        relatedToolIds: ["kassenbuch-vorlage", "rechnungsgenerator", "mehrwertsteuer-rechner"],
    },
    // =========================================================================
    // 26. LIEFERSCHEIN-GENERATOR
    // =========================================================================
    {
        id: "lieferschein-generator",
        slug: "lieferschein-generator",
        path: "/tools/lieferschein-generator",
        title: "Lieferschein-Generator kostenlos (DIN 5008 PDF)",
        shortTitle: "Lieferschein erstellen",
        eyebrow: "WARENBEGLEITSCHEIN & EMPFANGSBESTÄTIGUNG",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Erstellen Sie professionelle Lieferscheine nach DIN 5008 mit Artikelnummern, Mengenangaben, Eigentumsvorbehalt (§ 449 BGB) und Unterschriftsfeld für die Warenannahme – plus 1-Klick-Übernahme in die Rechnung.",
        metaTitle: "Lieferschein erstellen kostenlos: Online-Generator (PDF)",
        metaDescription:
            "Kostenloser Lieferschein-Generator ohne Anmeldung: DIN 5008 Lieferschein ohne Preise für Versand & Baustelle sofort als PDF erstellen und drucken.",
        keywords: [
            "Lieferschein erstellen kostenlos",
            "Lieferschein Generator online",
            "Lieferschein Vorlage PDF ausfüllen",
            "Lieferschein Muster DIN 5008",
        ],
        badge: "DIN 5008 PDF",
        icon: "CarOutlined",
        guideSections: [
            {
                title: "Warum ein sauberer Lieferschein im B2B-Geschäft unverzichtbar ist",
                content: [
                    "Mit der Unterschrift auf dem Lieferschein bestätigt Ihr Kunde den ordnungsgemäßen Empfang der Ware oder Leistung. Im Streitfall vor Gericht ist der unterzeichnete Lieferschein Ihr wichtigstes Beweismittel, um Ihre Werklohn- oder Kaufpreisforderung durchzusetzen.",
                    "Zudem setzt die Ablieferung beim B2B-Kunden die kaufmännische Untersuchungs- und Rügepflicht nach § 377 HGB in Gang.",
                ],
            },
        ],
        faqs: [
            {
                question: "Wie lange müssen Lieferscheine aufbewahrt werden?",
                answer: "Lieferscheine, die keine Buchungsbelege sind, dürfen nach Erhalt bzw. Versand der zugehörigen Rechnung vernichtet werden, sofern die Rechnung alle Angaben enthält. Dient der Lieferschein jedoch als Bestandteil der Rechnung (z. B. Verweis 'Lieferung laut Lieferschein Nr. ...'), gilt die 8-jährige Aufbewahrungsfrist nach § 147 AO.",
            },
        ],
        relatedToolIds: ["rechnungsgenerator", "angebotsgenerator", "bautagebuch-vorlage"],
    },
    // =========================================================================
    // 27. STORNORECHNUNG & GUTSCHRIFT GENERATOR
    // =========================================================================
    {
        id: "stornorechnung-generator",
        slug: "stornorechnung-generator",
        path: "/tools/stornorechnung-generator",
        title: "Stornorechnung & Rechnungskorrektur Generator (PDF)",
        shortTitle: "Stornorechnung erstellen",
        eyebrow: "RECHNUNGSKORREKTUR NACH § 14 USTG",
        category: "Tagesgeschäft & E-Rechnung",
        description:
            "Korrigieren oder stornieren Sie fehlerhafte Rechnungen per Stornorechnung (Rechnungskorrektur) oder erstellen Sie eine Abrechnungsgutschrift nach § 14 Abs. 2 S. 2 UStG als druckfertiges PDF.",
        metaTitle: "Stornorechnung erstellen – PDF-Vorlage kostenlos",
        metaDescription:
            "Fehlerhafte Rechnung nachvollziehbar stornieren: Kostenloser Stornorechnung- & Rechnungskorrektur-Generator nach § 14 UStG sofort als PDF ohne Konto.",
        keywords: [
            "Stornorechnung erstellen kostenlos",
            "Rechnungskorrektur Vorlage PDF",
            "Gutschrift erstellen Generator",
            "Rechnung stornieren Muster",
            "Unterschied Gutschrift Stornorechnung",
        ],
        badge: "§ 14 UStG",
        icon: "RollbackOutlined",
        guideSections: [
            {
                title: "Warum Sie eine gebuchte Rechnung niemals einfach löschen dürfen",
                content: [
                    "Sobald eine Rechnung an den Kunden versendet oder in der Buchhaltung erfasst wurde, greift der Grundsatz der Unveränderbarkeit nach den GoBD (§ 146 Abs. 4 AO). Eine fehlerhafte Rechnung darf dann nicht mehr überschrieben oder gelöscht werden.",
                    "Stattdessen müssen Sie eine Stornorechnung (kaufmännische Rechnungskorrektur) mit eigener fortlaufender Belegnummer und negativem Betrag ausstellen, die eindeutig auf die Nummer und das Datum der ursprünglichen Rechnung verweist.",
                ],
            },
        ],
        faqs: [
            {
                question: "Darf ich eine Stornorechnung noch 'Gutschrift' nennen?",
                answer: "Steuerrechtlich bezeichnet 'Gutschrift' seit 2013 (§ 14 Abs. 2 Satz 2 UStG) ausschließlich eine Rechnung, die der Leistungsempfänger ausstellt (z. B. Provisionsgutschrift). Für die Korrektur einer Rechnung sollten Sie zwingend den Begriff 'Stornorechnung' oder 'Rechnungskorrektur' verwenden.",
            },
        ],
        relatedToolIds: ["rechnungsgenerator", "mahnung-generator", "e-rechnung-viewer"],
    },
    // =========================================================================
    // 28. FAHRTKOSTEN- & KILOMETERGELD-RECHNER 2026
    // =========================================================================
    {
        id: "fahrtkosten-rechner",
        slug: "fahrtkosten-rechner",
        path: "/tools/fahrtkosten-rechner",
        title: "Fahrtkosten- & Kilometergeld-Rechner 2026 (0,30 € / 0,38 €/km)",
        shortTitle: "Fahrtkosten-Rechner",
        eyebrow: "DIENSTREISE, PENDLERPAUSCHALE & KUNDENABRECHNUNG",
        category: "Finanzen & Steuern",
        description:
            "Berechnen Sie Ihre steuerfreie Kilometerpauschale für Dienstreisen (0,30 €/km), die Entfernungspauschale 2026 (0,38 € ab dem ersten Kilometer) oder die umsatzsteuerlich korrekte Weiterberechnung von Fahrtkosten an Kunden.",
        metaTitle: "Fahrtkosten- & Kilometerpauschale-Rechner 2026/2027 (0,38 €)",
        metaDescription:
            "Kilometerpauschale & Fahrtkosten 2026/2027 kostenlos berechnen: 0,30 €/km Dienstreise, 0,38 € Pendlerpauschale Simulation & Weiterberechnung auf Rechnungen.",
        keywords: [
            "Fahrtkostenrechner 2026",
            "Kilometergeld Rechner Dienstreise",
            "Berechnung des Kilometergeldes",
            "Berechnung der Kilometerpauschale",
            "Fahrtkostenrechner Arbeitgeber",
            "Pendlerpauschale Rechner 2026",
            "Fahrtkosten an Kunden weiterberechnen MwSt",
            "Kilometerpauschale Selbstständige",
        ],
        badge: "Pauschalen 2026",
        icon: "CompassOutlined",
        guideSections: [
            {
                title: "Dienstreise (0,30 €/km) vs. Entfernungspauschale (0,38 €/km)",
                content: [
                    "Bei Auswärtstätigkeiten (Dienstreisen zu Kunden, Baustellen oder Messen) mit dem privaten PKW dürfen Selbstständige und Arbeitnehmer jeden tatsächlich gefahrenen Kilometer (Hin- und Rückfahrt!) pauschal mit 0,30 € als Betriebsausgabe bzw. Werbungskosten ansetzen.",
                    "Für die tägliche Fahrt zwischen Wohnung und erster Tätigkeitsstätte gilt dagegen die Entfernungspauschale (Pendlerpauschale): Sie zählt nur für die einfache Strecke; seit 2026 gelten 0,38 € je Entfernungskilometer ab dem ersten Kilometer (Steueränderungsgesetz 2025).",
                ],
            },
        ],
        faqs: [
            {
                question: "Muss ich auf Fahrtkosten, die ich dem Kunden in Rechnung stelle, Mehrwertsteuer aufschlagen?",
                answer: "Ja! Wenn Sie einem Kunden Fahrtkosten oder Kilometerpauschalen auf Ihrer Rechnung weiterberechnen, handelt es sich umsatzsteuerlich um eine Nebenleistung, die das Schicksal der Hauptleistung teilt (§ 3 UStG). Unterliegt Ihre Hauptleistung 19 % MwSt., müssen Sie auch auf die Fahrtkosten 19 % MwSt. berechnen.",
            },
        ],
        relatedToolIds: ["verpflegungsmehraufwand-rechner", "rechnungsgenerator", "euer-rechner"],
    },
    // =========================================================================
    // 29. STUNDENZETTEL-GENERATOR & ARBEITSZEITRECHNER
    // =========================================================================
    {
        id: "stundenzettel-generator",
        slug: "stundenzettel-generator",
        path: "/tools/stundenzettel-generator",
        title: "Stundenzettel-Generator & Arbeitszeitrechner (PDF & CSV)",
        shortTitle: "Stundenzettel erstellen",
        eyebrow: "ZEITERFASSUNG NACH § 17 MILOG & § 4 ARBZG",
        category: "Kalkulation & HR",
        description:
            "Erfassen Sie Arbeits- und Projektstunden online mit automatischer Umrechnung in Dezimalstunden, gesetzlicher Pausenprüfung nach § 4 ArbZG (30/45 Min.), Honorarkalkulation sowie PDF- und CSV-Export.",
        metaTitle: "Stundenzettel Vorlage kostenlos & Arbeitszeitrechner (PDF)",
        metaDescription:
            "Kostenloser Stundenzettel-Generator & Arbeitszeitrechner: Arbeitszeiten in Dezimalstunden umrechnen, Pausen (§ 4 ArbZG) prüfen und als PDF speichern.",
        keywords: [
            "Stundenzettel Vorlage PDF kostenlos",
            "Arbeitszeitrechner online",
            "Stundennachweis erstellen",
            "Industriestunden Dezimalstunden Rechner",
            "Mindestlohngesetz Stundenzettel",
        ],
        badge: "ArbZG-Check",
        icon: "ClockCircleOutlined",
        guideSections: [
            {
                title: "Gesetzliche Pausenregelung (§ 4 ArbZG) und Dezimalstunden-Umrechnung",
                content: [
                    "Nach § 4 des Arbeitszeitgesetzes (ArbZG) ist bei einer täglichen Arbeitszeit von mehr als 6 bis zu 9 Stunden eine Ruhepause von mindestens 30 Minuten zwingend vorgeschrieben; bei mehr als 9 Stunden beträgt die Mindestpause 45 Minuten.",
                    "Für die Rechnungsstellung und Lohnabrechnung müssen Uhrzeiten (Minuten) zudem in kaufmännische Dezimalstunden (Industriestunden) umgerechnet werden: 45 Minuten entsprechen dabei nicht 0,45 Stunden, sondern 0,75 Stunden (45 ÷ 60). Unser Generator übernimmt beides vollautomatisch.",
                ],
            },
        ],
        faqs: [
            {
                question: "Wer muss nach dem Mindestlohngesetz (§ 17 MiLoG) Stundenzettel führen?",
                answer: "Für alle Minijobber (geringfügig Beschäftigte) sowie in bestimmten Branchen nach § 2a SchwarzArbG (z. B. Baugewerbe, Gastronomie, Gebäudereinigung, Logistik) müssen Beginn, Ende und Dauer der täglichen Arbeitszeit spätestens bis zum Ablauf des 7. Kalendertages dokumentiert und 2 Jahre lang aufbewahrt werden.",
            },
        ],
        relatedToolIds: ["arbeitstage-rechner", "stundensatz-rechner", "rechnungsgenerator"],
    },
    // =========================================================================
    // 30. MARGE-RECHNER & HANDELSKALKULATION (IHK)
    // =========================================================================
    {
        id: "marge-rechner",
        slug: "marge-rechner",
        path: "/tools/marge-rechner",
        title: "Marge-Rechner & IHK-Handelskalkulation (Aufschlag vs. Spanne)",
        shortTitle: "Marge-Rechner",
        eyebrow: "HANDELSSPANNE, AUFSCHLAG & VORWÄRTSKALKULATION",
        category: "Finanzen & Steuern",
        description:
            "Berechnen Sie Gewinnmarge (Handelsspanne), Kalkulationsaufschlag, Rohertrag und die komplette kaufmännische IHK-Vorwärtskalkulation vom Listeneinkaufspreis bis zum Bruttoverkaufspreis.",
        metaTitle: "Marge-Rechner kostenlos: Handelsspanne & Aufschlag (IHK)",
        metaDescription:
            "Kostenloser Marge-Rechner für Handel, E-Commerce & Handwerk: Gewinnmarge (Handelsspanne) vs. Kalkulationsaufschlag und IHK-Kalkulation berechnen.",
        keywords: [
            "Marge Rechner",
            "Handelsspanne berechnen",
            "Kalkulationsaufschlag Rechner",
            "Handelskalkulation online Rechner",
            "Verkaufspreis kalkulieren Formel",
        ],
        badge: "IHK-Schema",
        icon: "LineChartOutlined",
        guideSections: [
            {
                title: "Der teure Unterschied zwischen Marge (Handelsspanne) und Aufschlag",
                content: [
                    "Viele Gründer und Händler verwechseln den Kalkulationsaufschlag (Markup) mit der Marge (Handelsspanne): Wenn Sie ein Produkt für 60 € Netto einkaufen und für 100 € Netto verkaufen, erzielen Sie 40 € Rohertrag.",
                    "Bezogen auf den Einkaufspreis (60 €) entspricht das einem Kalkulationsaufschlag von 66,67 %. Bezogen auf den Netto-Verkaufspreis (100 €) beträgt Ihre Marge (Handelsspanne) jedoch exakt 40,00 %.",
                ],
            },
        ],
        faqs: [
            {
                question: "Warum werden Kundenskonto und Kundenrabatt 'im Hundert' kalkuliert?",
                answer: "Weil der Kunde Rabatt und Skonto vom späteren Verkaufspreis (100 %) abzieht! Um auf Ihren gewünschten Barverkaufspreis zu kommen, müssen Sie daher durch (1 - Rabattsatz) teilen statt nur zu multiplizieren.",
            },
        ],
        relatedToolIds: ["skontorechner", "stundensatz-rechner", "mehrwertsteuer-rechner"],
    },
];

export function getToolBySlug(slug: string): ToolDefinition | undefined {
    return TOOLS_CATALOG.find((t) => t.slug === slug || t.id === slug);
}
