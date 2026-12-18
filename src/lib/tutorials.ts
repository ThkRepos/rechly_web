/**
 * Video tutorials on the Rechly YouTube channel (@rechly_de), German.
 * Thumbnails are self-hosted in public/images/tutorials so no request goes to
 * YouTube before a visitor clicks play. Transcripts mirror the uploaded subtitles.
 */
import { getSiteUrl, YOUTUBE_CHANNEL_URL } from "@/lib/env";

export interface TutorialChapter { start: number; title: string }
export interface TutorialLink { href: string; label: string }
export interface Tutorial {
    number: number;
    slug: string;
    youtubeId: string;
    /** Title as published on YouTube */
    title: string;
    /** Short title for cards and lists */
    shortTitle: string;
    description: string;
    durationSeconds: number;
    chapters: TutorialChapter[];
    related: TutorialLink[];
    transcript: string[];
}

export const TUTORIALS_UPLOADED = "2026-12-18";
export const TUTORIALS_PLAYLIST_URL = `${YOUTUBE_CHANNEL_URL}/playlists`;

export const TUTORIALS: Tutorial[] = [
    {
        number: 1,
        slug: "rechnung-schreiben",
        youtubeId: "as7rf4q4xfU",
        title: "Rechnung schreiben mit Rechly: Schritt für Schritt (Tutorial)",
        shortTitle: "Rechnung schreiben",
        description: "Eine Rechnung in vier Schritten: Kunde wählen, Positionen anlegen, Details prüfen und das PDF mit QR-Code erstellen. Am Ende wird die Rechnung als versendet und bezahlt markiert.",
        durationSeconds: 156,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 19, title: "Schritt 1: Kunde" },
            { start: 41, title: "Schritt 2: Positionen" },
            { start: 79, title: "Schritt 3: Details" },
            { start: 103, title: "Schritt 4: PDF" },
            { start: 129, title: "Versendet und bezahlt" },
        ],
        related: [
            { href: "/rechnung-schreiben", label: "Rechnung schreiben" },
            { href: "/hilfe/rechnungen-und-angebote", label: "Hilfe: Rechnungen und Angebote" },
            { href: "/hilfe/erste-schritte", label: "Erste Schritte" },
            { href: "/e-rechnung-software", label: "E-Rechnung (ZUGFeRD, XRechnung)" },
        ],
        transcript: [
            "In diesem Video schreiben wir gemeinsam eine Rechnung, vom Kunden bis zum fertigen PDF. Das dauert keine drei Minuten. Sie starten im Dashboard. Oben links finden Sie jederzeit den Button Neue Rechnung. Die Rechnung entsteht in vier Schritten. Zuerst wählen Sie den Kunden.",
            "Tippen Sie einfach die ersten Buchstaben des Namens, und wählen Sie den Kunden aus der Liste. Ist der Kunde neu, legen Sie ihn hier direkt an, ohne die Rechnung zu verlassen. Dann geht es weiter. Im zweiten Schritt kommen die Positionen dazu. Gespeicherte Produkte und Leistungen wählen Sie mit einem Klick aus.",
            "Menge, Einheit, Preis und Steuersatz können Sie für jede Position anpassen. Hier sind es zwölf Stunden. Für einmalige Leistungen gibt es die freie Position. Beschreibung und Preis tragen Sie direkt ein. Oben legen Sie fest, ob Sie Preise netto oder brutto eingeben.",
            "Zwischensumme, Mehrwertsteuer und Gesamtbetrag rechnet Rechly automatisch. Im dritten Schritt prüfen Sie die Details. Die Rechnungsnummer wird fortlaufend vergeben. Rechnungsdatum und Fälligkeit sind schon ausgefüllt. Den Leistungszeitraum übernehmen Sie mit einem Klick aus den Positionen.",
            "Notizen und Zahlungsbedingungen sind optional. Unten sehen Sie die Zusammenfassung. Passt alles? Dann klicken Sie auf Rechnung erstellen. Die Rechnung ist fertig. Jetzt erstellen wir das PDF. Das PDF enthält Ihre Firmendaten, alle Positionen und einen QR-Code. Damit überweist Ihr Kunde direkt aus seiner Banking-App.",
            "Laden Sie das PDF herunter, oder exportieren Sie die Rechnung als E-Rechnung im Format ZUGFeRD oder XRechnung. Zurück in der Rechnung markieren Sie sie als versendet, und sobald das Geld da ist, als bezahlt. So sehen Sie im Dashboard jederzeit, welche Rechnungen noch offen sind.",
            "Im nächsten Video zeigen wir, wie Sie eine E-Rechnung erstellen. de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 2,
        slug: "e-rechnung-erstellen",
        youtubeId: "q27sMcM9Jlw",
        title: "E-Rechnung erstellen: ZUGFeRD und XRechnung mit Rechly (Tutorial)",
        shortTitle: "E-Rechnung erstellen",
        description: "Was ZUGFeRD und XRechnung unterscheidet, wie die Leitweg-ID einer Behörde hinterlegt wird, was die Compliance-Checkliste zeigt und wie die XRechnung exportiert und geprüft wird.",
        durationSeconds: 160,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 49, title: "Behörde als Kunde" },
            { start: 77, title: "Rechnung schreiben" },
            { start: 95, title: "Checkliste" },
            { start: 113, title: "Exportieren" },
            { start: 124, title: "Prüfen" },
        ],
        related: [
            { href: "/tools/e-rechnung-validator", label: "E-Rechnung-Validator" },
            { href: "/tools/leitweg-id-pruefen", label: "Leitweg-ID prüfen" },
            { href: "/tools/e-rechnungspflicht-check", label: "E-Rechnungspflicht-Check" },
            { href: "/lexikon/xrechnung-vs-zugferd", label: "XRechnung oder ZUGFeRD?" },
            { href: "/lexikon/e-rechnung-pflicht", label: "E-Rechnungspflicht erklärt" },
            { href: "/hilfe/e-rechnung-und-aufbewahrung", label: "Hilfe: E-Rechnung und Aufbewahrung" },
        ],
        transcript: [
            "In diesem Video erstellen wir eine E-Rechnung, als ZUGFeRD oder XRechnung, und prüfen sie anschließend. Zur Einordnung: Seit 2025 müssen Unternehmen in Deutschland E-Rechnungen empfangen können. Das Ausstellen wird ab 2027 schrittweise Pflicht, zuerst für größere Unternehmen, ab 2028 für alle im B2B-Geschäft.",
            "Eine E-Rechnung ist kein einfaches PDF. Sie enthält die Rechnungsdaten in einer festen, maschinenlesbaren Struktur. ZUGFeRD ist ein PDF mit eingebetteten Daten, gut für Geschäftskunden. XRechnung ist eine reine XML-Datei, die vor allem Behörden verlangen. Nehmen wir als Beispiel eine Rechnung an eine Behörde.",
            "Zuerst legen wir die Stadtverwaltung als neuen Kunden an. Name, Adresse und E-Mail tragen Sie wie gewohnt ein. Wichtig ist die Leitweg-ID. Sie bekommen sie von der Behörde. Rechly schreibt sie automatisch in jede XRechnung an diesen Kunden. Speichern, fertig. Dann schreiben Sie die Rechnung wie immer: Kunde wählen, Positionen hinzufügen.",
            "Details prüfen und Rechnung erstellen. Wie das im Einzelnen geht, zeigt unser erstes Tutorial. In der fertigen Rechnung zeigt die Compliance-Checkliste, ob die wichtigsten Pflichtangaben für die E-Rechnung vorhanden sind. Diese Rechnung ist bereit, mit einem Hinweis: Der Leistungszeitraum fehlt.",
            "So sagt Ihnen die Liste genau, was noch zu tun ist. Über PDF und E-Rechnung laden Sie die Rechnung als ZUGFeRD-PDF oder als XRechnung herunter. Für die Behörde nehmen wir die XRechnung. de. Er nutzt die frei verfügbaren Prüfwerkzeuge KoSIT-Validator und Mustang.",
            "Das Ergebnis: gültig. Die Prüfung ist rein technisch und ersetzt keine Steuerberatung. Im nächsten Video schreiben wir ein Angebot und machen daraus mit einem Klick eine Rechnung. de. ächsten Video schreiben wir ein Angebot und machen daraus mit einem Klick eine Rechnung. Rechly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 3,
        slug: "angebot-in-rechnung-umwandeln",
        youtubeId: "0Zd1zorN-AE",
        title: "Angebot schreiben und in Rechnung umwandeln: Rechly Tutorial",
        shortTitle: "Angebot in Rechnung umwandeln",
        description: "Ein Angebot schreiben, als PDF verschicken, als angenommen markieren und mit einem Klick in einen Rechnungsentwurf umwandeln, ohne etwas neu einzutippen.",
        durationSeconds: 122,
        chapters: [
            { start: 0, title: "Angebote im Überblick" },
            { start: 27, title: "Kunde und Positionen" },
            { start: 47, title: "Details" },
            { start: 65, title: "Versenden" },
            { start: 82, title: "In Rechnung umwandeln" },
        ],
        related: [
            { href: "/angebot-schreiben", label: "Angebot schreiben" },
            { href: "/tools/angebotsgenerator", label: "Angebotsgenerator" },
            { href: "/hilfe/angebote-und-wiederkehrende-rechnungen", label: "Hilfe: Angebote und wiederkehrende Rechnungen" },
            { href: "/rechnung-schreiben", label: "Rechnung schreiben" },
        ],
        transcript: [
            "In diesem Video schreiben wir ein Angebot und machen daraus mit einem Klick eine Rechnung. Ihre Angebote finden Sie links unter Dokumente. Hier sehen Sie alle Angebote mit Kunde, Betrag und Status. Mit Neues Angebot legen Sie los. Der Ablauf ist derselbe wie bei einer Rechnung, in vier Schritten.",
            "Zuerst wählen Sie den Kunden, hier die Gartenbau Grünwald. Dann kommen die Leistungen dazu: ein neues Logo und dreißig Stunden Webdesign. Zwischensumme, Mehrwertsteuer und Gesamtbetrag rechnet Rechly sofort aus. Angebotsnummer und Datum sind schon ausgefüllt. Wichtig ist das Feld Gültig bis.",
            "So lange gilt Ihr Angebot. Unter Anmerkungen ergänzen Sie Hinweise, zum Beispiel zum Zeitplan. Dann auf Angebot erstellen. Über PDF sehen Sie sich das Angebot an, laden es herunter oder schicken es per E-Mail an den Kunden. Ist das Angebot verschickt, markieren Sie es als versendet.",
            "So behalten Sie den Überblick. Der Kunde sagt zu? Dann markieren Sie das Angebot als angenommen. Jetzt kommt der Clou: In Rechnung umwandeln. Kurz bestätigen, fertig. Rechly legt einen Rechnungsentwurf an, mit demselben Kunden und denselben Positionen. Nichts muss neu eingetippt werden.",
            "Prüfen Sie den Entwurf kurz und versenden Sie die Rechnung dann wie gewohnt. Weitere Tutorials finden Sie auf unserem Kanal. de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 4,
        slug: "rechly-einrichten",
        youtubeId: "RdulBwAZo30",
        title: "Rechly einrichten: Firmendaten, Bankverbindung und Rechnungsdesign",
        shortTitle: "Rechly einrichten",
        description: "Logo und Firmendaten, Umsatzsteuer-ID oder Steuernummer, Kleinunternehmerregelung, IBAN für den QR-Code, Zahlungsziel, Rechnungsdesign und das Format der Rechnungsnummer.",
        durationSeconds: 118,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 11, title: "Firma und Logo" },
            { start: 33, title: "Steuern" },
            { start: 54, title: "Bank und Zahlungsziel" },
            { start: 71, title: "Rechnungsdesign" },
            { start: 90, title: "Rechnungsnummern" },
        ],
        related: [
            { href: "/lexikon/pflichtangaben-rechnung", label: "Pflichtangaben auf Rechnungen" },
            { href: "/lexikon/rechnungsnummer", label: "Rechnungsnummer richtig vergeben" },
            { href: "/lexikon/kleinunternehmerregelung", label: "Kleinunternehmerregelung" },
            { href: "/hilfe/erste-schritte", label: "Erste Schritte" },
        ],
        transcript: [
            "In diesem Video richten wir Rechly einmal richtig ein. Danach stehen alle Angaben automatisch auf jeder Rechnung. Ihre Firmendaten finden Sie links unten unter Einstellungen. Laden Sie zuerst Ihr Logo hoch. Es erscheint oben auf jeder Rechnung und jedem Angebot.",
            "Firmenname, Adresse und Kontaktdaten gehören auf jede Rechnung. Pflichtfelder sind mit einem Stern markiert. Unter Steuerinformationen tragen Sie Ihre Umsatzsteuer-ID oder Steuernummer ein. Eine davon muss auf jeder Rechnung stehen. Nutzen Sie die Kleinunternehmerregelung, schalten Sie sie hier ein.",
            "Rechly lässt dann die Umsatzsteuer weg und druckt den passenden Hinweis. Mit Ihrer IBAN erstellt Rechly auf jeder Rechnung automatisch einen QR-Code. Ihr Kunde scannt ihn einfach mit der Banking-App. Das Zahlungsziel in Tagen und die Standard-Zahlungsbedingungen gelten für alle neuen Rechnungen.",
            "Unter Aussehen und Texte wählen Sie eine Akzentfarbe. Die Vorschau zeigt sofort, wie Ihre Rechnung aussieht. Einleitungs- und Schlusstext stehen über und unter den Positionen. Schreiben Sie sie einmal, Rechly übernimmt sie in jede Rechnung. Zum Schluss das Format Ihrer Rechnungsnummer.",
            "Rechly zählt fortlaufend weiter, ohne Lücken. Speichern, fertig. Ab jetzt ist jede neue Rechnung vollständig ausgefüllt. Im nächsten Video legen wir Kunden und Produkte an. de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 5,
        slug: "kunden-und-produkte",
        youtubeId: "5S7DgukkmR8",
        title: "Kunden und Produkte anlegen: schneller Rechnungen schreiben mit Rechly",
        shortTitle: "Kunden und Produkte",
        description: "Kunden mit Adresse, E-Mail und Leitweg-ID anlegen, bestehende Listen als CSV importieren und Produkte mit Preis, Steuersatz und Einheit speichern.",
        durationSeconds: 118,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 10, title: "Kunden" },
            { start: 60, title: "Produkte" },
            { start: 88, title: "In der Rechnung" },
        ],
        related: [
            { href: "/rechnung-schreiben", label: "Rechnung schreiben" },
            { href: "/tools/leitweg-id-pruefen", label: "Leitweg-ID prüfen" },
            { href: "/tools/stundensatz-rechner", label: "Stundensatz-Rechner" },
            { href: "/hilfe/rechnungen-und-angebote", label: "Hilfe: Rechnungen und Angebote" },
        ],
        transcript: [
            "In diesem Video legen wir Kunden und Produkte an. Danach schreiben Sie jede Rechnung mit wenigen Klicks. Ihre Kunden finden Sie links unter Kunden. Die Liste zeigt Kontaktperson, Ort und die Dokumente jedes Kunden. Mit Neuer Kunde legen Sie einen Kunden an. Wählen Sie zuerst, ob es ein Unternehmen oder eine Privatperson ist.",
            "Dann Firmenname, Kontaktperson und Adresse. Diese Angaben stehen später als Empfänger auf der Rechnung. Mit der E-Mail-Adresse können Sie Rechnungen direkt aus Rechly versenden. Für Behörden tragen Sie hier die Leitweg-ID ein. Erstellen, und der neue Kunde steht in der Liste.",
            "Haben Sie Ihre Kunden schon in einer Tabelle, importieren Sie sie einfach als CSV-Datei. Unter Produkte & Leistungen speichern Sie alles, was Sie regelmäßig abrechnen, mit Preis, Steuersatz und Einheit. Klicken Sie auf Neues Produkt und geben Sie einen Namen und eine kurze Beschreibung ein.",
            "Dann kommen Preis, Steuersatz und Einheit, zum Beispiel pro Stunde. Erstellen, fertig. Jetzt zahlt sich das aus. Bei einer neuen Rechnung wählen Sie den Kunden einfach aus der Liste. Unter Produkt hinzufügen steht Ihre neue Leistung bereit. Beschreibung und Preis sind sofort ausgefüllt.",
            "Im nächsten Video erfassen wir Ausgaben und Belege. de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 6,
        slug: "ausgaben-und-e-rechnungen",
        youtubeId: "2nEtW-LUOFQ",
        title: "Ausgaben erfassen und E-Rechnungen importieren mit Rechly",
        shortTitle: "Ausgaben und E-Rechnung-Import",
        description: "Ausgaben von Hand mit Betrag, Steuersatz und Kategorie erfassen und die E-Rechnung eines Lieferanten importieren, bei der Rechly die Felder selbst ausfüllt.",
        durationSeconds: 113,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 13, title: "Übersicht" },
            { start: 31, title: "Neue Ausgabe" },
            { start: 66, title: "E-Rechnung importieren" },
            { start: 94, title: "Für die Steuer" },
        ],
        related: [
            { href: "/hilfe/ausgaben-und-bank", label: "Hilfe: Ausgaben und Bankabgleich" },
            { href: "/tools/e-rechnung-viewer", label: "E-Rechnung-Viewer" },
            { href: "/lexikon/xrechnung-vs-zugferd", label: "XRechnung oder ZUGFeRD?" },
            { href: "/tools/euer-rechner", label: "EÜR-Rechner" },
        ],
        transcript: [
            "In diesem Video erfassen wir Ausgaben. So sehen Sie jederzeit, was Ihr Geschäft kostet, und haben alles für die Steuer beisammen. Ihre Ausgaben finden Sie links unter Ausgaben. Oben stehen die Summen für diesen Monat und dieses Jahr. Darunter sehen Sie jede Ausgabe mit Lieferant, Kategorie, Bruttobetrag und der enthaltenen Mehrwertsteuer.",
            "Mit Neue Ausgabe erfassen Sie einen Beleg von Hand. Zuerst Datum, Lieferant und eine kurze Beschreibung. Dann den Bruttobetrag und den Steuersatz. Die enthaltene Mehrwertsteuer rechnet Rechly selbst aus. Wählen Sie noch eine Kategorie, zum Beispiel Software. Das macht Ihre Auswertungen später übersichtlich.",
            "Speichern, und die Ausgabe steht in der Liste. Auch die Summen oben sind schon aktualisiert. Schickt Ihnen ein Lieferant eine E-Rechnung, geht es noch schneller. Klicken Sie auf E-Rechnung importieren und wählen Sie die Datei aus. Rechly liest XRechnung und ZUGFeRD und füllt Datum, Lieferant, Rechnungsnummer und Betrag automatisch aus.",
            "Sie prüfen nur noch die Angaben, wählen eine Kategorie und speichern. Alle Ausgaben fließen automatisch in Ihre Berichte und in das Paket für Ihren Steuerberater. Im nächsten Video richten wir Serienrechnungen ein. de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 7,
        slug: "serienrechnungen",
        youtubeId: "uGT4tqlTVLo",
        title: "Serienrechnungen in Rechly: wiederkehrende Rechnungen als Vorlage",
        shortTitle: "Serienrechnungen",
        description: "Eine Vorlage für wiederkehrende Rechnungen anlegen, Intervall und nächste Ausführung festlegen und den nächsten Rechnungsentwurf mit fortlaufender Nummer erzeugen.",
        durationSeconds: 94,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 12, title: "Vorlage anlegen" },
            { start: 24, title: "Positionen" },
            { start: 35, title: "Intervall" },
            { start: 55, title: "Rechnung erzeugen" },
        ],
        related: [
            { href: "/hilfe/angebote-und-wiederkehrende-rechnungen#wiederkehrende-vorlage", label: "Hilfe: Wiederkehrende Rechnungen" },
            { href: "/vorlagen/dauerrechnung", label: "Vorlage Dauerrechnung" },
            { href: "/rechnung-schreiben", label: "Rechnung schreiben" },
        ],
        transcript: [
            "Rechnen Sie jeden Monat dieselbe Leistung ab, etwa eine Wartung oder ein Abo? Dann sparen Sie sich mit Serienrechnungen viel Tipparbeit. Links unter Serienrechnungen legen Sie mit Neue Vorlage eine Vorlage an. Wählen Sie zuerst den Kunden, hier das Kaffeehaus Sonnenschein.",
            "Dann folgen die Positionen. Aus Produkten hinzufügen übernimmt Ihre gespeicherten Leistungen, zum Beispiel die monatliche Wartung der Website. Geben Sie der Vorlage einen Namen und wählen Sie das Intervall: wöchentlich, monatlich, vierteljährlich oder jährlich.",
            "Unter Nächste Ausführung steht, wann die nächste Rechnung fällig ist. Ein Enddatum ist optional. Vorlage speichern, fertig. Die Übersicht zeigt alle Vorlagen mit Betrag und nächster Fälligkeit. Wird eine Rechnung fällig, sehen Sie das hier sofort. Ein Klick auf Jetzt generieren erstellt die Rechnung als Entwurf, mit der nächsten fortlaufenden Nummer.",
            "Die Fälligkeit der Vorlage rückt automatisch weiter. Prüfen Sie den Entwurf kurz und versenden Sie ihn wie gewohnt. Im nächsten Video geht es um Zahlungserinnerungen und Stornos. de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 8,
        slug: "zahlungserinnerung-und-storno",
        youtubeId: "aCLnNa2CaIE",
        title: "Zahlungserinnerung, Mahnung und Storno in Rechly",
        shortTitle: "Zahlungserinnerung und Storno",
        description: "Für überfällige Rechnungen eine Zahlungserinnerung mit Mahngebühr und Girocode erstellen und eine fehlerhafte Rechnung mit Gutschrift oder Korrekturrechnung berichtigen.",
        durationSeconds: 106,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 12, title: "Überfällige Rechnungen" },
            { start: 27, title: "Zahlungserinnerung" },
            { start: 56, title: "Storno und Korrektur" },
        ],
        related: [
            { href: "/tools/mahnung-generator", label: "Mahnung-Generator" },
            { href: "/tools/verzugszinsen-rechner", label: "Verzugszinsen-Rechner" },
            { href: "/lexikon/zahlungsziel-und-verzug", label: "Zahlungsziel und Verzug" },
            { href: "/lexikon/gutschrift-vs-stornorechnung", label: "Gutschrift oder Stornorechnung?" },
        ],
        transcript: [
            "Nicht jede Rechnung wird pünktlich bezahlt, und manchmal ist eine Rechnung einfach falsch. In diesem Video lösen wir beides sauber. In der Rechnungsliste sehen Sie überfällige Rechnungen sofort, mit der Zahl der Tage seit der Fälligkeit. Öffnen Sie die Rechnung.",
            "Unter Mahnwesen schlägt Rechly Ihnen eine Zahlungserinnerung vor. Klicken Sie auf Zahlungserinnerung erstellen. Wenn Sie möchten, tragen Sie eine Mahngebühr ein. Rechly erstellt ein Schreiben mit eigener Nummer, dem offenen Betrag und einem Girocode. Ihr Kunde kann also direkt mit der Banking-App bezahlen.",
            "Bleibt die Zahlung weiter aus, folgen die erste und die zweite Mahnung. Rechly merkt sich, welche Stufe als nächstes kommt. Und wenn eine Rechnung falsch ist? Eine versendete Rechnung sollten Sie nicht einfach löschen. Dafür gibt es Storno und Korrektur. Unter Mehr finden Sie Storno / Korrektur.",
            "Dort haben Sie zwei Möglichkeiten. Die Gutschrift storniert die Rechnung mit negativen Beträgen. Die Korrekturrechnung ist eine Kopie, die Sie anpassen können. Wir wählen die Gutschrift. Rechly legt sie als Entwurf an, mit eigener Nummer und allen Positionen der ursprünglichen Rechnung.",
            "Im nächsten Video geht es um Ihre Steuerwerte und das Paket für den Steuerberater. de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 9,
        slug: "steuern-und-steuerberater",
        youtubeId: "nJNiWS7t0CE",
        title: "Steuern mit Rechly: UStVA-Werte, EÜR und Steuerberater-Paket",
        shortTitle: "Steuerwerte und Steuerberater-Paket",
        description: "Die Werte für die Umsatzsteuer-Voranmeldung pro Quartal, eine vereinfachte EÜR und das Steuerberater-Paket mit DATEV-Buchungsstapel. Eine direkte Übermittlung an ELSTER gibt es nicht.",
        durationSeconds: 108,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 14, title: "Umsatzsteuer-Voranmeldung" },
            { start: 56, title: "Steuerberater-Paket" },
        ],
        related: [
            { href: "/lexikon/aufbewahrungsfristen", label: "Aufbewahrungsfristen" },
            { href: "/tools/euer-rechner", label: "EÜR-Rechner" },
            { href: "/lexikon/ist-vs-soll-versteuerung", label: "Ist- oder Soll-Versteuerung?" },
            { href: "/tools/steuerkalender-2027", label: "Steuerkalender 2027" },
        ],
        transcript: [
            "Rechly sammelt Ihre Einnahmen und Ausgaben. In diesem Video sehen wir, welche Steuerwerte daraus entstehen und wie Sie alles Ihrem Steuerberater geben. Öffnen Sie Berichte & Controlling. Im Reiter Steuern wählen Sie Jahr und Quartal. Links stehen die Werte für die Umsatzsteuer-Voranmeldung, sortiert nach Kennzahlen wie im ELSTER-Formular.",
            "Ganz unten steht die Zahllast: die Umsatzsteuer aus Ihren Rechnungen minus die Vorsteuer aus Ihren Ausgaben. Eine direkte Übermittlung an ELSTER bietet Rechly nicht. Sie übertragen die Werte einfach in Ihr ELSTER-Formular. Rechts sehen Sie eine vereinfachte Einnahmen-Überschuss-Rechnung für das ganze Jahr, mit Ausgaben nach Kategorien und dem Gewinn.",
            "Arbeiten Sie mit einem Steuerberater, öffnen Sie links den Bereich Steuerberater. Wählen Sie einen Monat oder einen Zeitraum und laden Sie das Paket herunter. Sie erhalten eine ZIP-Datei mit DATEV-Buchungsstapel, Ihren Rechnungen als PDF und XML und einer Übersicht als CSV.",
            "Hochgeladene Belege kommen automatisch dazu. Prüfen Sie kurz, ob alles vollständig ist, und schicken Sie die Datei an Ihre Kanzlei. Rechly ersetzt keine Steuerberatung, spart Ihnen aber viel Sucherei. Im nächsten Video gleichen wir Zahlungen mit dem Bankkonto ab.",
            "de. hly finden Sie auf rechly.de.",
        ],
    },
    {
        number: 10,
        slug: "bankabgleich",
        youtubeId: "2W62JjbrKEo",
        title: "Bankabgleich in Rechly: Zahlungen automatisch zuordnen",
        shortTitle: "Bankabgleich",
        description: "Einen Kontoauszug als CSV importieren, Zahlungen per Auto-Abgleich den offenen Rechnungen zuordnen, Skonto-Zahlungen von Hand zuordnen und erfasste Ausgaben ausblenden.",
        durationSeconds: 107,
        chapters: [
            { start: 0, title: "Einleitung" },
            { start: 11, title: "Kontoauszug importieren" },
            { start: 37, title: "Auto-Abgleich" },
            { start: 55, title: "Von Hand zuordnen" },
            { start: 81, title: "Ergebnis" },
        ],
        related: [
            { href: "/hilfe/ausgaben-und-bank", label: "Hilfe: Ausgaben und Bankabgleich" },
            { href: "/tools/skontorechner", label: "Skontorechner" },
            { href: "/lexikon/zahlungsziel-und-verzug", label: "Zahlungsziel und Verzug" },
        ],
        transcript: [
            "Welche Rechnungen sind schon bezahlt? Statt jede Zahlung einzeln abzuhaken, gleichen Sie in Rechly einfach Ihren Kontoauszug ab. Öffnen Sie links den Bankabgleich und klicken Sie auf Importieren. Wählen Sie das Format Ihrer Bank, zum Beispiel DKB, ING oder CAMT für viele Sparkassen.",
            "Dann ziehen Sie die CSV-Datei Ihres Kontoauszugs hinein. Nach dem Import sehen Sie alle Umsätze. Eingänge in Grün, Ausgänge in Rot. Jetzt kommt der schönste Teil. Ein Klick auf Auto-Abgleich, und Rechly ordnet passende Zahlungen den offenen Rechnungen zu. Dafür vergleicht Rechly Betrag und Rechnungsnummer.",
            "Zugeordnete Rechnungen stehen sofort auf bezahlt. Hat ein Kunde Skonto abgezogen, passt der Betrag nicht genau. Dann ordnen Sie die Zahlung mit Zuordnen selbst zu. Wählen Sie die passende Rechnung aus der Liste und bestätigen Sie mit Zuordnen. Ausgaben wie Miete oder Bürobedarf haben Sie schon erfasst.",
            "Solche Umsätze blenden Sie mit Ignorieren aus. In der Rechnungsliste stehen alle drei Rechnungen jetzt auf bezahlt. Der offene Betrag ist bei null, ganz ohne Abhaken von Hand. Damit kennen Sie die wichtigsten Funktionen von Rechly. de. e Tutorials finden Sie auf unserem Kanal, und Rechly auf rechly.de.",
        ],
    },
];

/** Video tutorials shown at the top of help guides, by guide slug. */
export const HELP_GUIDE_VIDEOS: Record<string, number[]> = {
    "erste-schritte": [4, 1],
    "rechnungen-und-angebote": [3, 5, 7, 8],
    "ausgaben-und-bank": [6, 10],
    "e-rechnung-und-aufbewahrung": [2, 9],
    "firma-und-einstellungen": [4],
    "kunden-und-produkte": [5],
    "rechnungen-im-detail": [1, 2, 8],
    "angebote-und-wiederkehrende-rechnungen": [3, 7],
    "berichte-steuern-und-datev": [9],
};

/** Page heading without the YouTube-only "(Tutorial)" suffix. */
export function tutorialHeading(tutorial: Pick<Tutorial, "title">): string {
    return tutorial.title.replace(/\s*\(Tutorial\)$/, "").replace(/: Rechly Tutorial$/, " mit Rechly");
}

export function getTutorial(slug: string): Tutorial | undefined {
    return TUTORIALS.find(tutorial => tutorial.slug === slug);
}

export function getTutorialByNumber(number: number): Tutorial | undefined {
    return TUTORIALS.find(tutorial => tutorial.number === number);
}

/** "2:36" */
export function formatDuration(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** "PT2M36S" for schema.org */
export function isoDuration(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `PT${m ? `${m}M` : ""}${s || !m ? `${s}S` : ""}`;
}

export function tutorialPath(tutorial: Pick<Tutorial, "slug">): string {
    return `/tutorials/${tutorial.slug}`;
}

export function tutorialImage(tutorial: Pick<Tutorial, "slug">): string {
    return `/images/tutorials/${tutorial.slug}.jpg`;
}

export function youtubeWatchUrl(tutorial: Pick<Tutorial, "youtubeId">): string {
    return `https://www.youtube.com/watch?v=${tutorial.youtubeId}`;
}

/** Privacy-enhanced embed; only requested after the visitor clicks play. */
export function youtubeEmbedUrl(youtubeId: string, start = 0): string {
    const params = new URLSearchParams({ autoplay: "1", rel: "0", modestbranding: "1", hl: "de", cc_lang_pref: "de" });
    if (start > 0) params.set("start", String(start));
    return `https://www.youtube-nocookie.com/embed/${youtubeId}?${params.toString()}`;
}

/** schema.org VideoObject with chapters as Clip parts. */
export function tutorialVideoSchema(tutorial: Tutorial) {
    const siteUrl = getSiteUrl();
    const pageUrl = `${siteUrl}${tutorialPath(tutorial)}`;
    return {
        "@type": "VideoObject",
        "@id": `${pageUrl}#video`,
        name: tutorial.title,
        description: tutorial.description,
        thumbnailUrl: [`${siteUrl}${tutorialImage(tutorial)}`],
        uploadDate: `${TUTORIALS_UPLOADED}T12:00:00+01:00`,
        duration: isoDuration(tutorial.durationSeconds),
        embedUrl: `https://www.youtube-nocookie.com/embed/${tutorial.youtubeId}`,
        url: pageUrl,
        inLanguage: "de-DE",
        isFamilyFriendly: true,
        publisher: { "@type": "Organization", "@id": `${siteUrl}/#organization`, name: "Rechly", url: siteUrl },
        transcript: tutorial.transcript.join(" "),
        hasPart: tutorial.chapters.map((chapter, index) => ({
            "@type": "Clip",
            name: chapter.title,
            startOffset: chapter.start,
            endOffset: tutorial.chapters[index + 1]?.start ?? tutorial.durationSeconds,
            url: `${pageUrl}?t=${chapter.start}`,
        })),
    };
}
