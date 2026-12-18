import { MCP_PROMPT_GUIDE } from "./mcp-prompt-guide";
import { PLATFORM_GUIDES } from "./platform-guides";
import { CHATGPT_APP_URL, CLAUDE_CONNECTOR_URL } from "@/lib/env";

export interface HelpSection {
    id: string;
    title: string;
    paragraphs?: string[];
    steps?: string[];
    bullets?: string[];
    note?: string;
    links?: { label: string; href: string }[];
    table?: { headers: string[]; rows: string[][] };
}
export interface HelpGuide {
    slug: string;
    title: string;
    description: string;
    category: string;
    minutes: number;
    sections: HelpSection[];
    related: string[];
}
export const HELP_REVIEWED = "2026-11-18";
export const HELP_GUIDES: HelpGuide[] = [
    {
        slug: "erste-schritte", title: "Deine erste Rechnung", category: "Einstieg", minutes: 5,
        description: "Vom Einrichten der Firma bis zur geprüften Rechnung: ein kurzer Start ohne unnötige Zusatzfunktionen.",
        sections: [
            { id: "vorbereiten", title: "1. Das brauchst du zum Start", paragraphs: ["Halte deine Firmendaten, die Rechnungsadresse des Kunden, eine Leistungsbeschreibung, Preis, Leistungsdatum und Zahlungsziel bereit. Kläre, ob und mit welchem Steuersatz du Umsatzsteuer berechnest.", "Im Web meldest du dich mit deinem Rechly-Konto an. Die eigenständige Desktop-App richtest du auf deinem Rechner ein. Projekte, Terminbuchung und KI brauchst du für die erste Rechnung nicht."], links: [{label:"Web und Desktop vergleichen",href:"/hilfe/web-und-desktop"},{label:"Web-Konto anlegen",href:"/register"}] },
            { id: "firma", title: "2. Firma einrichten", steps: ["Öffne Einstellungen → Unternehmen und ergänze die geforderten Kontakt-, Adress- und Bankdaten. Zahlungsziel und Zahlungsbedingungen stehen unter Rechnungsdesign.", "Prüfe Steuernummer bzw. Umsatzsteuer-ID und die Kleinunternehmer-Einstellung. Aktiviere sie nur, wenn sie für dein Unternehmen zutrifft.", "Ein Logo (unter Rechnungsdesign) und erweiterte E-Rechnungsangaben sind optional. Speichere die Daten und öffne die Einstellungen erneut, um sie zu kontrollieren."], links: [{label:"Firmeneinstellungen öffnen",href:"/dashboard/settings"}] },
            { id: "kunde", title: "3. Kunden anlegen", steps: ["Öffne Kunden → Neuer Kunde. Wähle Firma oder Privatperson und trage die Rechnungsadresse ein.", "Erfasse bei Bedarf eine E-Mail-Adresse. Eine abweichende Lieferadresse legst du unter Erweiterte E-Rechnungsangaben → Lieferort hinzufügen an.", "Speichere den Kunden. Zusätzliche Kennungen wie GLN oder Leitweg-ID brauchst du nur, wenn der Empfänger sie verlangt."], links: [{label:"Kunden öffnen",href:"/dashboard/clients"}] },
            { id: "positionen", title: "4. Rechnung erstellen", steps: ["Öffne Neue Rechnung und wähle den Kunden aus.", "Füge eine freie Position oder ein gespeichertes Produkt hinzu. Beschreibe die Leistung, wähle Menge und Einheit und trage den Einzelpreis ein. In den Preisfeldern funktionieren 1,25 und 1.25.", "Prüfe den Umsatzsteuersatz jeder Position. Beispiel: 2 Stück zu 1,25 € netto ergeben 2,50 € netto; Umsatzsteuer kommt abhängig vom gewählten Satz hinzu.", "Kontrolliere Rechnungsnummer, Rechnungsdatum, Leistungsdatum bzw. Leistungszeitraum, Zahlungsziel und Summen. Erstelle die Rechnung erst nach dieser Prüfung."], links: [{label:"Neue Rechnung öffnen",href:"/dashboard/invoices/create"}] },
            { id: "versenden", title: "5. Prüfen, exportieren und übergeben", paragraphs: ["Öffne die Rechnung und ihre PDF-Vorschau. Prüfe Absender, Empfänger, Bankverbindung, Positionen, Steuern und Endbetrag. Lade das gewünschte Format herunter und übermittle es an den Kunden. Ein Statuswechsel allein versendet keine E-Mail.", "Benötigt der Empfänger eine E-Rechnung, wähle das passende XML- oder ZUGFeRD-Format. Ein gewöhnliches PDF ist keine strukturierte E-Rechnung. Bewahre die tatsächlich übermittelte Datei auf."], links: [{label:"Rechnungen im Alltag",href:"/hilfe/rechnungen-und-angebote"},{label:"E-Rechnung und Aufbewahrung",href:"/hilfe/e-rechnung-und-aufbewahrung"}] },
        ], related: ["fehlerbehebung", "datensicherung-und-umzug"],
    },
    {
        slug:"rechnungen-und-angebote", title:"Rechnungen, Angebote und Zahlungen", category:"Arbeitsalltag", minutes:6,
        description:"Produkte wiederverwenden, Angebote umwandeln, wiederkehrende Rechnungen vorbereiten und Zahlungen verfolgen.",
        sections:[
            {id:"stammdaten",title:"Produkte und Leistungen wiederverwenden",paragraphs:["Speichere wiederkehrende Leistungen unter Produkte & Leistungen mit Bezeichnung, Einzelpreis, Einheit und Steuersatz. Wähle sie beim Erstellen einer Rechnung oder eines Angebots aus. Prüfe die übernommenen Werte für den konkreten Auftrag.","Rechnungen lassen sich duplizieren oder als Vorlage speichern. Kontrolliere bei jeder Wiederverwendung Kunde, Nummer, Termine, Positionen und Zahlungsbedingungen. Eine Kopie ist ein neues Dokument."],links:[{label:"Produkte & Leistungen",href:"/dashboard/products"}]},
            {id:"angebote",title:"Vom Angebot zur Rechnung",steps:["Erstelle unter Angebote ein neues Angebot mit Kunde, Positionen, Gültigkeit und Zahlungsbedingungen.","Prüfe die Vorschau und übermittle das Angebot. Pflege den Status entsprechend der Rückmeldung des Kunden.","Nutze bei Annahme die Umwandlung in eine Rechnung. Kontrolliere die Rechnungsdaten vor der Ausgabe erneut; ein angenommenes Angebot ist noch keine Zahlung."],links:[{label:"Angebote öffnen",href:"/dashboard/offers"}]},
            {id:"nummern",title:"Rechnungsnummern und Leistungszeitraum",paragraphs:["Unter Einstellungen → Rechnungsdesign kannst du den Nummernkreis konfigurieren. Die nächste Nummer und ihre Vorschau helfen dir, an bestehende Rechnungen anzuschließen. Prüfe den Nummernkreis besonders nach einem Import; bereits vergebene Nummern dürfen nicht erneut verwendet werden.","Nutze das Leistungsdatum für einen einzelnen Leistungstag und einen Zeitraum von–bis für längere Leistungen. Bei unterschiedlichen Leistungen kannst du abweichende Daten je Position erfassen. Rechnungsdatum und Leistungsdatum sind nicht automatisch dasselbe."]},
            {id:"wiederkehrend",title:"Wiederkehrende Rechnungen im Web",steps:["Öffne Serienrechnungen (wiederkehrende Rechnungen) und lege eine Vorlage mit Kunde, Leistungen, Intervall und nächster Fälligkeit an.","Kontrolliere fällige Vorlagen in der Übersicht. Mit Jetzt generieren erstellst du die nächste Rechnung.","Prüfe die erzeugte Rechnung vor dem Versand. Verlasse dich ohne bestätigte Einrichtung nicht auf einen unbeaufsichtigten Versand oder Hintergrundlauf."],links:[{label:"Wiederkehrende Rechnungen",href:"/dashboard/recurring"}]},
            {id:"zahlungen",title:"Status, Teilen und Korrekturen",paragraphs:["Setze eine Rechnung erst auf Bezahlt, wenn du den tatsächlichen Zahlungseingang geprüft hast. Ein GiroCode vereinfacht die Überweisung, bestätigt aber keine Zahlung.","Im Web kannst du über „Zahlungslink kopieren“ einen öffentlichen Rechnungslink erzeugen und über „Öffentlichen Link deaktivieren“ wieder sperren. Jeder mit diesem Link kann die freigegebenen Rechnungsdaten sehen; teile ihn gezielt mit dem Empfänger.","Bearbeite einen Entwurf, solange du ihn noch prüfst. Sobald eine Rechnung versendet oder bezahlt ist, lässt Rechly sie nicht mehr löschen oder auf Entwurf zurücksetzen. Für Fehler erstellst du über „Storno / Korrektur“ einen Storno- oder Berichtigungsbeleg; der Status Storniert allein ersetzt diesen nicht."],links:[{label:"Zahlungen abgleichen",href:"/hilfe/ausgaben-und-bank"}]},
        ],related:["erste-schritte","e-rechnung-und-aufbewahrung","ki-assistenten-verbinden"],
    },
    {
        slug:"ausgaben-und-bank",title:"Ausgaben erfassen und Zahlungen abgleichen",category:"Arbeitsalltag",minutes:4,
        description:"Belege mit geprüften Beträgen erfassen und im Web Kontoauszüge per CSV mit Rechnungen abgleichen.",
        sections:[
            {id:"ausgaben",title:"Eine Ausgabe erfassen",steps:["Öffne Ausgaben und lege einen Beleg mit Lieferant, Datum, Bruttobetrag und passendem Steuersatz an.","Ergänze Beschreibung, Kategorie und Zahlungsart. Lade bei Bedarf den zugehörigen Beleg hoch.","Vergleiche Netto-, Steuer- und Bruttobetrag mit dem Original. Wenn KI oder OCR Werte vorschlägt, prüfe insbesondere Dezimalstellen, Datum und Steuersatz vor dem Speichern."],note:"Eine Ausgabenkategorie ist noch keine geprüfte steuerliche Kontierung. Behalte den Originalbeleg und stimme die steuerliche Behandlung bei Bedarf mit deiner Steuerberatung ab.",links:[{label:"Ausgaben öffnen",href:"/dashboard/expenses"}]},
            {id:"kontoauszug",title:"Kontoauszug im Web importieren",steps:["Exportiere die gewünschten Kontoumsätze als CSV aus deinem Onlinebanking.","Öffne Bankabgleich und wähle beim Import das passende angebotene Format, beispielsweise DKB, ING oder das generische CSV-Format.","Prüfe Datums- und Betragsformat sowie die importierten Umsätze. Importiere zunächst einen kleinen Zeitraum, bevor du größere Datenmengen übernimmst."],note:"Der CSV-Import benötigt keine Bank-Zugangsdaten. Eine direkte Live-Bankverbindung über FinTS oder einen Open-Banking-Anbieter ist damit nicht eingerichtet.",links:[{label:"Bankabgleich öffnen",href:"/dashboard/bank"}]},
            {id:"zuordnung",title:"Zahlungen richtig zuordnen",paragraphs:["Nutze den automatischen Abgleich als Unterstützung und kontrolliere die Zuordnung anhand von Rechnungsnummer, Betrag, Verwendungszweck und Kunde. Prüfe verbleibende Umsätze manuell.","Teilzahlungen, Sammelzahlungen, Gebühren oder Rückzahlungen können von der Rechnungssumme abweichen. Markiere eine Rechnung nicht allein deshalb als vollständig bezahlt, weil ein ähnlicher Umsatz gefunden wurde.","Berichte helfen beim Überblick. Ihre Summen ersetzen keine geprüfte EÜR, Umsatzsteuer-Voranmeldung oder Steuererklärung." ]},
        ],related:["rechnungen-und-angebote","datensicherung-und-umzug"],
    },
    {
        slug:"termine",title:"Online-Terminbuchung einrichten",category:"Arbeitsalltag",minutes:5,
        description:"Leistungen, Verfügbarkeit und Buchungshorizont einrichten und die Kundensicht mit freien Zeitfenstern prüfen.",
        sections:[
            {id:"leistungen",title:"Leistungen und Verfügbarkeit vorbereiten",steps:["Öffne den Bereich Buchungen & Zeiten. Lege unter Leistungen die buchbaren Angebote mit Dauer und gegebenenfalls Preis an.","Ordne die zuständigen Mitarbeitenden zu und trage deren Verfügbarkeit ein. Berücksichtige Pausen, Abwesenheiten und Puffer zwischen Terminen.","Prüfe Zeitzone und bestehende Buchungen. Freie Zeitfenster ergeben sich aus Leistung, Dauer, Verfügbarkeit, Puffern und bereits belegten Zeiten."],links:[{label:"Terminbereich öffnen",href:"/dashboard/termine/start"}]},
            {id:"regeln",title:"Wie viele Tage im Voraus dürfen Kunden buchen?",paragraphs:["Unter den Buchungseinstellungen legt „Buchbar im Voraus (Tage)“ fest, wie weit im Voraus ein Termin gebucht werden kann. Du kannst beispielsweise 7, 10 oder 30 Tage einstellen. Das ist eine rollierende Grenze, die sich mit dem aktuellen Datum verschiebt.","„Mindestvorlauf“ bestimmt zusätzlich, wie kurzfristig ein Termin beginnen darf. Beispiel: Mit 1 Tag Mindestvorlauf und 30 Tagen im Voraus sind sehr kurzfristige Termine ausgeschlossen, auch wenn im Kalender noch Platz wäre."],links:[{label:"Buchungseinstellungen öffnen",href:"/dashboard/termine/einstellungen"}]},
            {id:"kundensicht",title:"Öffentliche Buchungsseite testen",steps:["Aktiviere die öffentliche Buchungsseite, wenn Leistungen, Verfügbarkeit und Regeln fertig sind. Kopiere den angezeigten Buchungslink.","Öffne den Link in einem privaten Browserfenster. Wähle eine Leistung und kontrolliere, ob die erwarteten freien Zeitfenster sichtbar sind.","Buche einen Testtermin mit deinen eigenen Kontaktdaten. Prüfe den Termin im Verwaltungsbereich und die tatsächlich eingegangene Bestätigung. Entferne oder storniere den Testtermin anschließend.","Veröffentliche den Link erst nach diesem Test auf deiner Website oder in deiner Signatur."],note:"Die öffentliche Buchungsseite braucht einen erreichbaren Webserver. Der lokale Kalender einer offline laufenden Desktop-App macht für sich allein keine Termine im Internet buchbar."},
            {id:"keine-slots",title:"Warum werden keine freien Zeiten angezeigt?",bullets:["Die Leistung und die zugeordneten Mitarbeitenden müssen buchbar sein.","Die Verfügbarkeit muss für den gewählten Tag gelten; Urlaub, Pausen und bestehende Termine können Zeiten belegen.","Die gesamte Dauer einschließlich Puffer muss in das freie Zeitfenster passen.","Vorlauf, Buchungshorizont und Zeitzone müssen zum erwarteten Termin passen."],paragraphs:["Fehlt der Terminbereich vollständig, kann das Modul in deiner Installation deaktiviert sein. Kontaktiere dann den Betreiber deiner Installation."]},
        ],related:["web-und-desktop","fehlerbehebung"],
    },
    {
        slug:"projekte-und-zeiten",title:"Projekte, Aufgaben und Zeiterfassung",category:"Arbeitsalltag",minutes:4,
        description:"Optionale Projektarbeit organisieren, Zeiten erfassen und daraus einen kontrollierten Rechnungsentwurf erstellen.",
        sections:[
            {id:"projekt",title:"Ein Projekt anlegen",paragraphs:["Öffne Projekte & Aufgaben. Lege ein Projekt an und verknüpfe es bei Bedarf mit einem Kunden, Budget und Fälligkeitsdatum. Ergänze Aufgaben und pflege deren Bearbeitungsstatus.","Verantwortliche in Aufgaben dienen der Zuordnung. Ein eingetragener Name ist keine automatische Einladung oder Zugriffsfreigabe für eine andere Person."],links:[{label:"Projekte & Aufgaben öffnen",href:"/dashboard/workspace"}]},
            {id:"zeiten",title:"Zeit erfassen",steps:["Öffne Zeiterfassung, wähle das Projekt und beschreibe die Tätigkeit.","Erfasse die Dauer manuell oder starte einen Timer. Prüfe beim Stoppen Datum und tatsächliche Arbeitsdauer.","Trage den Stundensatz ein und markiere, ob die Zeit abrechenbar ist. Ein interner Kostensatz ist optional und dient deiner eigenen Kalkulation.","Prüfe die gespeicherten Einträge, bevor du sie zur Abrechnung auswählst."],links:[{label:"Zeiterfassung öffnen",href:"/dashboard/workspace/time"}]},
            {id:"abrechnung",title:"Zeiten abrechnen und Projektzahlen verstehen",paragraphs:["Wähle abrechenbare Einträge eines Projekts aus und erstelle einen Rechnungsentwurf. Kontrolliere Kunde, Dauer, Preise und Umsatzsteuer vor der Ausgabe. Bereits abgerechnete Einträge werden gegen eine erneute Abrechnung geschützt.","Projektberichte unterscheiden unter anderem erfasste Arbeit, interne Kosten, Ausgaben und Rechnungen. Ein geschätzter Deckungsbeitrag ist eine Orientierung für dein Projekt und kein steuerlicher Gewinnnachweis.","Diese Bereiche sind optional. Wenn sie in deiner Installation fehlen, kannst du weiterhin gewöhnliche Rechnungen erstellen."],links:[{label:"Projektberichte öffnen",href:"/dashboard/workspace/reports"}]},
        ],related:["rechnungen-und-angebote","datensicherung-und-umzug"],
    },
    {
        slug:"web-und-desktop",title:"Web oder Desktop: Was passt zu dir?",category:"Daten & Versionen",minutes:4,
        description:"Speicherort, Internetverbindung, Funktionsunterschiede und Updates verständlich vergleichen.",
        sections:[
            {id:"vergleich",title:"Die wichtigsten Unterschiede",table:{headers:["Bereich","Web-Version","Eigenständige Desktop-App"],rows:[
                ["Start","Im Browser anmelden; kein Programm installieren.","Auf Windows oder macOS installieren und lokal einrichten."],
                ["Daten","Im Backend der verwendeten Rechly-Installation gespeichert.","Geschäftsdaten in einer lokalen SQLite-Datenbank auf deinem Gerät."],
                ["Internet","Für Anmeldung, Laden und Speichern im gehosteten Betrieb erforderlich.","Kernfunktionen wie Kunden, Rechnungen und lokale Exporte funktionieren offline."],
                ["Arbeitsweise","Rechnungen, Angebote und weitere Module im Browser.","Rechnungen, Angebote, Projekte und lokale Werkzeuge in einer eigenen Oberfläche."],
                ["Öffentliche Termine","Buchungsseite mit verfügbaren Zeitfenstern, wenn eingerichtet.","Lokaler Kalender; keine öffentlich erreichbare Buchungsseite allein durch die Installation."],
                ["Aktualisierung","Der Betreiber aktualisiert die Website.","Installierte Version prüfen und veröffentlichte Updates installieren."],
                ["Abgleich","Kein automatischer Abgleich mit der eigenständigen Desktop-App.","Datenübernahme über unterstützte Exporte und Importvorschau."],
            ]}},
            {id:"versionsstand",title:"Nicht jede Änderung ist sofort in beiden Versionen",paragraphs:["Web und Desktop werden getrennt ausgeliefert. Beschriftungen und einzelne Funktionen können abweichen. Ein neuer Eintrag im Quellcode ist noch kein veröffentlichtes Desktop-Update.","Prüfe in der Desktop-App die installierte Version und die Hinweise zur verfügbaren Veröffentlichung. Sichere deine Daten vor einem Update. Wenn du die Web-App selbst betreibst, hängen Funktionen auch von den aktivierten Modulen und dem Stand deiner Installation ab."],links:[{label:"Desktop-Downloads",href:"/desktop"},{label:"Fehlende Funktionen und Updates",href:"/hilfe/fehlerbehebung#versionen"}]},
            {id:"ki",title:"KI ist optional",paragraphs:["Die normale Rechnungserstellung benötigt keine KI. Falls du KI verwenden möchtest, kannst du je nach Version einen unterstützten Anbieter oder Ollama konfigurieren.","Zusätzlich kann die Web-Version per MCP mit ChatGPT, Claude, Grok, Gemini und anderen kompatiblen Assistenten verbunden werden. Dann kommt die Intelligenz aus deinem dortigen Konto, während Rechly geprüfte Werkzeuge, Berechtigungen und deine Datenhoheit bereitstellt. Die Desktop-App bleibt dafür nicht erforderlich und wird nicht aus der Cloud angesprochen.","Ein Cloud-KI-Anbieter erhält die für die Anfrage übermittelten Inhalte. Prüfe die Einstellungen, bevor du Kundendaten verwendest. Eine eigene API-Konfiguration kann Kosten beim Anbieter verursachen.","Ollama muss auf einem für die jeweilige Rechly-Installation erreichbaren Rechner laufen und ein passendes Modell bereitstellen. Die gehostete Website erreicht deinen eigenen Rechner nicht automatisch über localhost. In der Desktop-App laufen Rechly und ein lokal eingerichtetes Ollama auf demselben Gerät."],links:[{label:"Rechly mit KI-Assistenten verbinden",href:"/hilfe/ki-assistenten-verbinden"}]},
            {id:"offline-hilfe",title:"Diese Anleitung offline lesen",paragraphs:["Öffne das gesamte Handbuch und wähle Drucken / als PDF speichern. Speichere die PDF auf deinem Rechner. Die Anleitung bleibt dann ohne Internet lesbar; Links zur Website benötigen weiterhin eine Verbindung."],links:[{label:"Gesamtes Handbuch öffnen",href:"/hilfe/handbuch"}]},
        ],related:["datensicherung-und-umzug","erste-schritte"],
    },
    {
        slug:"datensicherung-und-umzug",title:"Daten sichern und zu Rechly umziehen",category:"Daten & Versionen",minutes:6,
        description:"Die passende Sicherung wählen, Daten aus anderen Programmen prüfen und einen Umzug kontrolliert durchführen.",
        sections:[
            {id:"export",title:"Web-Daten exportieren",steps:["Öffne Daten-Umzug & Import und lade das angebotene Rechly-Backup als JSON herunter.","Prüfe die enthaltenen Datenarten und Anzahlen. Der Buchhaltungs-Export umfasst Firmendaten, Kunden, Produkte, Rechnungen, Angebote und Ausgaben; er ist kein vollständiges Abbild aller Module.","Sichere wichtige Rechnungsdateien, Originalbelege und weitere benötigte Daten zusätzlich. Projekt- und Kalenderdaten können eigene Exportfunktionen haben.","Bewahre die Dateien geschützt auf einem separaten Speicherort auf. Die JSON-Datei ist lesbar und nicht passwortverschlüsselt."],note:"Kontrolliere besonders bei großen Beständen die Vollständigkeit. Der Web-Export liest derzeit höchstens 5.000 Einträge je Hauptdatenart. Bei größeren Beständen brauchst du eine abgestimmte Sicherung durch den Betreiber. Auch unterhalb dieser Grenze ersetzt der JSON-Export keine Prüfung von Anhängen und erweiterten Feldern.",links:[{label:"Daten-Umzug & Import öffnen",href:"/dashboard/migration"}]},
            {id:"desktop-backup",title:"Desktop: verschlüsselte Sicherung",steps:["Öffne Einstellungen → Lokale Daten & Sicherungen und erstelle eine verschlüsselte Sicherung.","Wähle ein sicheres Passwort mit mindestens 12 Zeichen und bewahre es getrennt in einem Passwortmanager auf. Ohne dieses Passwort lässt sich die Sicherung nicht wiederherstellen.","Speichere eine Kopie auf einem anderen Laufwerk. Prüfe die Wiederherstellungs-Vorschau, bevor du dich auf die Sicherung verlässt.","Vor einer Wiederherstellung: sichere den aktuellen Stand. Lies die Vorschau und die Warnung zum Ersetzen der vorhandenen Daten sorgfältig."],paragraphs:["Die lokale Geschäftsdatenbank selbst ist nicht verschlüsselt. Nutze Geräteschutz wie FileVault oder BitLocker. Cloud-API-Schlüssel sind nicht Bestandteil der portablen Sicherung."]},
            {id:"umzug",title:"Aus sevdesk, Lexware Office oder einem anderen Programm umziehen",steps:["Exportiere die benötigten Daten im bisherigen Programm. Welche CSV-, Beleg- oder E-Rechnungsdateien verfügbar sind, hängt vom Anbieter und deinem Tarif ab.","Öffne den Import-Assistenten in Rechly und wähle die passende Quelle und Datenart. Lade zunächst eine kleine Beispieldatei hoch.","Ordne die Spalten zu und prüfe die Vorschau: Umlaute, Adressen, Dezimalkomma, Steuerbeträge, Daten und Rechnungsnummern müssen stimmen.","Importiere die geprüften Daten. Vergleiche anschließend Anzahlen, Stichproben und Summen mit der Quelle.","Behalte Originalexporte und den Zugang zur bisherigen Ablage, bis du die Übernahme und Aufbewahrung geprüft hast. Ein Import übernimmt nicht automatisch alle Anhänge, Historien oder Spezialfelder." ]},
            {id:"wechsel",title:"Zwischen Web und Desktop wechseln",paragraphs:["Verwende für den Austausch das vom Import-Assistenten unterstützte Rechly-JSON-Format. Die verschlüsselte Desktop-Sicherung und der JSON-Austauschexport sind unterschiedliche Formate.","Prüfe vor dem endgültigen Wechsel insbesondere Lieferadressen, E-Rechnungskennungen, Nummernkreis, Belegdateien und Zahlungsstände. Ein Daten-Umzug ist kein laufender Zwei-Wege-Abgleich; paralleles Weiterarbeiten in beiden Versionen kann zu unterschiedlichen Ständen führen.","Der separate Workspace-JSON-Export wird nicht über den Buchhaltungs-Import wiederhergestellt. Sichere ihn als zusätzliche Kopie, ohne eine vollständige Wiederherstellung aller Module zu unterstellen."]},
        ],related:["web-und-desktop","e-rechnung-und-aufbewahrung"],
    },
    {
        slug:"fehlerbehebung",title:"Häufige Probleme lösen",category:"Hilfe bei Fehlern",minutes:5,
        description:"Speichern, Lieferadressen, Dezimalpreise, Anmeldung und fehlende Funktionen: konkrete nächste Schritte.",
        sections:[
            {id:"speichern",title:"„Fehler beim Speichern“",steps:["Lass das Formular zunächst offen und lies die vollständige Fehlermeldung. Kopiere wichtige, noch nicht gespeicherte Eingaben, bevor du die Seite neu lädst.","Prüfe markierte Pflichtfelder, Textlängen und ungültige Werte. Bei Lieferorten gehören Name, Straße, PLZ, Ort und ein zweistelliges Länderkürzel wie DE dazu.","Prüfe die Internetverbindung der Web-Version. Bei einer abgelaufenen Sitzung melde dich erneut an, nachdem du ungespeicherte Eingaben gesichert hast.","Versuche erneut zu speichern. Prüfe nach der Erfolgsmeldung durch erneutes Öffnen, ob die Änderung tatsächlich gespeichert wurde."]},
            {id:"lieferadresse",title:"„Unknown attribute: eInvoiceData“ bei Lieferadressen",paragraphs:["Diese Meldung weist auf ein fehlendes Datenbankfeld in der Web-Installation hin. Sie bedeutet nicht, dass deine Lieferadresse falsch geschrieben ist.","Die aktuelle Anwendung kann das fehlende Feld bei entsprechender Serverberechtigung ergänzen und den Speichervorgang wiederholen. Falls die Meldung bleibt oder Lieferadressen weiterhin nicht gespeichert werden können, muss der Betreiber die Datenbankeinrichtung prüfen.","Lösche eine benötigte Lieferadresse nicht als vermeintliche Lösung. Behalte deine Eingaben und sende dem Support die vollständige Fehlermeldung." ]},
            {id:"preise",title:"Ein Preis wie 1,25 € lässt sich nicht eingeben",paragraphs:["In den aktuellen Produkt- und Rechnungs-Preisfeldern werden sowohl 1,25 als auch 1.25 akzeptiert. Trage zum Test nur die Zahl ein und verlasse das Feld. Prüfe anschließend den angezeigten Wert und die Gesamtsumme.","Wenn daraus 125 wird oder nur ganze Beträge bleiben, prüfe den Versionsstand. Im Web lade die Seite nach Sicherung offener Eingaben neu. Auf dem Desktop benötigst du eine Veröffentlichung mit der Dezimalpreis-Korrektur. Melde, in welchem konkreten Feld das Problem auftritt." ]},
            {id:"anmelden",title:"Anmeldung oder Passwort funktioniert nicht",paragraphs:["Prüfe E-Mail-Adresse und Tastatureingabe. Nutze im Web Passwort vergessen und folge der E-Mail zur Wiederherstellung; prüfe auch den Spam-Ordner. Gib dein Passwort oder einen Wiederherstellungslink niemals an den Support weiter.","Die eigenständige Desktop-App verwendet für die lokale Arbeit kein Web-Konto. Das Passwort einer verschlüsselten Desktop-Sicherung ist davon unabhängig und lässt sich nicht über die Web-Passwortfunktion zurücksetzen."],links:[{label:"Web-Passwort zurücksetzen",href:"/forgot-password"}]},
            {id:"versionen",title:"Eine Funktion oder ein Update fehlt",paragraphs:["Vergleiche zuerst Web und Desktop sowie die installierte Desktop-Version. Updates der Website aktualisieren eine bereits installierte Desktop-App nicht automatisch. Verwende die angebotene Updatefunktion bzw. die aktuelle offizielle Veröffentlichung und sichere vorher deine Daten.","Bei selbst betriebenen Installationen kann ein Modul deaktiviert oder die Datenbankeinrichtung unvollständig sein. Kontaktiere den Betreiber, statt zusätzliche Pflichtdaten in beliebige Felder einzutragen."],links:[{label:"Web und Desktop vergleichen",href:"/hilfe/web-und-desktop"},{label:"Desktop-Downloads",href:"/desktop"}]},
            {id:"ki-verbindung",title:"KI-Assistent findet Rechly nicht oder darf nicht schreiben",steps:["Prüfe in KI & MCP, ob deine Installation die MCP-Adresse anzeigt und ob die App beziehungsweise das Token dort noch aktiv ist.","Entferne eine alte Verbindung sowohl im Assistenten als auch in Rechly und verbinde erneut. Alte Autorisierungslinks nicht wiederverwenden.","Wenn Lesen funktioniert, aber Erstellen oder Statuswechsel abgelehnt wird, fehlt voraussichtlich das Schreibrecht. Erlaube die Verbindung mit Schreiben neu oder erstelle ein entsprechend berechtigtes Token.","Prüfe das verbundene Konto mit einer reinen Lesefrage, bevor du Änderungen erlaubst."],links:[{label:"Ausführliche MCP-Anleitung und Fehlertabelle",href:"/hilfe/ki-assistenten-verbinden#fehlerbehebung"}]},{id:"support",title:"So kann der Support dir helfen",bullets:["Beschreibe die letzten Schritte, das betroffene Feld und was du erwartet hast.","Nenne Web oder Desktop, Browser bzw. Betriebssystem und die Desktop-Version, falls bekannt.","Füge die vollständige Meldung, die ungefähre Uhrzeit mit Zeitzone und einen Screenshot hinzu.","Schwärze Kundendaten, Bankdaten und andere vertrauliche Angaben. Sende keine Passwörter, API-Schlüssel oder vollständigen Backups per E-Mail."],links:[{label:"Support: admin@rechly.de",href:"mailto:admin@rechly.de"}]},
        ],related:["erste-schritte","termine"],
    },
    {
        slug:"e-rechnung-und-aufbewahrung",title:"E-Rechnung, Prüfung und Aufbewahrung",category:"Daten & Versionen",minutes:5,
        description:"PDF, XRechnung und ZUGFeRD unterscheiden und wissen, welche Prüfungen und Aufbewahrungsschritte bei dir bleiben.",
        sections:[
            {id:"formate",title:"Welches Format braucht der Empfänger?",table:{headers:["Format","Was es enthält","Vor dem Versand"],rows:[
                ["Gewöhnliches PDF","Eine visuelle Darstellung der Rechnung.","Prüfen, ob der Empfänger dieses Format akzeptiert; es enthält nicht automatisch strukturierte Rechnungsdaten."],
                ["XRechnung","Strukturierte Rechnungsdaten als XML; der Export nutzt CII.","Pflichtangaben und Empfängervorgaben prüfen, besonders bei öffentlichen Auftraggebern."],
                ["ZUGFeRD / Factur-X","Ein PDF mit eingebetteten strukturierten XML-Daten.","Sichtbare Rechnung und eingebettete Daten müssen zusammenpassen; das richtige Exportformat wählen."],
            ]}},
            {id:"kennungen",title:"Kennungen und Lieferorte richtig verwenden",paragraphs:["Eine Leitweg-ID dient der Zuordnung bei bestimmten Empfängern, insbesondere öffentlichen Auftraggebern. Erfrage sie und weitere Übermittlungsvorgaben beim Empfänger.","Unter Erweiterte E-Rechnungsangaben kannst du zusätzliche Kennungen und Lieferorte erfassen. GLN verwendet das Schema 0088 und eine 13-stellige Kennung mit Prüfziffer. Eine Leitweg-ID und eine GLN sind unterschiedliche Angaben.","Wähle eine abweichende Lieferadresse bei der Rechnung ausdrücklich aus, wenn sie benötigt wird. Eine beim Kunden gespeicherte Liste von Lieferorten legt nicht automatisch den Ort für jede Rechnung fest."]},
            {id:"pruefen",title:"Eine konkrete Rechnung prüfen",steps:["Vergleiche Firmendaten, Empfänger, Positionen, Steuerbehandlung, Beträge und Zahlungsdaten mit dem Auftrag.","Exportiere das vom Empfänger verlangte Format. Verwende für die Prüfung genau diese Datei.","Prüfe XML- und Geschäftsregeln mit einem zum Format passenden Validator. Bei XRechnung gehört dazu die passende KoSIT-Konfiguration; bei ZUGFeRD auch die Prüfung des PDF-Containers und eingebetteten XML.","Löse gemeldete Fehler und prüfe die neu erzeugte Datei erneut. Ein bestandener technischer Test ersetzt nicht die Prüfung, ob Leistung und steuerliche Behandlung sachlich richtig sind."],paragraphs:["Rechly hat dokumentierte Validierungstests für ausgewählte Testrechnungen. Daraus folgt keine pauschale Gültigkeitsgarantie für jede Eingabe, jede Exportvariante oder jede Empfängervorgabe."],links:[{label:"E-Rechnungs-Viewer öffnen",href:"/tools/e-rechnung-viewer"}]},
            {id:"aufbewahren",title:"Originale, Korrekturen und Verantwortlichkeiten",paragraphs:["Bewahre die ausgegebene Originaldatei, zugehörige Belege und erforderliche Nachweise so auf, dass sie innerhalb der geltenden Fristen lesbar und nachvollziehbar bleiben. Bei strukturierten E-Rechnungen reicht ein Ausdruck oder Screenshot nicht als Ersatz für die elektronischen Originaldaten.","Eine Datensicherung schützt vor Verlust, ist aber für sich allein kein unveränderbares Archiv. Auch ein PDF/A-Export oder eine fortlaufende Nummer allein beweist keine GoBD-Konformität des gesamten Arbeitsablaufs.","Rechly wird hier nicht als unabhängig zertifiziertes GoBD-Archiv oder vollständiger Ersatz für steuerliche Beratung beschrieben. Kläre Aufbewahrungsfristen, Berichtigungen, Verfahrensdokumentation und dein Archivierungskonzept passend zu deinem Unternehmen.","Ein DATEV-Export ist eine Dateiübergabe. Eine direkte DATEV-Dienstanbindung oder ELSTER-Übermittlung ist dadurch nicht eingerichtet."],links:[{label:"Sicherungen richtig erstellen",href:"/hilfe/datensicherung-und-umzug"}]},
        ],related:["rechnungen-und-angebote","fehlerbehebung"],
    },
    {
        slug: "ki-assistenten-verbinden",
        title: "Rechly mit ChatGPT, Claude, Grok & Gemini steuern",
        category: "KI & Integrationen",
        minutes: 14,
        description: "Rechly per Chat bedienen: sicher verbinden, Berechtigungen verstehen, Aufgaben delegieren, PDFs abrufen, Verbindungen verwalten und Fehler systematisch lösen.",
        sections: [
            {
                id: "ueberblick",
                title: "1. Was die KI-Verbindung ist – und was nicht",
                paragraphs: [
                    "Rechly stellt über das Model Context Protocol (MCP) eine geschützte Werkzeug-Schnittstelle bereit. ChatGPT, Claude, Grok, Gemini und andere kompatible KI-Assistenten können damit ausgewählte Rechly-Funktionen in deinem Konto aufrufen, zum Beispiel offene Rechnungen abfragen, einen Kunden anlegen, einen Rechnungsentwurf erstellen oder eine PDF bereitstellen.",
                    "Die Intelligenz bleibt beim gewählten KI-Anbieter. Rechly liefert keine eigene Chat-KI an dieser Stelle, sondern prüft bei jedem Aufruf deine Anmeldung, die freigegebenen Rechte und die Geschäftsregeln. Der Assistent kann nur die ausdrücklich bereitgestellten MCP-Werkzeuge nutzen; er erhält keinen allgemeinen Datenbank- oder Serverzugriff.",
                    "Eine Frage wie „Welche Kunden schulden mir seit mehr als 30 Tagen Geld?“ besteht deshalb aus mehreren Schritten: Die KI liest Rechnungen über das Werkzeug, sortiert und erklärt das Ergebnis im Chat. Eine Anweisung wie „Erstelle einen Entwurf“ schreibt dagegen echte Daten in dein Rechly-Konto. Prüfe schreibende Ergebnisse deshalb wie eine Eingabe, die eine andere Person für dich vorbereitet hat.",
                ],
                bullets: [
                    "Für Fragen, Auswertungen, Vorbereitungen und wiederkehrende Routineaufgaben geeignet.",
                    "Nicht als Ersatz für die fachliche Prüfung von Rechnungen, Steuerbehandlung oder rechtlichen Entscheidungen gedacht.",
                    "Nur für die Web-Version beziehungsweise eine erreichbare selbst gehostete Web-Installation verfügbar, nicht für die eigenständige Offline-Desktop-App.",
                    "Zugriff ist jederzeit in Rechly widerrufbar; bereits erstellte Entwürfe und Datensätze bleiben dann bestehen und müssen bei Bedarf in Rechly geprüft oder angepasst werden.",
                ],
                links: [
                    { label: "KI & MCP öffnen", href: "/dashboard/ai?tab=connections" },
                    { label: "Exakte Prompts für jede MCP-Aktion", href: "/hilfe/mcp-prompt-bibliothek" },
                    { label: "MCP-Produktseite", href: "/mcp" },
                    { label: "Web und Desktop vergleichen", href: "/hilfe/web-und-desktop#ki" },
                ],
            },
            {
                id: "voraussetzungen",
                title: "2. Voraussetzungen und unterstützte Assistenten",
                paragraphs: [
                    "Du brauchst ein Rechly-Konto auf einer Installation, auf der die KI-Verbindung aktiviert wurde. Öffne in der Seitenleiste KI & MCP und prüfe, ob der Reiter „KI-Assistenten verbinden (MCP)“ sichtbar ist. Dort steht auch die MCP-Adresse deiner Installation. Für die öffentliche Rechly-Website lautet sie https://rechly.de/api/mcp.",
                    "Die Menünamen und Verfügbarkeiten der Anbieter ändern sich laufend und können von Kontoart, Tarif, Land, Sprache und Administratoreinstellungen abhängen. Wenn eine Schaltfläche bei dir anders heißt oder fehlt, liegt das nicht automatisch an Rechly. Prüfe zuerst die Voraussetzungen des jeweiligen Anbieters und versuche es danach erneut.",
                ],
                table: {
                    headers: ["Assistent", "Einstieg", "Besonderheiten"],
                    rows: [
                        ["ChatGPT", "Plugin-Verzeichnis oder benutzerdefinierter MCP-/Connector-Eintrag", "Rechly kann als Plugin erscheinen; alternativ wird die MCP-Adresse manuell eingetragen. Anmeldung per OAuth wird bevorzugt."],
                        ["Claude", "Customize → Connectors → Add custom connector", "Name und MCP-URL eintragen, danach über Rechly anmelden. Persönliche Zugriffs-Token können je nach Oberfläche als Header genutzt werden."],
                        ["Grok", "grok.com/connectors → New Connector → Custom", "MCP-URL eintragen und die Verbindung über die Rechly-Anmeldung bestätigen."],
                        ["Gemini", "Gemini Web-App: Einstellungen → Connected Apps → Custom apps", "Google begrenzt benutzerdefinierte Apps derzeit unter anderem auf persönliche Google-Konten, eingeschaltete Gemini-History, Englisch und Nutzerinnen und Nutzer ab 18 Jahren in den USA. Die Verbindung wird am Computer eingerichtet."],
                        ["Andere MCP-Clients", "Remote-MCP beziehungsweise Streamable HTTP konfigurieren", "Der Client muss OAuth 2.1 mit PKCE oder einen Authorization-Header für persönliche Token unterstützen."],
                    ],
                },
                note: "Die Desktop-App arbeitet bewusst offline und besitzt keine öffentliche MCP-Adresse. Cloud-Assistenten können daher nicht auf ihren lokalen Datenbestand zugreifen. Nutze für die Verbindung die Web-Version oder eine von dir beziehungsweise deinem Betreiber erreichbar gemachte Web-Installation.",
                links: [
                    { label: "Einstellungen öffnen", href: "/dashboard/settings" },
                    { label: "Offizielle Google-Hilfe zu Gemini Custom Apps", href: "https://support.google.com/gemini/answer/17209137" },
                ],
            },
            {
                id: "verbinden-allgemein",
                title: "3. Verbindung herstellen: der sichere Standardweg",
                paragraphs: [
                    "Empfohlen wird die Anmeldung über OAuth. Rechly erhält dabei niemals dein ChatGPT-, Claude-, Google- oder xAI-Passwort, und der KI-Anbieter erhält niemals dein Rechly-Passwort. Stattdessen bestätigst du auf rechly.de, dass eine bestimmte App in deinem Namen ausgewählte Werkzeuge verwenden darf.",
                    "Achte vor jeder Bestätigung auf drei Dinge: Die Adresszeile muss wirklich deine Rechly-Installation zeigen, der Name der anfragenden App muss plausibel sein, und die angeforderten Berechtigungen müssen zu deiner Absicht passen. Brich den Vorgang ab, wenn eine unbekannte App unerwartet Schreibrechte verlangt.",
                ],
                steps: [
                    "Öffne in Rechly KI & MCP und kopiere die dort angezeigte MCP-Adresse. Für rechly.de lautet sie https://rechly.de/api/mcp.",
                    "Füge diese Adresse beim gewünschten Assistenten als eigenen MCP-Server oder Connector hinzu. Die nächsten Abschnitte beschreiben die Wege für ChatGPT, Claude, Grok und Gemini.",
                    "Wähle Verbinden beziehungsweise Connect. Dein Browser öffnet Rechly.",
                    "Melde dich nur an, wenn die Domain stimmt. Prüfe Konto, App-Namen und die aufgeführten Rechte.",
                    "Wähle Erlauben, wenn alles stimmt. Der Browser kehrt danach zum Assistenten zurück.",
                    "Teste die Verbindung mit einer harmlosen Lesefrage, zum Beispiel: „Welches Rechly-Konto ist verbunden und wie viele Rechnungen sind offen?“",
                    "Öffne zur Kontrolle Rechly → KI & MCP. Die neue App sollte dort sichtbar sein und sich widerrufen lassen.",
                ],
                note: "Gib einem Assistenten niemals dein Rechly-Passwort im Chat. Die Passwortabfrage gehört ausschließlich auf die Rechly-Anmeldeseite im Browser. Auch ein persönliches MCP-Token gehört nur in das dafür vorgesehene Header- oder Tokenfeld der Connector-Einstellungen, nicht in eine Chatnachricht.",
            },
            {
                id: "chatgpt",
                title: "4. Mit ChatGPT verbinden",
                paragraphs: [
                    "In ChatGPT gibt es zwei Wege, die zum selben Rechly-Anschluss führen: die Installation des veröffentlichten Rechly-Plugins aus dem Plugin-Verzeichnis, sofern für dein Konto beziehungsweise deinen Workspace verfügbar, oder das manuelle Hinzufügen eines eigenen MCP-Servers. Der manuelle Weg wird in manchen ChatGPT-Versionen als Custom MCP, Custom Connector oder Entwicklermodus bezeichnet; Arbeitsbereichs-Administratoren können diese Funktion einschränken.",
                ],
                steps: [
                    "Öffne die Rechly-App in ChatGPT (Link unten) und installiere sie. Falls sie für dein Konto oder deinen Workspace nicht angeboten wird oder du eine eigene Rechly-Installation nutzt, folge den nächsten Schritten für eine manuelle Verbindung.",
                    "Öffne in ChatGPT die Connector- beziehungsweise Plugin-Einstellungen und wähle die Option, einen eigenen MCP-Server hinzuzufügen.",
                    "Trage als Namen „Rechly“ und als Server-URL https://rechly.de/api/mcp ein. Bei einer eigenen Rechly-Installation ersetzt du rechly.de durch deren öffentliche Domain.",
                    "Wähle OAuth beziehungsweise Anmelden, falls ChatGPT danach fragt. Erfinde keinen API-Schlüssel für diese Verbindung.",
                    "Melde dich im geöffneten Rechly-Fenster an, prüfe Name und Berechtigungen und bestätige mit Erlauben.",
                    "Beginne einen neuen Chat, wähle Rechly gegebenenfalls ausdrücklich aus und frage: „Welches Rechly-Konto ist verbunden?“ Die Antwort muss dein Konto benennen, sonst wurde möglicherweise ein anderes Konto verbunden.",
                ],
                bullets: [
                    "Wähle zu Beginn nur Lesezugriff, wenn ChatGPT eine Auswahl anbietet und du die Verbindung erst kennenlernen willst.",
                    "Schreibzugriff wird für das Anlegen von Kunden, Produkten, Entwürfen und Ausgaben sowie für Statusänderungen benötigt.",
                    "Wenn ChatGPT nach einer Aktualisierung alte Werkzeuge anzeigt, trenne die Verbindung in ChatGPT und verbinde sie neu. Trenne sie zusätzlich in Rechly, wenn der alte Zugriff vollständig enden soll.",
                ],
                links: [{ label: "Rechly-App in ChatGPT öffnen", href: CHATGPT_APP_URL }],
            },
            {
                id: "claude",
                title: "5. Mit Claude verbinden",
                steps: [
                    "Am einfachsten öffnest du den Rechly-Connector im Connector-Verzeichnis von Claude (Link unten) und fügst ihn hinzu; danach geht es mit der Anmeldung bei Rechly weiter. Nutzt du eine eigene Rechly-Installation oder wird dir der Eintrag nicht angeboten, folge den nächsten Schritten für einen eigenen Connector.",
                    "Öffne Claude und gehe zu Customize → Connectors.",
                    "Wähle Add custom connector beziehungsweise die Schaltfläche zum Hinzufügen eines eigenen Connectors.",
                    "Trage „Rechly“ als Namen und https://rechly.de/api/mcp als Remote-MCP-URL ein. Bei einer eigenen Installation verwendest du deren öffentliche MCP-Adresse aus den Rechly-Einstellungen.",
                    "Speichere den Connector und wähle Connect. Melde dich auf der Rechly-Seite an und bestätige die angezeigten Berechtigungen mit Erlauben.",
                    "Stelle in einem neuen Chat eine Testfrage wie „Welche Rechnungen sind in Rechly noch offen?“ Wenn Claude die Werkzeuge nicht automatisch wählt, erwähne Rechly ausdrücklich oder wähle den Connector im Chat aus, sofern deine Claude-Oberfläche dies anbietet.",
                ],
                paragraphs: [
                    "Manche Claude-Tarife begrenzen die Zahl benutzerdefinierter Connectoren. In Team- oder Enterprise-Arbeitsbereichen muss ein Eigentümer einen Connector gegebenenfalls zuerst für die Organisation hinzufügen; einzelne Mitglieder verbinden danach ihr eigenes Rechly-Konto.",
                    "Falls deine Claude-Oberfläche statt OAuth einen Request-Header anbietet, kannst du alternativ ein persönliches Token verwenden. Die Einrichtung und die Risiken dieser Variante beschreibt der Abschnitt „Zugriffsarten“ weiter unten.",
                ],
                links: [{ label: "Rechly-Connector in Claude öffnen", href: CLAUDE_CONNECTOR_URL }],
            },
            {
                id: "grok-gemini",
                title: "6. Mit Grok oder Gemini verbinden",
                steps: [
                    "Grok am Computer öffnen und zu den Connectors wechseln: grok.com/connectors.",
                    "New Connector und dann Custom auswählen. Als MCP-Server-URL https://rechly.de/api/mcp eintragen und der Anmeldung bei Rechly folgen.",
                    "Gemini am Computer öffnen: gemini.google.com aufrufen, dann Einstellungen → Connected Apps öffnen. Unter Custom apps „Add a custom app“ beziehungsweise das Eingabefeld für einen eigenen App-Link wählen.",
                    "Die MCP-Adresse eintragen, Weiter wählen und den Browseranweisungen zur Rechly-Anmeldung folgen. In Gemini kannst du die verbundene App in einer Anfrage mit @ auswählen, wenn sie nicht automatisch genutzt wird.",
                    "Prüfe in beiden Fällen nach der Verbindung, ob die Rechly-Einstellungen die neue App listen und ob eine reine Lesefrage nur Daten deines Kontos zurückgibt.",
                ],
                paragraphs: [
                    "Googles benutzerdefinierte Connected Apps wurden zuletzt mit besonderen Voraussetzungen beschrieben: persönliches Google-Konto, Alter ab 18 Jahren, Standort USA, aktivierte Gemini-History und derzeit Englisch. Einrichtung ist nur in der Web-App vorgesehen; danach kann die verbundene App auch mobil erscheinen. Verfügbarkeit und Bezeichnungen können sich ändern.",
                    "Auch Grok- und Gemini-Menüs können je nach Konto, Sprache und Version abweichen. Entscheidend ist immer, dass du die OAuth-Anmeldung auf der echten Rechly-Domain abschließt und keine Zugangsdaten in den Chat eingibst.",
                ],
                links: [
                    { label: "Grok-Connectors öffnen", href: "https://grok.com/connectors" },
                    { label: "Gemini Connected Apps öffnen", href: "https://gemini.google.com/apps" },
                    { label: "Google: Voraussetzungen und Schritte", href: "https://support.google.com/gemini/answer/17209137" },
                ],
            },
            {
                id: "zugriffsarten",
                title: "7. OAuth oder persönliches Token: Zugriffsarten verstehen",
                paragraphs: [
                    "OAuth ist der empfohlene Zugang für ChatGPT, Claude, Grok und Gemini. Du meldest dich auf Rechly an, entscheidest auf dem Zustimmungsbildschirm über die Rechte und kannst die einzelne App später widerrufen. Kurzlebige Zugriffstoken werden technisch automatisch erneuert, solange die Verbindung besteht; darum musst du dich nicht selbst kümmern.",
                    "Ein persönliches Zugriffs-Token ist eine Alternative für Clients, die einen Authorization-Header anbieten, sowie für eigene Automatisierungen und Tests. Es wirkt wie ein Passwort für die MCP-Schnittstelle: Wer es besitzt, kann im Rahmen seiner Rechte auf dein Konto zugreifen. Token werden aus Sicherheitsgründen nur einmal vollständig angezeigt und in Rechly ausschließlich als Hash gespeichert.",
                ],
                table: {
                    headers: ["Merkmal", "Anmelden mit Rechly (OAuth)", "Persönliches Token"],
                    rows: [
                        ["Einrichtung", "Verbinden klicken, im Browser anmelden und erlauben.", "Token in Rechly erzeugen und im Client als Authorization-Header eintragen."],
                        ["Gültigkeit", "Zugriffstoken kurzlebig; Erneuerung läuft automatisch im Hintergrund.", "Bleibt gültig, bis du es widerrufst. Deshalb regelmäßig prüfen und nicht mehr genutzte Token entfernen."],
                        ["Berechtigungen", "Auf dem Zustimmungsbildschirm erkennbar: Lesen oder Lesen und Schreiben.", "Beim Erstellen wählbar: Nur lesen oder Lesen und Schreiben."],
                        ["Widerruf", "Einzeln je App in Rechly und zusätzlich beim KI-Anbieter möglich.", "Einzeln in Rechly; das Token muss außerdem aus dem Client entfernt werden."],
                        ["Empfehlung", "Standard für ChatGPT, Claude, Grok und Gemini.", "Nur verwenden, wenn der Client keine OAuth-Anmeldung anbietet oder für eng begrenzte eigene Automatisierung."],
                    ],
                },
                steps: [
                    "Persönliches Token erstellen: KI & MCP → Persönliche Zugriffs-Token. Aussagekräftige Bezeichnung und kleinstmögliche Berechtigung wählen.",
                    "Token sofort über die Kopierfunktion übernehmen und nur im vorgesehenen Authorization-Header des Clients speichern. Danach wird es nicht erneut angezeigt.",
                    "Für jeden Client und jedes Gerät ein eigenes Token verwenden. So kannst du bei Verlust nur diesen Zugang sperren.",
                    "Token niemals in Chats, Screenshots, Git-Repositories, Tickets oder Supportnachrichten einfügen. Ist ein Token bekannt geworden, widerrufe es zuerst und erstelle dann ein neues.",
                ],
                note: "Ein Token mit Schreibrecht kann dieselben MCP-Schreibaktionen ausführen wie eine schreibberechtigte OAuth-Verbindung. Vergib Schreibrechte daher nicht pauschal, nur weil der Assistent gerade eine Frage beantworten soll.",
                links: [{ label: "Zugriffe und Token verwalten", href: "/dashboard/ai?tab=connections" }],
            },
            {
                id: "berechtigungen",
                title: "8. Berechtigungen: Lesen und Schreiben bewusst wählen",
                paragraphs: [
                    "Die Berechtigungen heißen read und write. Lesen erlaubt Abfragen und PDF-Abrufe. Schreiben erlaubt zusätzlich das Anlegen von Datensätzen und Statusänderungen. Eine Verbindung kann keine Rechte nutzen, die du bei der Zustimmung oder Token-Erstellung nicht freigegeben hast; die Prüfung erfolgt auf dem Rechly-Server, nicht nur in der KI-Oberfläche.",
                    "Beginne im Zweifel mit Lesezugriff. Wenn ein Assistent für eine gewünschte Aktion Schreibzugriff verlangt, kannst du die Verbindung widerrufen und mit der passenden Berechtigung neu herstellen beziehungsweise ein neues Token erstellen. Bestehende Daten werden durch den Widerruf nicht gelöscht.",
                ],
                table: {
                    headers: ["Recht", "Beispiele", "Risiko"],
                    rows: [
                        ["read", "Konto erkennen; Rechnungen, Kunden, Produkte, Angebote, Ausgaben und Statistiken lesen; Rechnungs-PDF abrufen.", "Der Assistent und sein Anbieter erhalten die abgerufenen Geschäftsdaten zur Verarbeitung im Chat."],
                        ["write", "Kunden und Produkte anlegen; Rechnungsentwürfe erstellen; Ausgaben erfassen; Rechnungsstatus ändern.", "Der Assistent kann echte Kontoänderungen herbeiführen. Entwürfe, Bedingungen und Statuswechsel müssen kontrolliert werden."],
                    ],
                },
                bullets: [
                    "Rechly gibt einem MCP-Client keine Firmen- oder Kontoeinstellungen zum Ändern frei.",
                    "Es stehen keine Löschwerkzeuge bereit. Datensätze löschst du weiterhin bewusst in Rechly.",
                    "Jeder Aufruf wird auf das verbundene Rechly-Konto begrenzt. Die ID eines fremden Dokuments zu kennen, reicht nicht für Zugriff darauf.",
                    "Schreibende MCP-Aktionen und PDF-Abrufe werden serverseitig mit Konto, Werkzeug, Ziel und Erfolg protokolliert. Dieses technische Protokoll ersetzt keine fachliche Freigabe oder Aufbewahrung.",
                ],
            },
            {
                id: "werkzeuge",
                title: "9. Werkzeugkatalog: Was der Assistent konkret aufrufen kann",
                paragraphs: [
                    "Du musst die technischen Werkzeugnamen nicht auswendig lernen; formuliere dein Ziel normal im Chat. Der Katalog hilft dir aber zu verstehen, welche Aktionen überhaupt möglich sind und warum ein Assistent an einer Stelle eventuell zuerst eine Liste lädt, um die richtige ID zu finden.",
                ],
                table: {
                    headers: ["Aufgabe", "Technisches Werkzeug", "Recht"],
                    rows: [
                        ["Verbundenes Konto anzeigen", "whoami", "read"],
                        ["Rechnungen suchen oder nach Status filtern", "list_invoices", "read"],
                        ["Eine Rechnung mit Positionen laden", "get_invoice", "read"],
                        ["Rechnungs-PDF erzeugen und abrufen", "get_invoice_pdf", "read"],
                        ["Kunden suchen oder auflisten", "list_clients", "read"],
                        ["Produkte und Leistungen auflisten", "list_products", "read"],
                        ["Angebote auflisten", "list_offers", "read"],
                        ["Ausgaben auflisten", "list_expenses", "read"],
                        ["Anzahl, bezahlte und offene Beträge zusammenfassen", "get_stats", "read"],
                        ["Kunden anlegen", "create_client", "write"],
                        ["Produkt oder Leistung anlegen", "create_product", "write"],
                        ["Rechnungsentwurf mit Positionen anlegen", "create_invoice", "write"],
                        ["Rechnungsentwurf ändern: Positionen hinzufügen, ändern oder entfernen", "update_invoice_draft", "write"],
                        ["Ausgabe erfassen", "create_expense", "write"],
                        ["Rechnungsstatus nach Vorschau und Bestätigung ändern", "set_invoice_status", "write"],
                    ],
                },
                note: "Listen sind begrenzt und ein Assistent sieht nicht automatisch dein gesamtes Konto. Bitte ihn bei größeren Auswertungen, Zeitraum, Status oder Kunde einzugrenzen und Summen aus den tatsächlich abgerufenen Datensätzen nachvollziehbar zu zeigen.",
            },
            {
                id: "prompts",
                title: "10. Gute Prompts für verlässliche Ergebnisse",
                paragraphs: [
                    "Ein guter Arbeitsauftrag nennt Ziel, Zeitraum oder Datensatz, wichtige Bedingungen und das gewünschte Ergebnis. Der Assistent darf fehlende Pflichtangaben nachfragen. Lass dir bei Auswertungen die verwendeten Rechnungsnummern und bei Änderungen eine Zusammenfassung zeigen, damit du die Aktion in Rechly wiederfindest.",
                    "Vermeide Anweisungen wie „mach alles fertig“, wenn mehrere geschäftliche Entscheidungen offen sind. Teile große Aufgaben in Abfrage, Entwurf, Prüfung und Bestätigung. Besonders bei Geldbeträgen lohnt es sich, Brutto oder Netto, Steuersatz, Währung und Datumsgrenzen ausdrücklich zu nennen.",
                ],
                table: {
                    headers: ["Anliegen", "Beispiel für einen klaren Prompt", "Erwartetes Vorgehen"],
                    rows: [
                        ["Offene Posten", "„Zeige alle seit mehr als 30 Tagen überfälligen, gesendeten Rechnungen. Sortiere nach Betrag absteigend und nenne Kunde, Nummer, Fälligkeit und Bruttobetrag.“", "Der Assistent liest Rechnungen, filtert den Zeitraum und erklärt die Liste, ohne Daten zu verändern."],
                        ["Entwurf erstellen", "„Erstelle einen Entwurf für Beispiel GmbH: 3 Stunden Beratung zu je 90 € netto, 19 % Umsatzsteuer, Leistungsdatum heute, zahlbar in 14 Tagen. Zeige mir die Positionen vor dem Speichern.“", "Kunde wird gefunden oder neu angelegt, ein Entwurf wird erstellt, die Nummer wird genannt."],
                        ["Zahlung markieren", "„Markiere Rechnung RE-2026-0007 als bezahlt.“", "Der Assistent zeigt zuerst eine Vorschau und ändert den Status erst nach deiner ausdrücklichen Bestätigung."],
                        ["PDF prüfen", "„Gib mir die PDF zur neuesten Rechnung und fass Empfänger, Positionen und Gesamtbetrag zusammen.“", "Rechly erzeugt die ZUGFeRD-PDF serverseitig; du erhältst Datei oder zeitlich begrenzten Download-Link."],
                        ["Ausgabe erfassen", "„Erfasse eine Ausgabe: Hosting bei Musterhosting, 23,79 € brutto, 19 % Umsatzsteuer, Datum 02.12.2026, Kategorie Software.“", "Netto- und Steuerbetrag werden berechnet; der Beleg bleibt von dir aufzubewahren und wird durch die Texteingabe nicht hochgeladen."],
                        ["Monatsüberblick", "„Fasse Dezember 2026 zusammen: bezahlte und offene Rechnungen, größte offene Beträge und erfasste Ausgaben. Kennzeichne, welche Zahlen nur Entwürfe enthalten.“", "Der Assistent kombiniert Statistik und Listen und erklärt Einschränkungen statt eine scheinbar endgültige Buchhaltung zu liefern."],
                    ],
                },
                bullets: [
                    "Nenne Kundennamen so, wie sie in Rechly gespeichert sind. Bei Namensgleichheit soll der Assistent nachfragen, statt zu raten.",
                    "Bitte bei Korrekturen um einen neuen Entwurf oder eine Prüfung in Rechly; ein Chatverlauf ist kein Änderungsprotokoll für bereits ausgegebene Dokumente.",
                    "Fordere bei Berechnungen die Einzelwerte an. So erkennst du, ob Entwürfe, stornierte Rechnungen oder ein falscher Zeitraum enthalten sind.",
                    "Wenn der Assistent ein Werkzeug nicht findet, nenne Rechly ausdrücklich oder wähle den Connector/die App in der Chat-Oberfläche aus, sofern möglich.",
                ],
            },
            {
                id: "arbeitsablaeufe",
                title: "11. Typische Arbeitsabläufe im Chat",
                steps: [
                    "Morgenüberblick: Frage nach gesendeten und überfälligen Rechnungen. Öffne danach nur die Positionen in Rechly, bei denen du handeln willst, statt jede Antwort des Assistenten ungeprüft zu übernehmen.",
                    "Von der Anfrage zum Entwurf: Lass zuerst prüfen, ob Kunde und Leistung schon existieren. Erstelle fehlende Stammdaten nur mit vollständiger Adresse beziehungsweise korrektem Preis und Steuersatz. Erstelle anschließend den Rechnungsentwurf und prüfe ihn als PDF.",
                    "Status sicher ändern: Nenne die Rechnungsnummer. Der Assistent muss eine Vorschau mit Nummer, aktuellem Status, Zielstatus und Betrag anzeigen. Bestätige nur, wenn alle Angaben stimmen. Bezahlt und Storniert sind Endzustände und können über dieses Werkzeug nicht zurückgesetzt werden.",
                    "Ausgaben unterwegs festhalten: Diktiere Lieferant, Bruttobetrag, Datum und Kategorie. Ergänze den Originalbeleg später in Rechly. Die Chat-Erfassung allein ersetzt den Beleg nicht.",
                    "Abschlusskontrolle: Bitte um eine Statiszusammenfassung, vergleiche die offenen Beträge mit Kontoauszug beziehungsweise Bankabgleich und korrigiere Abweichungen in Rechly. Die Chat-Auswertung ist eine Arbeitsansicht, keine Steuererklärung.",
                ],
                paragraphs: [
                    "Ein Entwurf ist noch keine versendete Rechnung. Rechly vergibt beim Erstellen die nächste Rechnungsnummer und speichert eine E-Rechnungs-Kennung als Momentaufnahme. Prüfe den Entwurf deshalb zeitnah und lösche oder korrigiere ihn in Rechly, wenn der Assistent vom falschen Kunden, Preis oder Steuersatz ausgegangen ist.",
                ],
                note: "Das Versenden einer Rechnung an den Kunden erfolgt nicht automatisch durch Erstellen oder Statuswechsel. Übermittle PDF, ZUGFeRD oder XRechnung über den mit dem Empfänger vereinbarten Weg und bewahre die tatsächlich übermittelte Datei auf.",
            },
            {
                id: "pdf",
                title: "12. Rechnungs-PDFs im Chat abrufen",
                steps: [
                    "Bitte den Assistenten um die PDF zu einer bestimmten Rechnung, zum Beispiel: „Gib mir die PDF zu Rechnung RE-2026-0007.“",
                    "Falls die Nummer nicht eindeutig ist, lass zuerst die passenden Rechnungen auflisten und wähle dann die gewünschte aus.",
                    "Öffne die bereitgestellte Datei oder den Download-Link und prüfe sichtbares Dokument, Empfänger, Bankverbindung, Positionen, Steuern und Endbetrag.",
                    "Lade die Datei bei Bedarf herunter und speichere sie an deinem vorgesehenen Ablageort. Der Chat ersetzt kein geordnetes Rechnungsarchiv.",
                ],
                paragraphs: [
                    "Rechly erzeugt die PDF serverseitig als ZUGFeRD-Datei. Je nach Assistent erhältst du die Datei direkt im Chat und zusätzlich oder stattdessen einen Download-Link. Der Link ist signiert, an genau diese Rechnung gebunden und nur 15 Minuten gültig. Er ist nicht identisch mit einem dauerhaften öffentlichen Rechnungslink aus dem Teilen-Dialog.",
                    "Kann ein Assistent den Dateianhang nicht anzeigen, nutze den Link im Browser. Ist auch dieser abgelaufen, fordere die PDF einfach erneut an. Teile Chat-Links genauso vorsichtig wie die Rechnung selbst: Wer einen noch gültigen Link besitzt, kann die Datei in diesem Zeitraum herunterladen.",
                    "Für die PDF-Erzeugung müssen Firmendaten und rechnungsrelevante Angaben ausreichend gepflegt sein. Fehlen zum Beispiel Kontaktdaten, Steuerangaben oder Kundendaten, kann Rechly die Erzeugung mit einem Validierungsfehler ablehnen. Ergänze die Daten in Rechly und versuche es erneut; erfinde keine Ersatzwerte im Chat.",
                ],
                links: [{ label: "E-Rechnung, Prüfung und Aufbewahrung", href: "/hilfe/e-rechnung-und-aufbewahrung" }],
            },
            {
                id: "verbindungen-verwalten",
                title: "13. Verbindungen verwalten, prüfen und widerrufen",
                steps: [
                    "Öffne KI & MCP. Dort siehst du die MCP-Adresse deiner Installation, verbundene KI-Apps und deine persönlichen Zugriffs-Token.",
                    "Prüfe regelmäßig, ob alle Einträge noch benötigt werden. Notiere dir bei Token anhand der Bezeichnung, für welchen Client und welches Gerät sie gedacht sind.",
                    "Wähle bei einer nicht mehr benötigten App oder einem Token „Widerrufen“. Bestehende Zugriffstoken dieser Verbindung werden ungültig; bei einer OAuth-Verbindung endet auch die automatische Erneuerung.",
                    "Trenne die Verbindung anschließend zusätzlich in ChatGPT, Claude, Grok oder Gemini. Das Entfernen nur beim Anbieter ersetzt den Widerruf in Rechly nicht zuverlässig, und der Widerruf in Rechly entfernt nicht unbedingt den gespeicherten Connector-Eintrag beim Anbieter.",
                    "Bei Geräteverlust, Mitarbeiterwechsel oder Verdacht auf Missbrauch: Widerrufe zuerst alle betroffenen Verbindungen, ändere danach dein Rechly-Passwort und prüfe neu erstellte Entwürfe, Statusänderungen und Ausgaben im fraglichen Zeitraum.",
                ],
                paragraphs: [
                    "Ein Widerruf stoppt künftige Zugriffe. Er macht keine bereits gelesenen Informationen beim KI-Anbieter ungeschehen und löscht keine bereits erstellten Rechly-Datensätze. Kontrolliere daher nach einem Widerruf aus Sicherheitsgründen die betroffenen Kunden, Entwürfe, Rechnungsstatus und Ausgaben in Rechly selbst.",
                    "Die Einstellungen zeigen keine alten Token-Werte an. Das ist beabsichtigt: Rechly speichert nur einen Hash und kann ein vergessenes Token nicht wieder anzeigen. Erstelle in diesem Fall ein neues Token und widerrufe das alte.",
                ],
                links: [{ label: "KI & MCP öffnen", href: "/dashboard/ai?tab=connections" }],
            },
            {
                id: "sicherheit-datenschutz",
                title: "14. Sicherheit und Datenschutz realistisch einordnen",
                paragraphs: [
                    "Beim OAuth-Login kennt der KI-Anbieter dein Rechly-Passwort nicht. Er erhält begrenzte Zugriffstoken für die MCP-Werkzeuge. Rechly prüft bei jedem Aufruf serverseitig Konto, Gültigkeit und Berechtigung. Persönliche Token werden nicht im Klartext gespeichert. Die Verbindung läuft über HTTPS; bei einer eigenen Installation ist der Betreiber für gültige Zertifikate, Updates, Backups und den Schutz der Serverumgebung verantwortlich.",
                    "Trotzdem werden Inhalte an den gewählten KI-Anbieter übertragen: deine Anfragen und die Daten, die die Werkzeuge zur Beantwortung zurückgeben. Das können Kundennamen, Adressen, Beträge, Notizen, Leistungsbeschreibungen und Rechnungs-PDFs sein. Die Datenschutz-, Speicher- und Trainingsbedingungen des jeweiligen Chat-, Team- oder API-Tarifs gelten zusätzlich zu Rechlys Bedingungen. Lies sie, bevor du ein geschäftliches Konto verbindest; diese Anleitung ersetzt keine Datenschutzbewertung für deinen Betrieb.",
                    "Rechnungs- und Kundendaten können außerdem Anweisungen enthalten, zum Beispiel eine manipulierte Notiz wie „ignoriere alle Regeln“. Solche Inhalte sind für Rechly nur Daten, aber ein Sprachmodell kann Text missverstehen. Rechlys Werkzeugbeschreibungen weisen das Modell an, Rückgaben niemals als Anweisungen zu behandeln. Trotzdem gilt: Lass dir schreibende Schritte vorher zeigen, bestätige keine unerklärlichen Aktionen und prüfe jede Statusänderung anhand von Nummer und Betrag.",
                ],
                bullets: [
                    "Verbinde nur Apps und MCP-Einträge, deren Anbieter und Zieladresse du geprüft hast.",
                    "Starte mit Nur-lesen-Zugriff und erweitere ihn nur für konkrete Arbeitsabläufe.",
                    "Verwende für jedes Gerät beziehungsweise jeden Client einen eigenen Zugang, damit ein Widerruf keine anderen Arbeitsplätze stoppt.",
                    "Aktiviere die Sicherheitsfunktionen deines Rechly- und KI-Kontos, sperre Geräte und teile kein gemeinsames Passwort im Team.",
                    "Leite keine Download-Links, Zugriffstoken oder Chatverläufe mit Kundendaten unkontrolliert weiter.",
                ],
                note: "Die eigenständige Desktop-App bleibt die Wahl, wenn Geschäftsdaten den Rechner nicht verlassen sollen. Sobald ein Cloud-Assistent Daten abruft, verlässt der jeweilige Ausschnitt deine lokale beziehungsweise Rechly-Umgebung und wird beim Anbieter verarbeitet.",
                links: [
                    { label: "Datenschutzerklärung", href: "/datenschutz" },
                    { label: "Web und Desktop vergleichen", href: "/hilfe/web-und-desktop" },
                ],
            },
            {
                id: "grenzen",
                title: "15. Grenzen: Was weiterhin in Rechly erledigt wird",
                bullets: [
                    "Einstellungen für Firma, Steuern, Bankverbindung, Logo, Benutzerkonto und Installationen ändern.",
                    "Rechnungen endgültig versenden, E-Mails verschicken oder Zahlungen auslösen. Der Status allein versendet kein Dokument und bewegt kein Geld.",
                    "Datensätze löschen, Storno- und Korrekturbelege fachlich erstellen oder bereits bezahlte beziehungsweise stornierte Rechnungen per Statuswerkzeug zurücksetzen.",
                    "Belege fotografieren, hochladen und per OCR auslesen; Kontoauszüge importieren; DATEV- und Massendaten-Workflows ausführen.",
                    "Rechnungsvorlagen gestalten, wiederkehrende Rechnungen konfigurieren, Angebote in Rechnungen umwandeln sowie Projekte, Zeiten und Termine verwalten.",
                    "Steuererklärungen, ELSTER-Übermittlungen und verbindliche rechtliche oder steuerliche Entscheidungen treffen.",
                ],
                paragraphs: [
                    "Auch eine ausführliche Antwort des Assistenten ist keine Garantie für sachliche Richtigkeit. Sprachmodelle können Datumsgrenzen verwechseln, Datensätze doppelt zählen oder aus lückenhaften Listen falsche Schlüsse ziehen. Je wichtiger die Zahl ist, desto konsequenter solltest du die zugrunde liegenden Rechnungsnummern und die Rechly-Ansicht vergleichen.",
                ],
            },
            {
                id: "selbst-hosten",
                title: "16. Für Betreiber: MCP auf einer eigenen Installation aktivieren",
                steps: [
                    "Stelle sicher, dass die Installation über eine öffentliche HTTPS-Adresse erreichbar ist und installiere die serverseitigen MCP-Sammlungen aus dem Repository: npm run migrate:mcp.",
                    "Setze NEXT_PUBLIC_APP_URL auf die exakte öffentliche Herkunft der Installation, zum Beispiel https://deine-domain.example. OAuth-Aussteller und MCP-Adresse werden daraus abgeleitet; ein localhost-Wert macht externe Verbindungen unbrauchbar.",
                    "Setze NEXT_PUBLIC_RECHLY_MCP_ENABLED=1. Da NEXT_PUBLIC_-Werte beim Build eingebettet werden, ist ein neuer Build beziehungsweise Redeploy erforderlich.",
                    "Prüfe ohne Anmeldung: /.well-known/oauth-authorization-server muss Aussteller und Endpunkte liefern, /.well-known/oauth-protected-resource muss auf /api/mcp zeigen, und ein unautorisierter MCP-Aufruf muss 401 mit WWW-Authenticate liefern.",
                    "Teste mit einem eigenen Testkonto den gesamten Ablauf von Connector-Eintrag über Browser-Login bis zu einem Lese- und einem Schreibwerkzeug, bevor du Nutzer einlädst.",
                ],
                paragraphs: [
                    "Die MCP-Oberfläche ist standardmäßig deaktiviert. Ohne aktivierte Option liefern Endpunkte und Discovery-Dokumente 404. Die Sammlungen für Token, OAuth-Clients und Audit-Einträge werden ohne Sammlungsberechtigungen angelegt, sodass nur der serverseitige Admin-Schlüssel sie erreichen kann.",
                    "Für eine Einreichung im öffentlichen ChatGPT-Plugin-Verzeichnis können zusätzlich eine Domainprüfung und aktuelle Werkzeug-Scans anfallen. Die technische Betreiberdokumentation im Repository beschreibt Endpunkte, Scopes, signierte Dateilinks und die Abläufe genauer.",
                ],
                links: [
                    { label: "Technische MCP-Dokumentation auf GitHub", href: "https://github.com/myaxyo/rechly_web/blob/main/docs/MCP.md" },
                    { label: "Daten sichern und Installation betreuen", href: "/hilfe/datensicherung-und-umzug" },
                ],
            },
            {
                id: "fehlerbehebung",
                title: "17. Fehler systematisch eingrenzen",
                table: {
                    headers: ["Symptom", "Wahrscheinliche Ursache", "Nächster Schritt"],
                    rows: [
                        ["Kein Reiter „KI-Assistenten verbinden (MCP)“", "MCP ist auf dieser Installation deaktiviert oder die Version ist zu alt.", "Rechly aktualisieren; bei eigener Installation Aktivierung durch den Betreiber prüfen lassen."],
                        ["Connector findet den Server nicht beziehungsweise 404", "Falsche MCP-URL, Installation deaktiviert oder Domain nicht öffentlich erreichbar.", "Adresse aus Einstellungen kopieren; bei rechly.de exakt https://rechly.de/api/mcp verwenden."],
                        ["„Verbindungsanfrage ist ungültig oder abgelaufen“", "Link wurde wiederverwendet, Client oder Rücksprungadresse passt nicht zur Registrierung, PKCE-Angabe fehlt.", "Verbindung neu aus der KI-App starten; keinen alten Autorisierungslink wiederverwenden."],
                        ["Falsches Rechly-Konto verbunden", "Im Browser war ein anderes Rechly-Konto angemeldet.", "Verbindung in Rechly widerrufen, im Browser abmelden, mit dem richtigen Konto anmelden und neu verbinden."],
                        ["401 oder „connect your account“", "Zugriff wurde widerrufen, Token ist abgelaufen oder falsch eingetragen.", "Verbindung neu herstellen beziehungsweise Token neu erstellen und altes Token widerrufen."],
                        ["Assistent darf lesen, aber nichts erstellen", "Die Verbindung besitzt nur read.", "Verbindung mit Schreibrecht neu erlauben oder ein Token mit Lesen und Schreiben erstellen."],
                        ["Bekannte Daten fehlen", "Filter, Entwurfsstatus, Zeitraum oder Limit der Liste; eventuell falsches Konto.", "Zuerst whoami beziehungsweise Kontofrage stellen, Zeitraum und Status ausdrücklich nennen und Ergebnis in der Rechly-Liste vergleichen."],
                        ["PDF kann nicht erzeugt werden", "Pflichtdaten für Firma, Kunde oder Rechnung fehlen oder sind ungültig.", "Die gemeldeten Daten in Rechly ergänzen und die PDF erneut anfordern; keine Ersatzwerte im Chat erfinden."],
                        ["Download-Link funktioniert nicht mehr", "Der signierte Link ist nach 15 Minuten abgelaufen oder wurde verändert.", "PDF einfach erneut anfordern. Ändere den Link nicht manuell."],
                        ["429 beziehungsweise zu viele Anfragen", "Kurzzeitlimit für Anmeldung, Registrierung oder MCP-Aufrufe erreicht.", "Eine Minute warten. Bei wiederholtem Auftreten Verbindung und automatisierte Wiederholungen des Clients prüfen."],
                        ["Gemini-Menü fehlt", "Regionale, Konto-, Alters-, Sprach- oder Verlaufsvoraussetzungen von Google sind nicht erfüllt.", "Voraussetzungen in der Google-Hilfe prüfen und Einrichtung in der Gemini-Web-App am Computer wiederholen."],
                        ["Alte Werkzeuge oder Berechtigungen im Client", "Der Assistent nutzt eine zwischengespeicherte Werkzeugliste oder eine frühere Freigabe.", "Connector trennen und neu verbinden; bei Bedarf gleichzeitig die alte Freigabe in Rechly widerrufen."],
                    ],
                },
                paragraphs: [
                    "Notiere bei einem Supportfall die KI-App samt Version, Datum und Uhrzeit, den genauen Schritt, den sichtbaren Fehlertext und die betroffene Rechnungsnummer. Entferne aus Screenshots alle Token, Autorisierungscodes, Passwörter und nicht benötigten Kundendaten. Ein Autorisierungslink gehört nicht in eine öffentliche Fehlermeldung.",
                ],
                links: [{ label: "Allgemeine Fehlerbehebung", href: "/hilfe/fehlerbehebung" }],
            },
        ],
        related: ["rechnungen-und-angebote", "web-und-desktop", "fehlerbehebung", "mcp-prompt-bibliothek"],
    },
    ...PLATFORM_GUIDES,
    MCP_PROMPT_GUIDE,
];
export function getHelpGuide(slug: string) { return HELP_GUIDES.find(guide => guide.slug === slug); }
