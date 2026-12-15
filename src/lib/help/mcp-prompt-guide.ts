import type { HelpGuide } from "./guides";

/**
 * Copy-ready prompt library for the MCP connector. Every prompt maps to a
 * currently available tool; square brackets are user replacements.
 */
export const MCP_PROMPT_GUIDE: HelpGuide = {
    slug: "mcp-prompt-bibliothek",
    title: "MCP-Prompt-Bibliothek: Exakte Prompts für jede Rechly-Aktion",
    category: "KI & Integrationen",
    minutes: 16,
    description: "Kopierfertige deutsche Prompts für alle 15 Rechly-MCP-Werkzeuge in ChatGPT, Claude, Grok und Gemini – plus sichere Mehrschritt-Abläufe und klare Grenzen.",
    sections: [
        {
            id: "so-nutzt-du-prompts",
            title: "1. So verwendest du diese Prompt-Bibliothek",
            steps: [
                "Kopiere einen Prompt und ersetze alle Angaben in eckigen Klammern, zum Beispiel [RE-2026-0007], durch deine echten Werte. Entferne die Klammern danach.",
                "Nenne Rechly ausdrücklich, wenn der Assistent den Connector nicht automatisch wählt. In manchen Apps wählst du Rechly zusätzlich über das App- beziehungsweise Connector-Symbol oder mit @ aus.",
                "Formuliere zuerst eine Lesefrage, wenn du die richtige Kunden-, Produkt- oder Rechnungs-ID nicht kennst. Der Assistent soll Kandidaten zeigen, statt zu raten.",
                "Prüfe bei Schreibaktionen die Zusammenfassung des Assistenten, bevor du eine Folgefrage oder Bestätigung sendest. Bei Statuswechseln ist die zusätzliche Vorschau technisch erzwungen.",
                "Gib im Prompt keine Passwörter, MCP-Token, Bank-Zugangsdaten oder vollständigen Zahlungsdaten ein. Die Anmeldung bleibt im Browser; ein Token gehört nur in die Connector-Einstellungen.",
            ],
            note: "Die Prompts sind auf Deutsch formuliert. Du kannst dieselbe Struktur auf Englisch verwenden; Datumsangaben im Format JJJJ-MM-TT und Beträge mit klarer Brutto-/Netto-Angabe werden am zuverlässigsten verstanden.",
            links: [{ label: "Verbindung einrichten", href: "/hilfe/ki-assistenten-verbinden" }],
        },
        {
            id: "alle-aktionen",
            title: "2. Ein exakter Startprompt für jede unterstützte Aktion",
            table: {
                headers: ["Aktion und Werkzeug", "Exakter Prompt zum Anpassen", "Recht"],
                rows: [
                    ["Verbundenes Konto erkennen · whoami", "„Welches Rechly-Konto ist über diese Verbindung angemeldet? Zeige Name und E-Mail-Adresse.“", "read"],
                    ["Rechnungen auflisten · list_invoices", "„Zeige meine [20] neuesten Rechnungen mit Status [Entwurf/gesendet/bezahlt/storniert]. Nenne Nummer, Kunde, Fälligkeit und Bruttobetrag.“", "read"],
                    ["Rechnung im Detail laden · get_invoice", "„Lade Rechnung [RE-2026-0007] vollständig. Zeige alle Positionen, Steuersätze, Rabatte sowie Netto-, Steuer- und Bruttobetrag.“", "read"],
                    ["PDF abrufen · get_invoice_pdf", "„Gib mir die ZUGFeRD-PDF zu Rechnung [RE-2026-0007] und nenne vor dem Link Empfänger und Gesamtbetrag.“", "read"],
                    ["Kunden finden · list_clients", "„Suche in meinen Kunden nach ‚[Name oder Teilname]‘. Zeige passende Treffer mit Ort, E-Mail und USt-IdNr. Frage nach, wenn es mehrere Treffer gibt.“", "read"],
                    ["Produkte auflisten · list_products", "„Zeige meine Produkte und Leistungen mit Einheit, Nettopreis und Umsatzsteuersatz. Beginne mit den ersten [30].“", "read"],
                    ["Angebote auflisten · list_offers", "„Zeige meine neuesten [20] Angebote mit Angebotsnummer, Kunde, Gültigkeit, Status und Bruttosumme.“", "read"],
                    ["Ausgaben auflisten · list_expenses", "„Zeige meine neuesten [30] Ausgaben mit Datum, Lieferant, Kategorie und Bruttobetrag. Bilde am Ende die Summe der gezeigten Ausgaben.“", "read"],
                    ["Kennzahlen laden · get_stats", "„Fasse meine Rechnungsstatistik zusammen: Anzahl je Status sowie bezahlte und offene Bruttobeträge. Erkläre, was Entwürfe zur offenen Summe beitragen.“", "read"],
                    ["Kunde anlegen · create_client", "„Lege die Firma [vollständiger Name] als Kunden an: [Straße und Hausnummer], [PLZ] [Ort], [Land], E-Mail [Adresse], Telefon [Nummer], USt-IdNr. [USt-IdNr.]. Frage nach, falls eine Pflichtangabe fehlt.“", "write"],
                    ["Produkt anlegen · create_product", "„Lege die Leistung ‚[Name]‘ mit [Nettopreis] € je [Einheit] und [19] % Umsatzsteuer an. Beschreibung: [kurzer Text].“", "write"],
                    ["Rechnungsentwurf erstellen · create_invoice", "„Erstelle einen Rechnungsentwurf für [exakter Kundenname]: [Menge] × [Leistung] zu je [Nettopreis] €, [19] % Umsatzsteuer, Leistungsdatum [JJJJ-MM-TT], zahlbar bis [JJJJ-MM-TT]. Zeige vor dem Speichern Kunde, Positionen und Gesamtbetrag.“", "write"],
                    ["Rechnungsentwurf ändern · update_invoice_draft", "„Füge dem Rechnungsentwurf [Rechnungsnummer] eine Position hinzu: [Menge] × [Leistung] zu je [Nettopreis] €, [19] % Umsatzsteuer. Zeige mir vorher die neue Positionsliste und danach die neuen Summen.“", "write"],
                    ["Ausgabe erfassen · create_expense", "„Erfasse eine Ausgabe: [Lieferant], [Bruttobetrag] €, [19] % Umsatzsteuer, Datum [JJJJ-MM-TT], Kategorie [Kategorie], Beschreibung ‚[Text]‘. Berechne Netto und Steuerbetrag aus dem Brutto.“", "write"],
                    ["Status ändern · set_invoice_status", "„Setze Rechnung [RE-2026-0007] auf [gesendet/bezahlt/storniert]. Zeige zuerst die Vorschau und ändere nichts, bis ich in meiner nächsten Nachricht ausdrücklich bestätige.“ Danach, erst nach Prüfung: „Ja, bestätige die Statusänderung für [Rechnungsnummer] über [Betrag].“", "write"],
                ],
            },
            note: "Der Assistent wählt die Werkzeuge normalerweise selbst. Die technischen Namen stehen hier nur, damit du nachvollziehen kannst, welche Aktion ein Prompt auslöst und welches Recht dafür nötig ist.",
        },
        {
            id: "lesen-analysieren",
            title: "3. Prompts zum Suchen, Prüfen und Auswerten",
            bullets: [
                "Offene Posten priorisieren: „Zeige alle gesendeten Rechnungen, deren Fälligkeit vor dem [Datum] lag. Sortiere nach Tagen überfällig absteigend und zeige nur Nummer, Kunde, Fälligkeit und Bruttobetrag. Kennzeichne, falls die Liste wegen einer Obergrenze unvollständig sein könnte.“",
                "Bestimmte Rechnung finden: „Finde Rechnungen für [Kundenname] aus dem Zeitraum [JJJJ-MM-TT] bis [JJJJ-MM-TT]. Nutze das Erstellungsdatum nur, wenn das Ausstellungsdatum nicht verfügbar ist, und erkläre deine Filterung.“",
                "Rechnung gegen Regel prüfen: „Lade Rechnung [Nummer] vollständig und prüfe: Stimmen Positionsnetto, Steuer und Brutto rechnerisch überein? Nenne jede Abweichung einzeln und ändere nichts.“",
                "Kundenhistorie: „Zeige die neuesten Rechnungen und Angebote für [exakter Kundenname]. Trenne Entwürfe, gesendete und bezahlte Dokumente und nenne die jeweiligen Bruttosummen.“",
                "Produktpreise vergleichen: „Zeige alle Produkte, deren Name ‚[Suchbegriff]‘ enthält. Vergleiche Einheit, Nettopreis und Steuersatz; markiere mögliche Dubletten, ändere aber nichts.“",
                "Umsatz einordnen: „Nutze die Statistik und erkläre bezahlte gegenüber offenen Beträgen. Trenne Entwürfe von gesendeten Rechnungen und sage ausdrücklich, dass dies keine Steuerbilanz ist.“",
                "Ausgaben auswerten: „Summiere die neuesten [100] Ausgaben nach Kategorie. Zeige zusätzlich die fünf größten Ausgaben mit Lieferant, Datum und Brutto; kennzeichne, dass ältere Ausgaben außerhalb der Liste nicht enthalten sind.“",
                "Angebotslage: „Welche Angebote laufen in den nächsten 14 Tagen aus? Zeige Angebotsnummer, Kunde, Gültigkeit und Bruttosumme. Verändere keinen Status.“",
            ],
            paragraphs: [
                "Die Listenwerkzeuge liefern eine begrenzte Anzahl Datensätze. Für eine verbindliche Vollauswertung lässt du den Assistenten seine Filter und Grenzen offenlegen und vergleichst die Trefferanzahl mit Rechly. Formuliere zum Beispiel: „Wenn genau 100 Ergebnisse zurückkommen, warne mich, dass ältere Einträge fehlen könnten.“",
            ],
        },
        {
            id: "schreiben",
            title: "4. Prompts zum Anlegen von Datensätzen",
            bullets: [
                "Firma als Kunde: „Lege die Firma [Name] an. Adresse: [Straße und Hausnummer], [PLZ] [Ort], [Land]. Kontaktperson: [Name]. E-Mail: [Adresse]. USt-IdNr.: [Nummer]. Frage nach, falls Name, Straße, PLZ oder Ort fehlt.“",
                "Produkt: „Lege die Leistung ‚[Name]‘ an: [Nettopreis] € je [Stunde/Stück/Monat], [Steuersatz] % Umsatzsteuer. Beschreibung: [kundenverständlicher Text]. Zeige danach die neue Produkt-ID.“",
                "Rechnung aus Produktdaten: „Suche zuerst das Produkt ‚[Produktname]‘ und den Kunden ‚[Kundenname]‘. Wenn es genau einen Treffer gibt, erstelle einen Entwurf mit [Menge] × diesem Produkt. Übernimm Preis und Steuersatz aus dem Produkt und zeige mir vor dem Speichern die Gesamtbeträge.“",
                "Mehrere Positionen: „Erstelle einen Entwurf für [Kunde] mit genau diesen Positionen: 1) [Beschreibung], [Menge] × [Nettopreis] €, [Steuersatz] %; 2) [Beschreibung], [Menge] × [Nettopreis] €, [Steuersatz] %, Rabatt [Prozent] %. Weitere Positionen darfst du nicht hinzufügen.“",
                "Mit Zahlungsbedingungen: „Erstelle den Entwurf wie besprochen. Zahlungsziel [JJJJ-MM-TT], Zahlungsbedingungen: ‚[Text]‘. Notiz auf der Rechnung: ‚[Text]‘. Erfinde keine Bankdaten; nutze die Rechly-Firmeneinstellungen.“",
                "Ausgabe mit Prüfung: „Erfasse diese Ausgabe erst nach meiner Bestätigung: Lieferant [Name], Datum [JJJJ-MM-TT], Brutto [Betrag] €, Umsatzsteuer [Satz] %, Kategorie [Kategorie]. Zeige mir vorher Netto- und Steuerbetrag.“ Die Bestätigung ist hier eine Gesprächsregel; technisch speichert das Werkzeug beim Aufruf.",
            ],
            note: "Für Firmenkunden sind Name, Straße, PLZ und Ort Pflichtangaben des MCP-Werkzeugs. Privatkunden lassen sich derzeit am zuverlässigsten direkt in Rechly anlegen, weil das MCP-Werkzeug neue Kunden als Firma erstellt. Auch Lieferadressen und erweiterte E-Rechnungskennungen pflegst du in Rechly nach.",
        },
        {
            id: "status-pdf",
            title: "5. Prompts für Statuswechsel und PDFs",
            steps: [
                "Auf gesendet vorbereiten: „Zeige Rechnung [Nummer] vollständig und prüfe Kunde, Positionen und Betrag. Ändere noch nichts. Wenn alles vollständig ist, bereite die Statusänderung auf gesendet vor.“",
                "Nur Vorschau auslösen: „Bereite vor, Rechnung [Nummer] als bezahlt zu markieren. Zeige Nummer, Kunde, aktuellen Status und Bruttobetrag und warte auf meine ausdrückliche Bestätigung.“",
                "Erst nach deiner Prüfung bestätigen: „Ja, bestätige: Setze Rechnung [Nummer] über [Betrag] auf bezahlt.“ Verwende dieselbe Rechnungsnummer in der Bestätigung, damit kein falscher Datensatz gemeint sein kann.",
                "Stornieren vorbereiten: „Bereite die Stornierung von Rechnung [Nummer] vor, aber führe sie noch nicht aus. Erkläre, dass ein Korrektur- beziehungsweise Stornobeleg in Rechly separat zu prüfen ist.“",
                "PDF mit Kontrolle: „Gib mir die PDF zu [Nummer]. Nenne vorher Empfänger und Gesamtbetrag aus den Rechnungsdaten, damit ich erkenne, ob es das richtige Dokument ist.“",
                "Ergebnis zusammenfassen: „Fasse in einem Satz zusammen, welcher Status jetzt gespeichert ist, und nenne die Rechnungsnummer. Behaupte nicht, dass eine E-Mail versendet wurde.“",
            ],
            paragraphs: [
                "Der Assistent darf eine Statusänderung erst nach deiner Bestätigung in einem zweiten Aufruf ausführen. Kommt er ohne Vorschau zur Bestätigungsfrage, brich ab und verlange zuerst Nummer, Kundenname und Betrag. Bezahlt und Storniert sind Endzustände; falsch gesetzte Status korrigierst du nicht über dieses Werkzeug zurück.",
            ],
        },
        {
            id: "mehrschritt-ablaeufe",
            title: "6. Mehrschritt-Prompts für komplette Arbeitsabläufe",
            paragraphs: [
                "Komplexe Wünsche funktionieren am zuverlässigsten, wenn du Reihenfolge, Haltepunkte und Abbruchbedingungen vorgibst. Die folgenden Vorlagen kannst du am Stück senden. Ersetze die eckigen Klammern und lies jede Zwischenantwort, bevor du fortfährst.",
            ],
            bullets: [
                "Neuer Kunde plus erste Rechnung: „Arbeite in vier Schritten und warte nach Schritt 2 auf mein Okay: 1. Suche, ob [Firmenname] schon Kunde ist. 2. Falls nicht, erstelle den Kunden mit [vollständige Adresse und E-Mail]. 3. Erstelle einen Entwurf mit [Positionen]. 4. Zeige die PDF-Vorschau beziehungsweise den PDF-Link und fasse Nummer und Bruttobetrag zusammen. Markiere nichts als gesendet oder bezahlt.“",
                "Morgendlicher Zahlungsüberblick: „Erstelle meinen Morgenüberblick: a) überfällige gesendete Rechnungen, älteste zuerst; b) diesen Monat fällig werdende Rechnungen; c) Entwürfe, die seit mehr als 7 Tagen liegen. Trenne gesicherte Rechly-Daten von deinen Empfehlungen und ändere keine Datensätze.“",
                "Angebot als neue Rechnung nachbauen: „Lies Angebot [Angebotsnummer oder Kunde] aus der Angebotsliste. Erstelle eine neue Entwurfsrechnung mit denselben Positionen und Preisen für denselben Kunden. Das ist keine Umwandlung und darf den Angebotsstatus nicht ändern. Zeige mir den neuen Entwurf zur Prüfung.“",
                "Monatsabschluss vorbereiten: „Bereite [Monat JJJJ-MM] vor: Zähle bezahlte, gesendete und Entwurfsrechnungen, summiere bezahlte und offene Bruttobeträge, liste die fünf größten offenen Posten und die Ausgaben des Monats nach Kategorie. Kennzeichne jede Zahl, die nur aus einer begrenzten Liste stammt, und nenne die Datengrundlage.“",
                "Mahnung vorbereiten, nicht versenden: „Zeige alle überfälligen gesendeten Rechnungen. Für [Rechnungsnummer] entwirf einen sachlichen Mahntext mit Betrag und Fälligkeit, aber versende ihn nicht und ändere keinen Status. Ich erstelle das eigentliche Mahnschreiben in Rechly.“",
                "Datenqualität finden: „Suche Kunden mit sehr ähnlichen Namen und Produkte mit gleichen Namen, aber unterschiedlichen Preisen oder Steuersätzen. Erstelle eine Prüfliste mit IDs. Lösche und ändere nichts automatisch.“",
            ],
        },
        {
            id: "grenzen-negative-prompts",
            title: "7. Was du nicht per MCP verlangen solltest",
            table: {
                headers: ["Anliegen", "Warum es so nicht geht", "Sicherer Weg"],
                rows: [
                    ["Rechnung löschen", "Es gibt kein MCP-Löschwerkzeug.", "Entwürfe in Rechly löschen; versendete oder bezahlte Rechnungen über „Storno / Korrektur“ berichtigen."],
                    ["Rechnung per E-Mail senden", "Kein E-Mail-Versandwerkzeug; Status Gesendet ist nur eine Markierung.", "PDF abrufen und über den vereinbarten Kanal versenden; Status in Rechly beziehungsweise per bestätigtem Werkzeug pflegen."],
                    ["Angebot direkt umwandeln", "MCP kann Angebote lesen, aber nicht die verknüpfte Umwandlung ausführen.", "Umwandlung in Rechly ausführen oder Positionen ausdrücklich als neuen Rechnungsentwurf nachbauen lassen."],
                    ["Belegfoto/OCR hochladen", "Der MCP-Ausgabenweg nimmt strukturierte Werte, keine Belegdatei zur OCR entgegen.", "Ausgabe mit Beleg in Rechly erfassen; die dortige OCR kann Werte vorschlagen."],
                    ["DATEV oder ELSTER direkt übermitteln", "MCP liefert Berichts- und Rechnungsdaten, ist aber keine Steuerübermittlung.", "DATEV-Übergabe beziehungsweise ELSTER in den dafür vorgesehenen Rechly- und Steuerabläufen ausführen."],
                    ["Firmendaten oder Steuerregeln ändern", "Einstellungen sind keine MCP-Werkzeuge.", "Änderung in den Firmeneinstellungen vornehmen und die Auswirkung an einem Entwurf prüfen."],
                    ["Unerlaubte Daten eines anderen Kontos", "Jede Abfrage ist auf das verbundene Konto begrenzt.", "Mit dem richtigen Rechly-Konto verbinden; keine fremden IDs oder Token verwenden."],
                ],
            },
            paragraphs: [
                "Wenn ein Assistent behauptet, eine nicht unterstützte Aktion trotzdem erledigt zu haben, glaube der Erfolgsmeldung nicht ohne Prüfung. Bitte ihn, den Datensatz erneut aus Rechly zu lesen und die konkrete Rechnungsnummer beziehungsweise ID zu nennen.",
            ],
        },
        {
            id: "fehler-prompts",
            title: "8. Wenn der Assistent das falsche Werkzeug nutzt",
            bullets: [
                "Werkzeug erzwingen: „Nutze für diese Antwort ausschließlich die Rechly-Werkzeuge, nicht dein allgemeines Wissen. Wenn kein Werkzeug passt, sage das ausdrücklich.“",
                "Verbindung testen: „Rufe das Rechly-Werkzeug whoami auf und sage mir genau, welches Konto verbunden ist. Erfinde keine Antwort, wenn der Aufruf fehlschlägt.“",
                "Treffer eingrenzen: „Es gibt mehrere mögliche Kunden. Zeige mir bis zu fünf Treffer mit ID und Ort und warte, bis ich einen auswähle.“",
                "Fehlende Angaben sammeln: „Bevor du speicherst, liste alle fehlenden Pflichtangaben auf einmal auf. Lege nichts an, solange eine Pflichtangabe fehlt.“",
                "Änderung anhalten: „Stopp. Führe keine weiteren Schreibaktionen aus. Fasse nur zusammen, was bereits erstellt wurde, mit IDs und Rechnungsnummern, damit ich es in Rechly prüfen kann.“",
                "Ergebnis verifizieren: „Lies den Datensatz mit [ID] jetzt erneut aus Rechly und vergleiche Status und Betrag mit deiner vorherigen Aussage. Melde jede Abweichung.“",
                "Verbindungsproblem eingrenzen: „Beschreibe nur die letzte Fehlermeldung und ob sie vor oder nach der Anmeldung auftrat. Frage nicht nach meinem Passwort oder Token.“",
            ],
            links: [
                { label: "Fehler systematisch lösen", href: "/hilfe/ki-assistenten-verbinden#fehlerbehebung" },
                { label: "Verbindungen widerrufen", href: "/dashboard/ai?tab=connections" },
            ],
        },
    ],
    related: ["ki-assistenten-verbinden", "rechnungen-im-detail", "berichte-steuern-und-datev"],
};
