import type { HelpGuide } from "./guides";

/**
 * Broader platform chapters. Kept separate from the original starter guides
 * so account, finance, workspace, operator and integration topics can evolve
 * without making guides.ts harder to scan.
 */
export const PLATFORM_GUIDES: HelpGuide[] = [
    {
        slug: "konto-zugang-und-sicherheit",
        title: "Konto, Anmeldung und Sicherheit",
        category: "Einstieg",
        minutes: 7,
        description: "Konto anlegen, per E-Mail oder Google anmelden, Gastmodus richtig einordnen, E-Mail bestätigen, Passwort wiederherstellen und ein Konto sicher löschen.",
        sections: [
            {
                id: "konto-anlegen",
                title: "1. Konto anlegen und anmelden",
                steps: [
                    "Öffne Registrieren und erstelle ein Konto mit Name, geschäftlicher E-Mail-Adresse und einem eigenen starken Passwort. Alternativ kannst du dich mit Google registrieren beziehungsweise anmelden, wenn diese Option auf deiner Installation erscheint.",
                    "Nach der Registrierung bist du angemeldet. Rechly sendet eine E-Mail zur Bestätigung deiner Adresse; bis dahin kannst du die Bestätigung aus den Kontoeinstellungen erneut anfordern.",
                    "Für spätere Besuche nutzt du Anmelden und dieselbe Methode wie bei der Registrierung. Spark dir Passwörter nicht im Browser eines fremden Geräts und melde dich auf geteilten Geräten wieder ab.",
                    "Richte danach unter Einstellungen → Unternehmen deine Firmendaten ein. Ohne vollständige Firmendaten lassen sich manche Dokumente nicht zuverlässig erzeugen.",
                ],
                links: [
                    { label: "Kostenlos registrieren", href: "/register" },
                    { label: "Firmeneinstellungen öffnen", href: "/dashboard/settings" },
                ],
            },
            {
                id: "gastmodus",
                title: "2. Gastmodus: schnell testen, nichts dauerhaft anlegen",
                paragraphs: [
                    "Der Gastzugang ist zum Ausprobieren gedacht, nicht für den Geschäftsbetrieb. Er erzeugt ein anonymes, temporäres Konto. Seine Sitzung endet mit der Browser-Sitzung und die angelegten Daten können nicht wiederhergestellt werden; sie werden serverseitig bereinigt.",
                    "Manche Funktionen – zum Beispiel die Online-Terminbuchung – verlangen ein reguläres Konto mit bestätigter E-Mail-Adresse. Wenn dir der Test gefällt, registriere dich frühzeitig und lege wichtige Daten danach im echten Konto neu an.",
                ],
                note: "Erstelle keine echten Rechnungen als Gast. Auch ein Screenshot oder Download ersetzt keine spätere Wiederherstellung der Datensätze.",
            },
            {
                id: "email-passwort",
                title: "3. E-Mail bestätigen und Passwort wiederherstellen",
                steps: [
                    "Öffne die Bestätigungsmail und folge dem Link möglichst bald. Solange die Adresse unbestätigt ist, zeigt Rechly eine entsprechende Kennzeichnung im Konto an.",
                    "Keine Mail erhalten: Prüfe Spam beziehungsweise Werbung, kontrolliere die Schreibweise und fordere die Bestätigung unter Einstellungen → Konto erneut an. Warte zwischen Versuchen kurz, damit du kein Versandlimit auslöst.",
                    "Passwort vergessen: Nutze auf der Anmeldeseite „Passwort vergessen“, folge dem Wiederherstellungslink in der E-Mail und vergib ein neues, einzigartiges Passwort.",
                    "Bei Google-Anmeldung verwaltest du das Passwort in deinem Google-Konto, nicht in Rechly. Ein vergessenes Google-Passwort stellst du über Google wieder her.",
                ],
                links: [{ label: "Web-Passwort zurücksetzen", href: "/forgot-password" }],
            },
            {
                id: "konto-verwalten",
                title: "4. Konto prüfen, abmelden und löschen",
                steps: [
                    "Unter Einstellungen → Konto siehst du die angemeldete E-Mail-Adresse, ihren Bestätigungsstatus und deine interne Konto-ID. Die Konto-ID ist bei Supportanfragen nützlich; Passwörter und Token gehören nie in eine Nachricht.",
                    "Mit Abmelden beendest du die aktuelle Sitzung auf diesem Gerät. Auf einem fremden oder gemeinsam genutzten Gerät solltest du dich immer aktiv abmelden und danach kein gespeichertes Passwort hinterlassen.",
                    "Vor dem Löschen: Exportiere oder sichere alle Rechnungsdateien und Geschäftsdaten, die du aufbewahren musst. Der Bereich Daten-Umzug & Import bietet den Web-Export; Original-PDFs und Belege bleiben deine Verantwortung.",
                    "Konto löschen findest du am Ende des Konto-Reiters. Lies die Warnung vollständig und bestätige nur, wenn du Sicherungen geprüft hast. Die Löschung ist als endgültig zu behandeln.",
                ],
                note: "Rechly ist derzeit auf ein einzelnes Benutzerkonto je Datenbestand ausgelegt. Die Anmeldedaten sind kein Teamzugang und sollten nicht mit Mitarbeitenden geteilt werden. Auch Namen als Verantwortliche in Projekten sind nur Beschriftungen und vergeben keinen Zugriff.",
                links: [
                    { label: "Kontoeinstellungen öffnen", href: "/dashboard/settings?tab=account" },
                    { label: "Daten sichern und umziehen", href: "/hilfe/datensicherung-und-umzug" },
                ],
            },
            {
                id: "sicherheit",
                title: "5. Praktische Sicherheit im Alltag",
                bullets: [
                    "Verwende ein einzigartiges, langes Passwort aus einem Passwortmanager und sichere auch dein E-Mail-Konto beziehungsweise Google-Konto mit Mehr-Faktor-Anmeldung.",
                    "Prüfe vor der Passworteingabe immer die echte Rechly-Domain deiner Installation. Passwörter, Wiederherstellungslinks und MCP-Token werden vom Support nicht benötigt.",
                    "Halte Browser und Betriebssystem aktuell und sperre Geräte mit angemeldeter Sitzung, wenn du sie verlässt.",
                    "Widerrufe KI-Verbindungen und persönliche Token, sobald ein Gerät verkauft, verloren oder nicht mehr verwendet wird.",
                    "Exportiere deine Daten regelmäßig zusätzlich zur Plattform; ein Kontoauszug oder ein Backup an nur einem Ort ist keine vollständige Datensicherung.",
                ],
            },
        ],
        related: ["erste-schritte", "firma-und-einstellungen", "fehlerbehebung"],
    },
    {
        slug: "firma-und-einstellungen",
        title: "Firma, Rechnungsdefaults und Einstellungen",
        category: "Einstieg",
        minutes: 9,
        description: "Firmendaten, Logo, Bankverbindung, Steuerangaben, Zahlungsbedingungen, Nummernkreis und alle Einstellungsbereiche sicher und nachvollziehbar pflegen.",
        sections: [
            {
                id: "einstellungen-karte",
                title: "1. Die Einstellungsbereiche im Überblick",
                table: {
                    headers: ["Reiter", "Dort stellst du ein", "Wofür es verwendet wird"],
                    rows: [
                        ["Unternehmen", "Stammdaten, Kontakt, Steuern und Bank", "Ausgabe und Prüfung deiner Dokumente"],
                        ["Rechnungsdesign", "Logo, Akzentfarbe, Einleitungs- und Schlusstexte, Zahlungsziel, Zahlungsbedingungen, Rechnungsnummern und Rechly-Hinweis, mit Live-Vorschau", "Aussehen und Standardtexte deiner Rechnungen und Angebote"],
                        ["Online-Buchung & Termine", "Buchungsseite und Terminregeln, sofern das Modul aktiv ist", "Öffentliche Terminbuchung"],
                        ["Konto", "E-Mail-Status, Abmeldung und Kontolöschung", "Zugang zu deinem Benutzerkonto"],
                    ],
                },
                paragraphs: [
                    "Welche Reiter du siehst, hängt von der Installation und aktivierten Modulen ab. Speichere Änderungen abschnittsweise und öffne eine Vorschau beziehungsweise Kontrollansicht, bevor du ein Dokument an einen Kunden gibst.",
                ],
                links: [{ label: "Einstellungen öffnen", href: "/dashboard/settings" }],
            },
            {
                id: "stammdaten",
                title: "2. Firma und Logo vollständig pflegen",
                steps: [
                    "Trage Firmenname und Rechtsform exakt so ein, wie sie auf deinen Dokumenten erscheinen sollen. Prüfe Straße, PLZ, Ort und Land gegen deine Geschäftsunterlagen.",
                    "Ergänze geschäftliche E-Mail-Adresse, Telefon und Website. Auf Rechnungen und E-Rechnungen können fehlende Kontaktdaten die Erzeugung oder Prüfung verhindern.",
                    "Lade unter Rechnungsdesign ein gut lesbares Logo hoch, kontrolliere es in der Vorschau und entferne es wieder, wenn es verzerrt oder zu klein wirkt. Das Logo ersetzt keine Pflichtangaben im Text.",
                    "Ergänze Handelsregisternummer, Registergericht und Geschäftsführung nur, wenn diese Angaben für dein Unternehmen zutreffen.",
                    "Speichere und erzeuge anschließend eine Test-PDF. Prüfe Absenderblock, Abstände, Umlaute und Trennungen vor dem ersten echten Versand.",
                ],
            },
            {
                id: "steuern-bank",
                title: "3. Steuerangaben, Bankverbindung und Zahlungsbedingungen",
                paragraphs: [
                    "Umsatzsteuer-ID, Steuernummer und Bankverbindung gehören zu den sensibelsten Stammdaten deines Unternehmens. Übertrage sie Zeichen für Zeichen aus verlässlichen Unterlagen. Die Bankverbindung erscheint auf Dokumenten und fließt in Zahlungsinformationen beziehungsweise GiroCode ein; schon eine falsche Ziffer kann Zahlungen verzögern.",
                    "Die vorgegebene Zahlungsbedingung (Einstellungen → Rechnungsdesign) wird für neue Dokumente verwendet. Formuliere sie eindeutig, zum Beispiel Zahlungsziel und den gewünschten Verwendungszweck. Skonto gehört nicht in diesen Text: Dafür gibt es bei jeder Rechnung zwei eigene Felder (Prozentsatz und Tage), aus denen Datum und Beträge berechnet werden. Bestehende Rechnungen werden durch eine spätere Änderung nicht sinnvoll rückwirkend neu geschrieben; prüfe jeden Entwurf vor der Ausgabe.",
                ],
                bullets: [
                    "Kleinunternehmer nach § 19 UStG nur aktivieren, wenn diese Regelung tatsächlich auf dein Unternehmen zutrifft.",
                    "Durchschnittssatz nach § 24 UStG nur für passende land- und forstwirtschaftliche Umsätze verwenden und die Anzeige in Berichten gesondert verstehen.",
                    "DATEV-Beraternummer, Mandantennummer und Kontenrahmen nur mit den Werten deiner Steuerberatung füllen. Leere Felder sind besser als geratene Werte.",
                    "Änderungen an Bank- oder Steuerdaten nicht unkritisch aus einer E-Mail oder Chat-Anweisung übernehmen; rufe Zahlungsdaten bei Verdacht über einen bekannten Kanal zurück.",
                ],
            },
            {
                id: "nummernkreis",
                title: "4. Rechnungsnummern sicher fortführen",
                steps: [
                    "Prüfe unter Einstellungen → Rechnungsdesign Präfix, Muster und die nächste freie Nummer. Rechly kann aus bereits vorhandenen Nummern einen Vorschlag ableiten; kontrolliere diesen immer gegen deine letzte tatsächlich ausgegebene Rechnung.",
                    "Halte ein verständliches Muster ein, etwa RE-2026-0001. Ändere Präfix oder Startwert nicht so, dass eine vergebene Nummer erneut entsteht.",
                    "Lege eine Testrechnung als Entwurf an und kontrolliere die Vorschau der Nummer. Lösche oder storniere Testdaten nicht ungeprüft, wenn bereits echte Nummern vergeben wurden.",
                    "Nach einem Umzug oder Import vergleichst du die höchste importierte Nummer mit der nächsten Nummer in Rechly. Eine Lücke ist weniger riskant als eine doppelte Nummer.",
                ],
                note: "Rechly lehnt eine bekannte doppelte Nummer ab und reserviert die Nummer bereits beim Erstellen eines Entwurfs. Protokolliere bewusste Nummernwechsel für deine Unterlagen.",
            },
            {
                id: "aenderungen-pruefen",
                title: "5. Änderungen kontrolliert einführen",
                bullets: [
                    "Ändere Firmendaten möglichst außerhalb eines laufenden Versands und prüfe danach eine Entwurfs-PDF, ein Angebot und eine E-Rechnung.",
                    "Dokumentiere größere Änderungen mit Datum, zum Beispiel neue Bankverbindung, Rechtsform oder Steuersatzlogik. So bleibt später nachvollziehbar, warum Dokumente unterschiedlich aussehen.",
                    "Ein Firmenprofil ist kein Adressbuch für Kunden. Kundenadressen und Lieferorte pflegst du beim jeweiligen Kunden.",
                    "KI-Anbieter, MCP-Verbindungen und Datensicherung haben eigene Seiten in der Seitenleiste: KI & MCP sowie Daten-Umzug & Import. Die eingebaute KI und die MCP-Verbindung zu ChatGPT & Co. lassen sich unabhängig voneinander nutzen.",
                ],
                links: [
                    { label: "Kunden und Produkte pflegen", href: "/hilfe/kunden-und-produkte" },
                    { label: "Rechly mit KI-Assistenten verbinden", href: "/hilfe/ki-assistenten-verbinden" },
                ],
            },
        ],
        related: ["erste-schritte", "kunden-und-produkte", "e-rechnung-und-aufbewahrung"],
    },
    {
        slug: "kunden-und-produkte",
        title: "Kunden, Produkte und Leistungen pflegen",
        category: "Arbeitsalltag",
        minutes: 8,
        description: "Stammdaten sauber anlegen, Firmen und Privatpersonen unterscheiden, Lieferorte und Kennungen nutzen, Produkte pflegen und per CSV importieren.",
        sections: [
            {
                id: "kunden-anlegen",
                title: "1. Kunden vollständig und wiederverwendbar anlegen",
                steps: [
                    "Öffne Kunden → Neuer Kunde. Wähle zuerst, ob es sich um eine Firma oder eine Privatperson handelt. Diese Auswahl beeinflusst die Darstellung und spätere Prüfungen.",
                    "Trage den rechtlich passenden Namen und die Rechnungsadresse ein. Name, Straße, PLZ und Ort werden für Rechnungen benötigt; ergänze bei Bedarf Ansprechpartner, Adresszusatz, Land, E-Mail und Telefon.",
                    "Speichere Umsatzsteuer-ID, Steuernummer oder Leitweg-ID nur, wenn sie zum Kunden gehören und geprüft sind. Erfinde keine Kennungen, um ein Formular zu füllen.",
                    "Suche vor dem Anlegen kurz nach dem Kundennamen. Doppelte Kunden führen später zu verteiltem Umsatz, falschen Auswertungen und unsicheren Auswahlen im Rechnungsformular.",
                    "Öffne den Kunden nach dem Speichern erneut und kontrolliere die Darstellung, besonders Umlaute, Firmenzusätze und Adressbestandteile.",
                ],
                links: [{ label: "Kunden öffnen", href: "/dashboard/clients" }],
            },
            {
                id: "kunden-bearbeiten",
                title: "2. Kunden ändern, Status verstehen und löschen",
                paragraphs: [
                    "Änderungen an einem Kunden wirken auf künftige Auswahlen und nicht automatisch als inhaltliche Korrektur jeder bereits ausgegebenen Rechnung. Prüfe bereits erstellte Entwürfe gesondert. Für ausgegebene Dokumente bleibt die übermittelte Datei die maßgebliche Fassung.",
                    "Der Kundenstatus hilft dir, aktive von inaktiven oder gesperrten Geschäftsbeziehungen zu unterscheiden. Er ersetzt keine Zahlungssperre außerhalb von Rechly und löscht keine Historie. Nutze ihn konsequent, wenn du die Liste als Arbeitsgrundlage nutzt.",
                    "Löschen ist für falsch angelegte, nicht mehr benötigte Stammdaten gedacht. Bevor du löschst, suche nach Rechnungen und Angeboten dieses Kunden und prüfe Aufbewahrungs- und Nachweispflichten. Ein Umbenennen eines Kunden, um eine andere Person daraus zu machen, zerstört die Nachvollziehbarkeit und ist keine saubere Lösung.",
                ],
                bullets: [
                    "Adressänderung vor einem neuen Auftrag zuerst beim Kunden bestätigen lassen.",
                    "E-Mail-Adresse nicht aus einer alten Rechnung kopieren, wenn die Domain verdächtig abweicht.",
                    "Bei einem Firmenwechsel einen neuen Kunden anlegen, statt die Identität eines Bestandskunden auszutauschen.",
                ],
            },
            {
                id: "lieferorte-kennungen",
                title: "3. Lieferorte, GLN und andere Kennungen",
                paragraphs: [
                    "Eine Rechnungsadresse beschreibt, an wen die Rechnung rechtlich gerichtet ist. Ein Lieferort kann eine andere Anschrift sein, an die eine Leistung geliefert wurde. Hinterlege abweichende Lieferorte unter den erweiterten E-Rechnungsangaben und wähle bei der konkreten Rechnung ausdrücklich aus, ob einer davon gilt.",
                    "GLN, Leitweg-ID, Umsatzsteuer-ID und Steuernummer sind verschiedene Angaben und dürfen nicht gegeneinander ausgetauscht werden. Die GLN ist 13-stellig und besitzt eine Prüfziffer. Die Leitweg-ID wird vor allem von öffentlichen Auftraggebern vorgegeben. Frage bei Unklarheit beim Empfänger nach und hinterlege die Kennung im dafür vorgesehenen Feld, nicht in einer Notiz.",
                ],
                links: [{ label: "Kennungen und Lieferorte erklärt", href: "/hilfe/e-rechnung-und-aufbewahrung#kennungen" }],
            },
            {
                id: "produkte",
                title: "4. Produkte und Leistungen als Bausteine pflegen",
                steps: [
                    "Öffne Produkte & Leistungen und lege jede wiederkehrende Leistung mit klarer Bezeichnung, Beschreibung, Netto-Einzelpreis, Einheit und Steuersatz an.",
                    "Formuliere Bezeichnungen so, dass sie ohne interne Abkürzungen auf einer Rechnung verständlich sind. Lege interne Varianten als getrennte Produkte oder eindeutige Beschreibungen an.",
                    "Pflege Preisänderungen zum richtigen Zeitpunkt. Bereits erstellte Rechnungspositionen bleiben als gespeicherte Werte zu prüfen; verwende ein geändertes Produkt nicht blind für alte Entwürfe.",
                    "Suche vor dem Erstellen nach ähnlichen Produkten. Dubletten mit abweichenden Preisen oder Steuersätzen sind eine häufige Fehlerquelle.",
                    "Lösche veraltete Produkte nur, wenn sie nicht mehr für neue Dokumente gebraucht werden und du die Auswirkung auf Entwürfe geprüft hast. Rechnungspositionen besitzen eigene Werte, aber der Produktname kann in Auswahllisten fehlen.",
                ],
                links: [{ label: "Produkte & Leistungen öffnen", href: "/dashboard/products" }],
            },
            {
                id: "produkt-csv",
                title: "5. Produkte per CSV importieren",
                steps: [
                    "Lade die angebotene Beispiel-CSV herunter und behalte deren Spaltenstruktur bei. Teste bei einer neuen Quelle zuerst mit wenigen Zeilen.",
                    "Öffne den CSV-Bulk-Upload und wähle die Datei aus. Behebe alle Vorschaufehler, bevor du den Import startest; eine korrigierte Zeilennummer hilft beim gezielten Nachbessern.",
                    "Prüfe anschließend Importierte, Übersprungene und Fehlgeschlagene sowie einzelne Fehlermeldungen. Wiederhole nicht dieselbe Datei unkontrolliert, weil erfolgreiche Zeilen sonst doppelt entstehen können.",
                    "Kontrolliere Dezimaltrennzeichen, Umlaute, Einheiten und Steuersätze stichprobenartig in der Produktliste. Erstelle danach eine Testposition auf einem Entwurf.",
                ],
                note: "Der Produkt-Bulk-Import ersetzt nicht den vollständigen Daten-Umzug. Für gemischte Kunden-, Rechnungs- und Ausgabendaten nutze den Import-Assistenten und dessen Vorschau.",
            },
        ],
        related: ["rechnungen-im-detail", "datensicherung-und-umzug", "firma-und-einstellungen"],
    },
    {
        slug: "rechnungen-im-detail",
        title: "Rechnungen im Detail: Entwürfe, Ausgabe, Teilen und Korrekturen",
        category: "Arbeitsalltag",
        minutes: 11,
        description: "Vom strukturierten Entwurf bis zur bezahlten Rechnung: Vorlagen, Positionen, Status, PDF und E-Rechnung, Teilen, Mahnungen und Korrekturen sicher handhaben.",
        sections: [
            {
                id: "entwurf-aufbauen",
                title: "1. Einen belastbaren Rechnungsentwurf aufbauen",
                steps: [
                    "Wähle zuerst den Kunden. Wenn die Adresse nicht stimmt, korrigiere sie beim Kunden statt nur für diese Rechnung aus dem Gedächtnis weiterzuarbeiten.",
                    "Nutze gespeicherte Produkte, freie Positionen oder eine Vorlage. Beschreibe jede Leistung so konkret, dass Empfänger und Prüfer Inhalt, Menge und Zeitraum ohne Chatverlauf verstehen.",
                    "Prüfe Einzelpreis als Nettopreis, Menge, Einheit, Rabatt und Steuersatz pro Position. Rechly berechnet Zwischen- und Endsummen, ersetzt aber nicht deine Entscheidung über die steuerliche Behandlung.",
                    "Setze Rechnungsdatum, Leistungsdatum oder Leistungszeitraum und Zahlungsziel getrennt. Ergänze Bestellnummer und Notizen nur, wenn sie auf dem Dokument benötigt werden.",
                    "Speichere bewusst als Entwurf und kontrolliere danach Rechnungsnummer, Gesamtsumme und die Rechnungsvorschau. Eine Nummer wird bereits für den Entwurf vergeben.",
                ],
                links: [{ label: "Neue Rechnung öffnen", href: "/dashboard/invoices/create" }],
            },
            {
                id: "vorlagen-duplikate",
                title: "2. Vorlagen, Duplikate und Entwürfe wiederverwenden",
                paragraphs: [
                    "Rechnungsvorlagen eignen sich für wiederkehrende Leistungen wie Pauschalen oder monatliche Betreuung. Lege in der Vorlage Kunde, Positionen, Notizen, Zahlungsbedingungen und Leistungszeiträume nur so fest, wie sie wirklich wiederkehren; Daten und Mengen prüfst du bei jeder Anwendung neu.",
                    "Das Duplizieren einer Rechnung ist sinnvoll, wenn ein neuer, ähnlicher Auftrag vorliegt. Die Kopie ist ein eigenes Dokument mit neuer Nummer. Kontrolliere nach dem Duplizieren Kunde, Daten, Beträge und Leistungszeitraum, weil alte Inhalte besonders leicht übersehen werden.",
                    "Nur Entwürfe können über die Bearbeitungsansicht vollständig geändert werden. Sobald ein Dokument ausgegeben wurde, erstelle keine stillschweigende Ersatzversion; nutze das vorgesehene Korrektur- beziehungsweise Stornovorgehen und dokumentiere die Kommunikation mit dem Empfänger.",
                ],
            },
            {
                id: "status-lebenszyklus",
                title: "3. Status und Zahlungen richtig pflegen",
                table: {
                    headers: ["Status", "Bedeutung", "Typischer nächster Schritt"],
                    rows: [
                        ["Entwurf", "Noch in Vorbereitung und nicht als verbindliche Ausgabe zu behandeln.", "Vollständig prüfen, bearbeiten oder löschen."],
                        ["Gesendet", "An den Kunden übermittelt und noch offen.", "Zahlungseingang verfolgen und bei Fälligkeit erinnern beziehungsweise mahnen."],
                        ["Bezahlt", "Tatsächlicher Zahlungseingang wurde geprüft.", "Für Auswertungen und Archiv unverändert aufbewahren."],
                        ["Storniert", "Die Rechnung wurde als storniert markiert.", "Zusammenhang zur Storno- oder Korrekturrechnung dokumentieren; der Status ersetzt keinen eigenen Korrekturbeleg."],
                    ],
                },
                paragraphs: [
                    "Ändere den Status auf der Detailseite erst nach einem Blick auf Nummer, Kunde und Betrag. „Bezahlt“ setzt eine echte Prüfung des Kontoauszugs oder Zahlungsnachweises voraus; ein Kundenversprechen oder ein GiroCode allein ist noch keine Zahlung.",
                ],
                links: [{ label: "Rechnungen öffnen", href: "/dashboard/invoices" }],
            },
            {
                id: "formate-teilen",
                title: "4. PDF, ZUGFeRD, XRechnung und Teilen-Link",
                steps: [
                    "Öffne die Rechnung und prüfe die Vorschau. Achte auf Logo, Fußzeile, Bankverbindung und Seitenumbrüche.",
                    "Wähle PDF für ein sichtbares Dokument, ZUGFeRD für ein PDF mit eingebetteten strukturierten Daten oder XRechnung für reines XML, wenn der Empfänger dies verlangt.",
                    "Speichere die tatsächlich übermittelte Datei in deiner Ablage. Ein späterer erneuter Export kann durch geänderte Stammdaten anders aussehen.",
                    "Alternativ kannst du einen öffentlichen Link teilen und ihn später deaktivieren. Jede Person mit dem Link kann die freigegebenen Rechnungsdaten sehen; gib ihn daher gezielt an den Empfänger weiter und deaktiviere ihn nach Gebrauch, wenn er nicht mehr benötigt wird.",
                    "Versende das Dokument über den vereinbarten Kanal. Rechly ändert durch einen Download oder Link weder den Zahlungsstatus noch führt es automatisch einen E-Mail-Versand aus.",
                ],
                links: [{ label: "E-Rechnung und Aufbewahrung", href: "/hilfe/e-rechnung-und-aufbewahrung" }],
            },
            {
                id: "mahnungen",
                title: "5. Zahlungserinnerungen und Mahnungen",
                steps: [
                    "Öffne eine gesendete Rechnung nach ihrem Fälligkeitsdatum. Der Mahnbereich erscheint bei überfälligen Rechnungen beziehungsweise sobald bereits Mahnungen vorhanden sind.",
                    "Starte mit der Zahlungserinnerung. Die Stufen bauen aufeinander auf: Zahlungserinnerung, 1. Mahnung und 2. Mahnung.",
                    "Prüfe die vorgeschlagene Gebühr und passe sie nur an, wenn sie vertraglich und rechtlich zu deinem Fall passt. Rechly erzeugt eine fortlaufende Mahnnummer und addiert die Gebühr zum offenen Betrag.",
                    "Erstellen & drucken öffnet das Schreiben. Speichere beziehungsweise drucke es und übermittle es dem Kunden auf dem vereinbarten Weg.",
                    "Prüfe vor jeder weiteren Stufe erneut den Kontoauszug. Eine bereits eingegangene Zahlung darf nicht weiter gemahnt werden.",
                ],
                note: "Mahnstufen und Standardgebühren in Rechly ersetzen keine Prüfung von Verzug, Vertragsbedingungen und anwendbaren Regeln für Verbraucher oder Geschäftskunden.",
            },
            {
                id: "korrekturen",
                title: "6. Fehler korrigieren, ohne Historie zu verwischen",
                paragraphs: [
                    "Solange ein Dokument ein Entwurf ist, bearbeitest du es direkt. Nach der Ausgabe gilt: Original bewahren und die Berichtigung nachvollziehbar machen. Auf der Detailseite steht eine Aktion für Gutschrift beziehungsweise Korrektur zur Verfügung. Welche Form erforderlich ist, hängt von Fehler, Empfänger und Vereinbarung ab.",
                    "Sende korrigierte Dokumente an denselben Empfänger und erkläre kurz, welches Dokument ersetzt oder ausgeglichen wird. Ändere nicht nur den Status und behaupte dann, die Rechnung sei korrigiert. Bei bereits bezahlten Beträgen ist zusätzlich die tatsächliche Rückzahlung beziehungsweise Verrechnung zu dokumentieren.",
                ],
                note: "Stornierung ist nicht dasselbe wie Löschen. Beim Löschen verschwindet ein Datensatz; eine Storno- oder Korrekturrechnung erhält die Kette der Dokumente und ist der sichere Weg für bereits ausgegebene Rechnungen.",
            },
        ],
        related: ["rechnungen-und-angebote", "kunden-und-produkte", "berichte-steuern-und-datev"],
    },
    {
        slug: "angebote-und-wiederkehrende-rechnungen",
        title: "Angebote und wiederkehrende Rechnungen",
        category: "Arbeitsalltag",
        minutes: 8,
        description: "Angebote vom Entwurf bis zur Umwandlung begleiten und wiederkehrende Leistungen mit Vorlagen, Intervallen und manueller Freigabe abrechnen.",
        sections: [
            {
                id: "angebot-erstellen",
                title: "1. Ein Angebot erstellen, das später abrechenbar ist",
                steps: [
                    "Öffne Angebote → Neues Angebot. Wähle den Kunden und ergänze Positionen so konkret wie auf einer Rechnung: Leistung, Menge, Einheit, Nettopreis und Umsatzsteuersatz.",
                    "Setze Ausstellungsdatum und Gültigkeit bewusst. Das Standardgültigkeitsdatum liegt 30 Tage voraus; passe es an, wenn dein Angebot kürzer oder länger gelten soll.",
                    "Formuliere Zahlungs- und Leistungsbedingungen so, dass der Kunde Umfang und Ausschlüsse ohne Zusatzgespräch versteht. Interne Kalkulation gehört nicht ungefiltert in Positionen.",
                    "Prüfe die Detailansicht wie ein Dokument an den Kunden, bevor du es übermittelst oder den Status auf Gesendet setzt.",
                ],
                links: [{ label: "Angebote öffnen", href: "/dashboard/offers" }],
            },
            {
                id: "angebot-status",
                title: "2. Status und Fristen pflegen",
                table: {
                    headers: ["Status", "Bedeutung", "Nächster Schritt"],
                    rows: [
                        ["Entwurf", "Intern vorbereitet, noch nicht verbindlich übermittelt.", "Prüfen und erst dann auf Gesendet setzen beziehungsweise an den Kunden geben."],
                        ["Gesendet", "Der Kunde hat das Angebot erhalten und entscheidet.", "Rückmeldung abwarten; bei Kenntnis auf Angenommen oder Abgelehnt setzen."],
                        ["Angenommen", "Der Kunde hat das Angebot angenommen.", "In eine Rechnung umwandeln, wenn die Leistung abgerechnet werden soll."],
                        ["Abgelehnt", "Der Kunde hat abgelehnt.", "Grund intern auswerten; ein neues Angebot nur bei veränderten Bedingungen erstellen."],
                        ["Abgelaufen", "Die Gültigkeit ist verstrichen beziehungsweise der Vorgang ist zeitlich überholt.", "Konditionen neu bestätigen, statt ein altes Angebot stillschweigend zu verlängern."],
                        ["Umgewandelt", "Aus dem Angebot wurde eine Rechnung erstellt.", "Über die Verknüpfung die Rechnung öffnen und dort weiterarbeiten."],
                    ],
                },
                paragraphs: [
                    "Der Status ist deine Vertriebsakte, keine automatische Kundenkommunikation. Das Setzen auf Gesendet verschickt keine E-Mail. Trage den Status erst ein, wenn die entsprechende Handlung außerhalb von Rechly tatsächlich passiert ist.",
                ],
            },
            {
                id: "angebot-umwandeln",
                title: "3. Angebot in eine Rechnung umwandeln",
                steps: [
                    "Öffne ein gesendetes oder angenommenes Angebot. Prüfe vor der Umwandlung, ob alle Positionen und Preise noch gelten.",
                    "Wähle die Umwandlung und bestätige sie. Rechly erstellt daraus eine Rechnung und verknüpft das Angebot als umgewandelt.",
                    "Öffne die neue Rechnung und kontrolliere Kunde, Datum, Leistungszeitraum, Steuersätze sowie Zahlungskonditionen. Eine Umwandlung ist ein Startpunkt, keine Freigabe.",
                    "Sende die Rechnung erst nach dieser Prüfung. Das Angebot bleibt als Herkunftsnachweis bestehen und sollte nicht nachträglich so verändert werden, dass der angenommene Stand unklar wird.",
                ],
                note: "Ein Angebot ist noch kein Zahlungseingang und keine Forderung im selben Sinn wie eine Rechnung. Erst die geprüfte Rechnung begründet den abrechenbaren Vorgang in deinem Rechly-Ablauf.",
            },
            {
                id: "wiederkehrende-vorlage",
                title: "4. Wiederkehrende Rechnung als Vorlage anlegen",
                steps: [
                    "Öffne Serienrechnungen (wiederkehrende Rechnungen) → neue Vorlage. Wähle Kunde, Positionen, Steuersätze und sprechenden Vorlagennamen.",
                    "Stelle Intervall und nächstes Fälligkeitsdatum ein. Unterstützt werden wöchentlich, monatlich, vierteljährlich und jährlich. Ein optionales Enddatum verhindert eine unbefristete Fortführung.",
                    "Speichere zunächst inaktiv, wenn Starttermin oder Preise noch nicht abschließend vereinbart sind. Aktiviere die Vorlage erst nach Prüfung.",
                    "In der Übersicht erkennst du aktive Vorlagen, nächste Fälligkeit und überfällige Erzeugung. Ändere Preise für die Zukunft in der Vorlage; bereits erzeugte Rechnungen bleiben eigenständige Dokumente.",
                ],
                links: [{ label: "Wiederkehrende Rechnungen öffnen", href: "/dashboard/recurring" }],
            },
            {
                id: "wiederkehrend-erzeugen",
                title: "5. Nächste Rechnung erzeugen und prüfen",
                steps: [
                    "Nutze in der Übersicht die Erzeugungsaktion bei der fälligen Vorlage. Rechly legt die nächste Rechnung an und führt die Vorlage fort.",
                    "Öffne die erzeugte Rechnung sofort und prüfe Leistungszeitraum, Kunde, Positionen, Steuer und Gesamtbetrag. Ein Intervall ersetzt nicht die Kontrolle bei Preis- oder Vertragsänderungen.",
                    "Musst du eine Periode überspringen oder pausieren, deaktiviere die Vorlage oder passe die nächste Fälligkeit an, bevor weitere Rechnungen entstehen.",
                    "Verlasse dich ohne bestätigte serverseitige Einrichtung nicht darauf, dass eine Vorlage unbemerkt im Hintergrund sendet oder Geld einzieht. Das Erzeugen, Prüfen und Versenden bleiben getrennte Schritte.",
                ],
                note: "Prüfe nach Feiertagen, Preisanpassungen und längeren Pausen das nächste Fälligkeitsdatum. Die meisten Fehler bei Abonnements entstehen nicht durch die Berechnung, sondern durch einen veralteten Start- oder Endtermin.",
            },
        ],
        related: ["rechnungen-im-detail", "rechnungen-und-angebote", "kunden-und-produkte"],
    },
    {
        slug: "berichte-steuern-und-datev",
        title: "Berichte, Umsatzsteuer, EÜR und DATEV",
        category: "Finanzen & Steuern",
        minutes: 10,
        description: "Dashboardzahlen, UStVA-Kennzahlen, vereinfachte EÜR, DATEV-Übergabe, Projekt- und Buchungsauswertungen richtig lesen und vorbereiten.",
        sections: [
            {
                id: "welcher-bericht",
                title: "1. Dashboard, Berichte und Steuerzahlen unterscheiden",
                paragraphs: [
                    "Die Startübersicht zeigt Arbeits- und Orientierungswerte: offene, überfällige und bezahlte Beträge, Entwürfe und die neuesten Rechnungen. Ab einigen Rechnungen können zusätzlich Prognosen, KPI-Hinweise, Spätzahler-Risiken und Kundensegmente beziehungsweise Auffälligkeiten erscheinen. Diese Auswertungen helfen beim Priorisieren, sind aber keine geprüfte Buchführung.",
                    "Unter Berichte & Controlling findest du die vorbereitenden Steuerauswertungen: Umsatzsteuervoranmeldung (UStVA) nach Quartal und eine vereinfachte Einnahmenüberschussrechnung (EÜR) nach Jahr. Wenn aktiviert, kommen Projektcontrolling und Terminbuchungs-Auswertungen hinzu.",
                ],
                links: [{ label: "Berichte & Controlling öffnen", href: "/dashboard/reports" }],
            },
            {
                id: "ustva",
                title: "2. Umsatzsteuervoranmeldung vorbereiten",
                steps: [
                    "Wähle Jahr und Quartal. Rechly stellt die Werte nach dem Prinzip der Soll-Versteuerung zusammen: Ausgegebene, nicht stornierte Rechnungen zählen nach ihrem Ausstellungsdatum; Entwürfe zählen nicht.",
                    "Vergleiche jede Kennzahl mit einer Liste der im Zeitraum ausgestellten Rechnungen. Prüfe besonders Rechnungen mit 0 %, anderen als 19 % beziehungsweise 7 % Steuersatz, Stornos und Gutschriften.",
                    "Kontrolliere die Vorsteuer an den Originalausgaben. Rechly addiert die erfassten Steuerbeträge deiner Ausgaben im gewählten Zeitraum; ob ein Vorsteuerabzug im Einzelfall zulässig ist, entscheidet nicht die Software.",
                    "Übertrage die geprüften Kennzahlen manuell in ELSTER. Rechly übermittelt keine UStVA direkt, weil dafür die proprietäre ELSTER-Schnittstelle erforderlich wäre.",
                ],
                table: {
                    headers: ["Bereich", "Was einfließt", "Was du daneben prüfst"],
                    rows: [
                        ["Umsätze 19 % und 7 %", "Netto- und Steuerbeträge ausgegebener Rechnungen des Quartals.", "Rechnungsdatum, Status, Steuersatz jeder Position, Korrekturen."],
                        ["Andere Steuersätze", "Steuerfreie beziehungsweise 0-%-Umsätze werden informativ getrennt.", "Ob es sich wirklich um steuerfreie, nicht steuerbare oder falsch erfasste Umsätze handelt."],
                        ["§ 24 UStG", "Durchschnittssatz-Umsätze werden zur Information gezeigt und nicht wie normale Zahllast behandelt.", "Ob die Pauschalierung in deinem Betrieb angewendet werden darf."],
                        ["Vorsteuer", "Steuerbeträge deiner im Zeitraum erfassten Ausgaben.", "Originalbeleg, Leistungsempfänger, ordnungsgemäße Rechnung und unternehmerische Verwendung."],
                    ],
                },
            },
            {
                id: "euer",
                title: "3. Vereinfachte EÜR richtig lesen",
                paragraphs: [
                    "Die EÜR-Ansicht fasst bezahlte Rechnungen nach Ausstellungsjahr und Ausgaben nach ihrem Datum zusammen. Die vereinnahmte Umsatzsteuer wird getrennt als Einnahme, die gezahlte Vorsteuer getrennt als Ausgabe gezeigt. Kategorien helfen beim Überblick, sind aber keine geprüfte steuerliche Kontierung.",
                    "Achtung bei der Jahresgrenze: Die vereinfachte Berechnung nutzt bei bezahlten Rechnungen das Ausstellungsdatum, weil kein separates Zahlungsdatum geführt wird. Eine im Dezember ausgestellte und im Januar bezahlte Rechnung kann dadurch anders erscheinen, als es deine tatsächliche EÜR verlangt. Prüfe solche Fälle mit deiner Steuerberatung und nutze die Ansicht als Vorbereitung, nicht als Einreichung.",
                ],
                bullets: [
                    "Nur bezahlte Rechnungen fließen als Einnahmen in diese EÜR-Ansicht ein.",
                    "Ausgaben zählen mit ihrem Belegdatum, unabhängig vom tatsächlichen Zahlungszeitpunkt.",
                    "Anlagen, Abschreibungen, private Anteile, Bewirtungsgrenzen und besondere Korrekturen werden durch eine Kategorie nicht abschließend beurteilt.",
                ],
            },
            {
                id: "datev",
                title: "4. DATEV-Export für die Steuerberatung vorbereiten",
                steps: [
                    "Stimme zuerst mit deiner Steuerberatung ab, welchen Zeitraum, Kontenrahmen und welche Berater- beziehungsweise Mandantennummer sie erwartet. Trage die Daten in den Firmeneinstellungen ein, sofern sie von dir genutzt werden.",
                    "Stelle sicher, dass alle Rechnungen im Zeitraum vollständig und mit korrekten Steuersätzen vorliegen. Der DATEV-Buchungsstapel enthält Rechnungsdaten; fehlende Rechnungen kann ein Export nicht nachträglich wahr machen.",
                    "Erzeuge den Export für einen kleinen Testzeitraum und lasse die Datei von deiner Steuerberatung testweise einlesen, bevor du ein ganzes Jahr übergibst.",
                    "Übergib zusätzlich die benötigsten Originaldateien nach Absprache. Eine DATEV-Datei ist eine strukturierte Übergabe, keine direkte Online-Anbindung und kein Ersatz für Belege.",
                ],
                note: "Die Umsatzsteuer- und EÜR-Ansichten in Rechly sind Vorbereitungswerte. Fristen, Anmeldezeitraum, Ist- oder Soll-Versteuerung und Sonderfälle musst du anhand deiner tatsächlichen steuerlichen Situation prüfen.",
            },
            {
                id: "controlling",
                title: "5. Projekt- und Buchungsauswertungen nutzen",
                paragraphs: [
                    "Im Projektcontrolling vergleichst du erfasste Zeiten, abrechenbare Werte, interne Kosten, Projektausgaben sowie ausgestellte und bezahlte Rechnungen. Der geschätzte Deckungsbeitrag ist ein Planungs- und Steuerungswert, kein steuerlicher Gewinnnachweis.",
                    "Die Termin-Auswertung zeigt abgeschlossene Termine, deren Leistungswert, noch nicht abgerechnete Termine sowie Stornos und Nichterscheinen. Nutze sie, um erledigte Arbeit zeitnah in Rechnungen zu überführen und wiederkehrende Ausfallmuster zu erkennen.",
                    "Wenn ein Bericht leer wirkt, prüfe Zeitraum, Modulaktivierung, Projektverknüpfungen und Status der Ausgangsdaten. Ein fehlender Wert bedeutet nicht automatisch null Umsatz, sondern häufig nur, dass die zugrunde liegende Zuordnung fehlt.",
                ],
                links: [
                    { label: "Projekte und Zeiten", href: "/hilfe/projekte-und-zeiten" },
                    { label: "Online-Terminbuchung", href: "/hilfe/termine" },
                ],
            },
        ],
        related: ["ausgaben-und-bank", "rechnungen-im-detail", "e-rechnung-und-aufbewahrung"],
    },
    {
        slug: "arbeitsbereich-und-kalender",
        title: "Arbeitsbereich, Dokumente und Kalender",
        category: "Arbeitsalltag",
        minutes: 10,
        description: "Geschäftsübersicht, Projekte, Aufgaben, Dokumente, Zeiterfassung, Projektkosten, Kalender, Serientermine und ICS-Austausch sinnvoll zusammen nutzen.",
        sections: [
            {
                id: "uebersicht",
                title: "1. Die Geschäftsübersicht als Arbeitsstart",
                paragraphs: [
                    "Die Workspace-Übersicht fasst aktive Projekte, offene und überfällige Aufgaben sowie Dokumentenzahl zusammen. Darunter helfen nächste Aufgaben, letzte Aktivitäten und zuletzt bearbeitete Dokumente beim Wiedereinstieg. Das ist eine Arbeitsansicht, keine Buchhaltung: Budgets und Deckungsbeiträge bleiben Planungsgrößen.",
                    "Projekte, Aufgaben und Dokumente verwaltest du im Arbeitsbereich. Projekte können mit Kunden verknüpft werden; Aufgaben besitzen unter anderem Status, Priorität, Fälligkeit und eine zuständige Person als Textangabe. Diese Person wird dadurch nicht zu Rechly eingeladen und erhält keinen eigenen Zugang.",
                ],
                links: [
                    { label: "Arbeitsbereich öffnen", href: "/dashboard/workspace" },
                    { label: "Projekte, Aufgaben und Zeiterfassung", href: "/hilfe/projekte-und-zeiten" },
                ],
            },
            {
                id: "dokumente",
                title: "2. Interne Dokumente strukturiert ablegen",
                steps: [
                    "Öffne im Arbeitsbereich den Bereich Dokumente und lege ein Dokument mit Titel, Art, Empfänger beziehungsweise Bezug und Inhalt an. Vorlagen für Brief, Protokoll und Notiz geben eine sinnvolle Ausgangsstruktur.",
                    "Verknüpfe ein Dokument mit einem Projekt, wenn es für spätere Abrechnung oder Entscheidungen wichtig ist. Nutze die Suche nach Titel und Inhalt, statt denselben Text mehrfach zu speichern.",
                    "Exportiere ein Dokument bei Bedarf als PDF oder UTF-8-Text. Der Export ist eine Kopie für Weitergabe oder Ablage; das Rechly-Dokument bleibt die bearbeitbare Fassung.",
                    "Arbeite nicht mit geheimen Zugangsdaten in Dokumenten. Passwörter, API-Schlüssel und MCP-Token gehören in einen Passwortmanager, nicht in Notizen.",
                ],
                note: "Workspace-Dokumente sind interne Arbeitsunterlagen. Sie ersetzen keine revisionssichere Ablage der tatsächlich versendeten Rechnungen, Verträge oder Belege.",
            },
            {
                id: "kalender",
                title: "3. Eigenen Kalender und Buchungskalender unterscheiden",
                paragraphs: [
                    "Der Kalender- und Terminbereich führt eigene Kalendereinträge mit sichtbaren Buchungen und Sperrzeiten zusammen, sofern beide Module aktiv sind. Eigene Einträge sind deine Planung; öffentliche Buchungen entstehen dagegen über die Buchungsseite und deren Regeln. Wenn ein Eintrag falsch ist, korrigiere ihn an der Quelle, damit keine doppelte Wahrheit entsteht.",
                    "Monats-, Wochen-, Tages- und Agendaansichten beantworten unterschiedliche Fragen. Aufgaben- und Rechnungsfristen können als Orientierung erscheinen, sind aber keine gebuchten Termine. Prüfe bei Zeitkonflikten immer die zugrunde liegenden Buchungen und eigenen Sperrzeiten.",
                ],
                links: [
                    { label: "Kalender öffnen", href: "/dashboard/calendar" },
                    { label: "Online-Terminbuchung einrichten", href: "/hilfe/termine" },
                ],
            },
            {
                id: "serientermine",
                title: "4. Wiederkehrende Termine und Erinnerungen",
                steps: [
                    "Lege einen Termin mit Titel, Start, Ende, Kategorie sowie optional Ort und Notizen an. Ganztägige und mehrtägige Termine werden unterstützt.",
                    "Wähle bei Bedarf eine tägliche, wöchentliche, monatliche oder jährliche Wiederholung, das Intervall und ein Enddatum. Kontrolliere danach mehrere Vorkommen in verschiedenen Ansichten.",
                    "Beim Bearbeiten entscheidest du je nach Oberfläche, ob die Serie oder ein einzelnes Vorkommen geändert wird. Ausnahmen sollten erkennbar bleiben; lösche nicht unbedacht die ganze Serie, wenn nur ein Tag ausfällt.",
                    "Aktiviere Erinnerungen pro Browser, wenn du Hinweise erhalten willst. Sie hängen vom offenen Dashboard und der Browserberechtigung ab und sind weder E-Mail-Versand noch zuverlässiger Wecker bei geschlossenem Browser.",
                ],
                note: "Kalenderzeiten folgen der Zeitzone des betrachtenden Geräts. Prüfe bei Reisen und Sommerzeitwechseln besonders Serientermine und Termine in anderen Zeitzonen.",
            },
            {
                id: "ics",
                title: "5. Kalender per ICS importieren und exportieren",
                steps: [
                    "Exportiere zuerst eine Sicherung deines Rechly-Kalenders. So kannst du einen fehlgeschlagenen Import nachvollziehen.",
                    "Importiere die ICS-Datei über die Vorschau. Rechly erkennt bereits importierte Termin-IDs und überspringt Duplikate; große Dateien werden in begrenzten Blöcken verarbeitet und können bei Unterbrechung fortgesetzt werden.",
                    "Prüfe nach dem Import Stichproben in Tages- und Monatsansicht, insbesondere Serientermine, Ausnahmen, Erinnerungen und Tage rund um Zeitumstellungen.",
                    "Exportiere den Kalender, wenn du ihn in einer anderen Kalenderanwendung lesen willst. ICS-Austausch ist eine Momentaufnahme und keine laufende Synchronisation in zwei Richtungen.",
                ],
                bullets: [
                    "Unterstützt werden ein klar begrenzter lokaler beziehungsweise UTC-ICS-Umfang; komplexe Zeitzonen- und Serienänderungen können abgelehnt werden.",
                    "Eine Datei darf höchstens 5 MB groß sein und bis zu 2.000 Termine enthalten.",
                    "Bei einer Fehlermeldung bleibt der Import nicht als stiller Teilimport unklar: Lies die Meldung, korrigiere die Quelldatei und wiederhole die Vorschau.",
                ],
            },
            {
                id: "workspace-export",
                title: "6. Arbeitsbereich sichern und Grenzen kennen",
                paragraphs: [
                    "Der Workspace-Export lädt Projekte, Aufgaben, Dokumente, Zeitdaten, Timer- und Abrechnungsbezüge sowie Kalenderinhalte als JSON herunter. Er ist getrennt vom allgemeinen Rechly-Backup für Firmendaten, Kunden, Produkte, Rechnungen, Angebote und Ausgaben zu speichern.",
                    "Für diesen Arbeitsbereich gibt es noch keine automatische Wiederherstellung oder Zusammenführung über denselben Export und keinen laufenden Desktop-Abgleich. Behandle die Datei daher als zusätzliche Sicherung und Nachweismöglichkeit, nicht als garantierten Ein-Klick-Rückweg.",
                ],
                links: [{ label: "Daten sichern und umziehen", href: "/hilfe/datensicherung-und-umzug" }],
            },
        ],
        related: ["projekte-und-zeiten", "termine", "berichte-steuern-und-datev"],
    },
    {
        slug: "ki-in-rechly",
        title: "KI in Rechly: Anbieter, Rechnungshilfe und Beleg-OCR",
        category: "KI & Integrationen",
        minutes: 9,
        description: "Die optionale, in Rechly eingebaute KI mit eigenem Anbieter oder Ollama einrichten, Rechnungsentwürfe vorbereiten und Belegdaten kontrolliert erkennen lassen.",
        sections: [
            {
                id: "zwei-wege",
                title: "1. Zwei verschiedene KI-Wege nicht verwechseln",
                table: {
                    headers: ["Weg", "Wo die KI arbeitet", "Typischer Nutzen"],
                    rows: [
                        ["KI in Rechly", "Mit deinem konfigurierten Cloud-Anbieter oder einem lokal erreichbaren Ollama; Rechly ruft Text- und Belegfunktionen auf.", "Positionen formulieren, Rechnungsnotizen und Zahlungsbedingungen entwerfen, Freitext in einen Entwurf umwandeln, Belegdaten vorschlagen."],
                        ["MCP-Assistent", "In ChatGPT, Claude, Grok oder Gemini; Rechly stellt geprüfte Werkzeuge bereit.", "Im Chat recherchieren, Datensätze anlegen, Status bestätigen, Statistiken und PDFs abrufen."],
                    ],
                },
                paragraphs: [
                    "Beide Wege sind optional und können unabhängig voneinander genutzt werden. Die eingebaute KI hilft direkt im Formular. MCP verlagert die Unterhaltung in deinen KI-Chat und braucht in Rechly keinen Sprachmodell-Schlüssel.",
                ],
                links: [{ label: "MCP-Anleitung", href: "/hilfe/ki-assistenten-verbinden" }],
            },
            {
                id: "anbieter-einrichten",
                title: "2. Anbieter und Modell einrichten",
                steps: [
                    "Öffne KI & MCP → KI in Rechly. Wähle einen Anbieter (OpenAI, Anthropic, Google Gemini, Mistral, xAI Grok, OpenRouter oder lokal Ollama) und ein Modell. Unter dem Modellfeld stehen die aktuellen Modelle des Anbieters, das günstigste zuerst; du kannst auch einen anderen Modellnamen eintragen.",
                    "Hinterlege bei Cloud-Anbietern deinen API-Schlüssel. Er wird serverseitig verschlüsselt gespeichert, wenn die Installation entsprechend konfiguriert ist. Verrate ihn nicht im Chat, in Tickets oder Screenshots.",
                    "Passe die Basis-URL nur an, wenn du einen abweichenden kompatiblen Endpoint oder einen eigenen Ollama-Server nutzt. Für Ollama ist in der Regel kein Schlüssel erforderlich.",
                    "Formuliere die Systemanweisung knapp und sachlich. Sie soll Ton und Zweck vorgeben, aber keine Geschäftsregeln vortäuschen, die Rechly nicht prüft.",
                    "Speichere und verwende die Testfunktion. Eine erfolgreiche Antwort beweist den Zugang, noch nicht die fachliche Qualität für deine Rechnungen.",
                ],
                note: "Auf der gehosteten Website kann ein lokaler Ollama-Server auf deinem eigenen Rechner aus Sicherheitsgründen gesperrt sein; die Website erreicht localhost auf deinem Gerät nicht. Lokal beziehungsweise selbst gehostete Installationen können lokale Endpoints erlauben, wenn der Betreiber sie aktiviert hat. Cloud-Anbieter können eigene Kosten verursachen und werden durch ein Tageslimit der Installation begrenzt.",
                links: [{ label: "KI-Einstellungen öffnen", href: "/dashboard/ai?tab=assistant" }],
            },
            {
                id: "rechnungshilfe",
                title: "3. Entwürfe und Texte mit der Rechnungshilfe vorbereiten",
                steps: [
                    "Öffne die Rechnungserstellung und nutze die KI-Schnelleingabe, wenn du eine Leistung in Alltagssprache beschreiben willst. Nenne Kunde, Leistung, Menge, Preis, Steuersatz und Zeitraum möglichst vollständig.",
                    "Prüfe den erzeugten Entwurf Feld für Feld. Die Hilfe kann Namen falsch zuordnen, Einheiten missverstehen oder einen falschen Steuersatz vorschlagen. Sie schafft keinen Freifahrtschein für ungeprüfte Ausgabe.",
                    "Nutze Textaktionen für Positionsbeschreibungen, Rechnungshinweise, Zahlungsbedingungen und eine Antwort an überfällige Kunden. Lies jeden Vorschlag vor dem Übernehmen und passe Ton, konkrete Fristen und Betrag an.",
                    "Wenn ein Modell nicht verfügbar ist, kann ein lokaler Basisparser einfache Entwürfe bereitstellen. Auch dann gilt: Erst prüfen, dann speichern.",
                ],
            },
            {
                id: "beleg-ocr",
                title: "4. Belege erkennen lassen, aber Beträge selbst kontrollieren",
                steps: [
                    "Lade im Ausgabenbereich ein unterstütztes Belegbild hoch und starte die OCR beziehungsweise KI-Erkennung, sofern sie angeboten wird.",
                    "Vergleiche Lieferant, Datum, Bruttobetrag und Steuersatz mit dem Original. Dezimalstellen und ähnliche Zeichen wie 0/O oder 1/l sind besonders fehleranfällig.",
                    "Wähle Kategorie und Zahlungsart bewusst. Erkannte Werte sind Vorschläge; erst dein Speichern macht daraus eine Ausgabe.",
                    "Behalte den Originalbeleg. Ein erkannter Text beziehungsweise ein Chatverlauf ersetzt nicht die Rechnung des Lieferanten.",
                ],
                links: [{ label: "Ausgaben öffnen", href: "/dashboard/expenses" }],
            },
            {
                id: "kosten-datenschutz",
                title: "5. Kosten und Datenfluss steuern",
                bullets: [
                    "Bei Cloud-Anbietern (OpenAI, Anthropic, Google, Mistral, xAI, OpenRouter) werden die Inhalte der jeweiligen Anfrage an den Anbieter gesendet. Prüfe dessen Vertrags-, Speicher- und Trainingsbedingungen. Mistral AI hat seinen Sitz in der EU; bei den anderen Anbietern können Daten außerhalb der EU verarbeitet werden.",
                    "Ollama kann lokal beziehungsweise im eigenen Netz arbeiten. Dann hängen Datenschutz, Leistung und Verfügbarkeit von deiner eigenen Hardware und Absicherung ab.",
                    "Jeder Test und jede Formulierung kann API-Kosten erzeugen. Halte Systemanweisung und Eingaben knapp und beobachte die Nutzung im Anbieterkonto.",
                    "Gib keine Passwörter, MCP-Token, vollständigen Bankdaten oder unnötigen Personendaten in freie KI-Felder ein.",
                ],
                paragraphs: [
                    "Wenn Ergebnisse plötzlich schlechter werden, prüfe zuerst Modell, Basis-URL und Kontingent beim Anbieter statt dieselbe Anfrage viele Male zu wiederholen. Wechsle das Modell nur mit einem kleinen Testfall, dessen richtiges Ergebnis du kennst.",
                ],
            },
        ],
        related: ["ki-assistenten-verbinden", "rechnungen-im-detail", "ausgaben-und-bank"],
    },
    {
        slug: "desktop-app",
        title: "Rechly Desktop installieren und offline arbeiten",
        category: "Daten & Versionen",
        minutes: 10,
        description: "Die eigenständige Desktop-App für Windows und macOS installieren, lokale Daten sichern, Updates einspielen, Vault-Daten übertragen und typische Startprobleme lösen.",
        sections: [
            {
                id: "download-installieren",
                title: "1. Richtige Desktop-Version herunterladen und installieren",
                steps: [
                    "Öffne die Downloadseite und wähle Windows 10/11 (64-Bit) beziehungsweise macOS ab Version 12. Auf Apple-Silicon-Rechnern nutzt du die arm64-Datei, auf Intel-Macs die x64-Datei.",
                    "Starte unter Windows den Installer. Zeigt SmartScreen einen Hinweis zu einem noch unbekannten Herausgeber, prüfe zuerst Quelle und Dateiname; die auf der Downloadseite beschriebene Ausnahme gilt nur für die offizielle GitHub-Datei.",
                    "Ziehe die App unter macOS in den Programme-Ordner. Öffne sie beim ersten Mal gegebenenfalls per Rechtsklick → Öffnen, wenn Gatekeeper warnt.",
                    "Beim ersten Start wird die lokale SQLite-Datenbank auf deinem Gerät angelegt. Du brauchst für die Kernfunktionen weder Konto noch Internetverbindung.",
                ],
                links: [{ label: "Desktop-Version und Downloads", href: "/desktop" }],
            },
            {
                id: "offline-arbeiten",
                title: "2. Was offline funktioniert – und was nicht",
                paragraphs: [
                    "Die eigenständige Desktop-App ist auf lokale Rechnungsarbeit ausgelegt: Kunden, Artikel, Rechnungen, Angebote, Ausgaben, lokale Exporte und ihre weiteren nativen Module bleiben auf deinem Gerät verfügbar. Die eigenständige App ist nicht einfach ein zweiter Tab der Web-App und übernimmt keine Cloud-Sitzung.",
                    "Öffentliche Online-Buchungen, geteilte Cloud-Links, Cloud-KI und MCP aus ChatGPT & Co. benötigen eine erreichbare Web-Installation. Lokale KI über Ollama kann dagegen auf derselben Hardware laufen. Updates, Downloads, externe Validierungen und E-Mail-Versand hängen ebenfalls von deinem System beziehungsweise Internetzugang ab.",
                ],
                table: {
                    headers: ["Bereich", "Desktop", "Web"],
                    rows: [
                        ["Speicherort", "Lokale SQLite-Datenbank auf deinem Gerät", "Backend der verwendeten Installation"],
                        ["Internet", "Für Kernfunktionen nicht erforderlich", "Für Anmeldung, Laden und Speichern erforderlich"],
                        ["Terminbuchung", "Lokaler Kalender; keine öffentliche Buchungsseite allein durch die Installation", "Öffentliche Buchungsseite möglich"],
                        ["KI", "Optional lokal über Ollama oder eigenen Schlüssel", "MCP aus Cloud-Assistenten und optionale Rechly-KI möglich"],
                        ["Synchronisierung", "Kein automatischer Zwei-Wege-Abgleich zur Web-App", "Gemeinsamer Web-Datenbestand je Konto"],
                    ],
                },
            },
            {
                id: "desktop-backup",
                title: "3. Lokale Daten verschlüsselt sichern",
                steps: [
                    "Öffne Einstellungen → Lokale Daten & Sicherungen und erstelle eine verschlüsselte Sicherung, bevor du Gerät, Version oder Datenbestand wechselst.",
                    "Wähle ein einmaliges Passwort mit mindestens 12 Zeichen und speichere es getrennt in einem Passwortmanager. Ohne es kann niemand die Sicherung wiederherstellen.",
                    "Lege eine Kopie auf einem anderen Laufwerk oder einem geschützten externen Speicher ab. Eine Datei auf derselben kaputten Festplatte ist kein ausreichendes Backup.",
                    "Teste die Wiederherstellungs-Vorschau, bevor du dich auf die Sicherung verlässt. Vor einem echten Zurückspielen sicherst du immer zuerst den aktuellen Stand.",
                ],
                note: "Die laufende lokale Datenbank selbst ist nicht allein durch die Backup-Verschlüsselung geschützt. Aktiviere FileVault beziehungsweise BitLocker und sperre dein Benutzerkonto auf dem Gerät.",
                links: [{ label: "Sicherungen richtig erstellen", href: "/hilfe/datensicherung-und-umzug" }],
            },
            {
                id: "desktop-updates",
                title: "4. Updates kontrolliert einspielen",
                steps: [
                    "Erstelle zuerst eine verschlüsselte Sicherung und schließe die App vollständig.",
                    "Lade den Installer ausschließlich von der offiziellen Download- beziehungsweise GitHub-Release-Seite und achte auf die passende Windows- oder Mac-Architektur.",
                    "Installiere die neue Version, starte Rechly und prüfe zuerst Firmendaten, eine vorhandene Rechnung und einen Export. Erst wenn diese Stichprobe stimmt, arbeitest du produktiv weiter.",
                    "Bewahre den vorherigen Installer und die Sicherung, bis die neue Version einige Tage zuverlässig gelaufen ist. Eine Web-Aktualisierung aktualisiert die installierte Desktop-App nicht automatisch.",
                ],
            },
            {
                id: "vault-bridge",
                title: "5. Zwischen Desktop und Web wechseln",
                paragraphs: [
                    "Web und Desktop synchronisieren sich nicht laufend. Für einen Wechsel nutzt du eine unterstützte Export-/Importstrecke und prüfst die Vorschau. Eine verschlüsselte Desktop-Sicherung (.rechly-backup) kann im Web-Import über den Vault-Bridge-Ablauf entschlüsselt und als Datengrundlage geprüft werden; sie ist ein anderes Format als der allgemeine JSON-Export.",
                    "Arbeite während eines Umzugs nicht parallel in beiden Versionen. Lege einen Stichtag fest, importiere, vergleiche Anzahlen und Summen und nutze danach eine Version als führenden Bestand. Belege, Lieferadressen, Spezialfelder und Nummernkreis brauchen besondere Stichproben.",
                ],
                links: [{ label: "Daten sichern und umziehen", href: "/hilfe/datensicherung-und-umzug#wechsel" }],
            },
            {
                id: "desktop-fehler",
                title: "6. App startet nicht oder verhält sich unerwartet",
                bullets: [
                    "SmartScreen beziehungsweise Gatekeeper: Nur die offizielle Downloadquelle verwenden und die Anweisungen auf der Downloadseite befolgen.",
                    "Nach einem Update fehlen Daten vermeintlich: Prüfe, ob du die eigenständige Desktop-App statt der Web-App oder eine zweite Installation geöffnet hast.",
                    "PDF- oder Druckprobleme: Erstelle einen Testentwurf, prüfe Druckdialog und Systemdrucker und notiere, ob Vorschau oder nur der Ausdruck betroffen ist.",
                    "Lokale KI antwortet nicht: Läuft Ollama tatsächlich, ist das gewählte Modell installiert und ist dieselbe Adresse aus der App erreichbar?",
                    "Vor Supportanfragen Version, Betriebssystem und konkrete Meldung notieren. Keine Datenbank oder verschlüsselte Sicherung samt Passwort per E-Mail senden.",
                ],
                links: [{ label: "Allgemeine Fehlerbehebung", href: "/hilfe/fehlerbehebung" }],
            },
        ],
        related: ["web-und-desktop", "datensicherung-und-umzug", "fehlerbehebung"],
    },
    {
        slug: "tools-und-vorlagen",
        title: "Kostenlose Tools, Vorlagen und Lexikon",
        category: "Arbeitsalltag",
        minutes: 7,
        description: "Die 33 Browser-Tools, Rechnungsvorlagen und das Steuer-Lexikon sinnvoll nutzen, Ergebnisse prüfen und in den Rechly-Arbeitsablauf übernehmen.",
        sections: [
            {
                id: "tool-finden",
                title: "1. Das passende Werkzeug finden",
                steps: [
                    "Öffne die Tools-Übersicht und filtere nach Tagesgeschäft & E-Rechnung, Finanzen & Steuern, Kalkulation & HR oder Recht & Vorlagen. Schau dir auch ähnliche Werkzeuge am Ende jeder Tool-Seite an.",
                    "Suche nach dem konkreten Ergebnis, nicht nach einem Oberbegriff: Willst du eine XML-Datei ansehen, einen SEPA-QR-Code erzeugen, eine USt-IdNr. prüfen oder einen Stundenzettel ausfüllen?",
                    "Lies vor der Nutzung die kurzen Hinweise und häufigen Fragen direkt auf der Tool-Seite. Dort steht, was das Werkzeug berechnet und was ausdrücklich nicht geprüft wird.",
                    "Wenn ein Ergebnis in eine echte Rechnung oder Buchung einfließt, übernimm es in Rechly und prüfe dort Betrag, Steuer und Empfänger erneut. Das Tool kennt deinen konkreten Vertrag nicht.",
                ],
                links: [{ label: "Alle kostenlosen Tools", href: "/tools" }],
            },
            {
                id: "tool-bereiche",
                title: "2. Die vier Tool-Bereiche",
                table: {
                    headers: ["Bereich", "Typische Aufgaben", "Nächster Schritt in Rechly"],
                    rows: [
                        ["Tagesgeschäft & E-Rechnung", "E-Rechnung ansehen, GiroCode erstellen, USt-IdNr. oder Leitweg-ID prüfen, Rechnung/Angebot/Lieferschein/Quittung erzeugen.", "Position, Bankdaten oder Ergebnis in Rechnung und Stammdaten übernehmen und dort erneut prüfen."],
                        ["Finanzen & Steuern", "Verzugszinsen, Skonto, Steuern, EÜR/UStVA-Hilfen, Reverse Charge, AfA/GWG und SEPA-Dateien vorbereiten.", "Ergebnis mit Beleg und Steuerberatung abgleichen; Zahlung beziehungsweise Buchung in Rechly nachvollziehen."],
                        ["Kalkulation & HR", "Stundensatz, Arbeitstage, Spesen, Fahrtkosten, Stundenzettel und Marge kalkulieren.", "Gewählte Preise als Produkt speichern oder erfasste Zeiten sauber im Arbeitsbereich führen."],
                        ["Recht & Vorlagen", "Impressum, Bewirtungsbeleg, Kassenbuch/Eigenbeleg, Bautagebuch und Mahnung vorbereiten.", "erzeugtes Dokument prüfen, anpassen und im eigenen Ablagesystem mit dem Geschäftsvorfall speichern."],
                    ],
                },
            },
            {
                id: "browser-datenschutz",
                title: "3. Browser-Tools und deine Eingaben",
                paragraphs: [
                    "Die öffentlichen Werkzeuge sind auf Nutzung ohne Registrierung ausgelegt. Die zentralen Rechner und Generatoren arbeiten direkt im Browser; die jeweilige Tool-Seite beschreibt, ob Dateien lokal gelesen oder ein Prüf-Dienst angesprochen wird. Verwechsle „lokal im Browser“ nicht mit einer Ablage: Nach dem Schließen kann ein Ergebnis verloren sein.",
                    "Für produktive Dokumente ist die angemeldete Rechly-App der bessere Ort, weil Kunden, Produkte, Nummernkreise, Steuerlogik und Exporte dort zusammenhängen. Nutze freie Generatoren für Einzelfälle und die App für wiederkehrende, nachweispflichtige Arbeit.",
                ],
                bullets: [
                    "Lade eine Datei nur in ein Tool, dessen Datenverarbeitung auf der Tool-Seite beschrieben ist.",
                    "Gib Zugangsdaten, API-Schlüssel und ungekürzte Bankdaten nicht in allgemeine Textfelder ein.",
                    "Speichere das Ergebnis sofort und benenne es mit Datum und Vorgang, damit du es später zuordnen kannst.",
                ],
            },
            {
                id: "vorlagen-lexikon",
                title: "4. Vorlagen und Steuer-Lexikon richtig nutzen",
                paragraphs: [
                    "Der Vorlagen-Bereich bündelt Rechnungsvorlagen für Branchen und Sonderfälle. Eine Vorlage ist ein Aufbau- und Inhaltsgerüst, kein Freibrief für deine konkrete Leistung. Ersetze alle Beispielwerte, prüfe Steuersatz und Pflichtangaben und passe Zahlungsbedingungen an.",
                    "Das Steuer-Lexikon erklärt Begriffe in verständlicher Sprache und verlinkt in passende Werkzeuge oder Rechly-Abläufe. Nutze es, um einen Begriff vor einer Entscheidung zu verstehen; eine kurze Definition ersetzt keine Einzelfallberatung, besonders bei Fristen, Reverse Charge, Kleinunternehmerstatus und gemischten Leistungen.",
                ],
                links: [
                    { label: "Rechnungsvorlagen ansehen", href: "/vorlagen" },
                    { label: "Steuer-Lexikon öffnen", href: "/lexikon" },
                ],
            },
            {
                id: "tool-ergebnisse-pruefen",
                title: "5. Ergebnisse in Rechly weiterverwenden",
                steps: [
                    "Prüfe zuerst das Ergebnis des Tools selbst: Datum, Brutto/Netto, Zinssatz, Zeitraum und Rundung müssen zum Geschäftsfall passen.",
                    "Übertrage nur benötigte Werte in Rechly und nutze dort gespeicherte Kunden beziehungsweise Produkte, damit Schreibweise und Steuersatz konsistent bleiben.",
                    "Speichere Quelldatei, Tool-Ergebnis und finale Rechly-Datei zusammen. So kannst du später nachvollziehen, woraus ein Betrag entstanden ist.",
                    "Stimmt ein Ergebnis nicht mit deiner Vereinbarung oder einem Gesetzestext überein, gewinnt deine geprüfte fachliche Grundlage, nicht der Rechner.",
                ],
            },
        ],
        related: ["rechnungen-im-detail", "e-rechnung-und-aufbewahrung", "berichte-steuern-und-datev"],
    },
    {
        slug: "selbst-hosten-und-betrieb",
        title: "Rechly selbst hosten und sicher betreiben",
        category: "Daten & Versionen",
        minutes: 12,
        description: "Architektur, Appwrite-Versionen, Reverse Proxy, Umgebungsvariablen, Schema-Migrationen, verschlüsselte Backups, Updates und Betriebsprüfungen für eigene Installationen.",
        sections: [
            {
                id: "architektur",
                title: "1. Architektur und Verantwortungsgrenze",
                paragraphs: [
                    "Eine selbst gehostete Web-Installation besteht aus der Next.js-Anwendung und einer Appwrite-Instanz für Anmeldung, Datenbank und serverseitige Operationen. Du betreibst Domain, HTTPS, Datenbank, Updates, Backups und Monitoring. Rechly selbst ist keine verwaltete Cloud, sobald du diese Variante wählst.",
                    "Pinne Versionen statt latest zu verwenden. Die technische Dokumentation nennt Appwrite 1.8.1 mit passenden SDKs, MariaDB 10.11 und Redis 7.2.4. Ein Appwrite-Major-Upgrade ist kein Routine-Update, sondern braucht SDK-Kompatibilität, Staging-Test und ein wiederherstellbares Backup.",
                ],
                links: [{ label: "Technische Self-Hosting-Dokumentation auf GitHub", href: "https://github.com/myaxyo/rechly_web/blob/main/docs/SELF_HOSTING.md" }],
            },
            {
                id: "appwrite-aufsetzen",
                title: "2. Appwrite hinter dem Reverse Proxy aufsetzen",
                steps: [
                    "Lege die bereitgestellte Compose-Datei unter /opt/appwrite ab und erzeuge eine .env mit Dateirechten 600. Setze Domain und Domain-Ziel auf deinen API-Hostnamen und erzwinge HTTPS.",
                    "Erzeuge einen starken OpenSSL-Schlüssel und bewahre eine Kopie offline im Passwortmanager auf. Sein Verlust kann verschlüsselte OAuth-, SMTP- und Passwortdaten unlesbar machen.",
                    "Lege die internen Datenbank- und Redis-Hostnamen exakt wie dokumentiert fest, damit Container in gemeinsamen Proxy-Netzen nicht kollidieren. Redis bleibt im internen Netz ohne Passwort, solange es nicht veröffentlicht wird.",
                    "Konfiguriere SMTP mit STARTTLS, damit E-Mail-Bestätigungen und Passwort-Wiederherstellung funktionieren. Teste beide E-Mail-Wege mit einem Testkonto.",
                    "Starte den Stack, lege den ersten Admin und das Projekt in der Konsole an und wende appwrite.config.json an. Führe danach nur die Migrationen aus, deren Attribute auf deiner Installation fehlen; sie sind additiv und erneut ausführbar.",
                    "Registriere die Web-Domain unter Overview → Platforms → Web. Ohne passende Plattform schlagen Browser- und OAuth-Abläufe an CORS beziehungsweise Redirect-Prüfungen fehl.",
                ],
            },
            {
                id: "umgebung",
                title: "3. Next.js-Umgebung und Build-Verhalten",
                paragraphs: [
                    "Nutze deploy/self-hosted.env.example als Checkliste. Serverseitige Appwrite-Adresse, Projekt-ID und API-Schlüssel dürfen nicht mit Browserwerten verwechselt werden. NEXT_PUBLIC_-Variablen werden beim Build in das Client-Bundle eingebettet; nach ihrem Wechsel brauchst du einen vollständigen Rebuild ohne Cache, nicht nur einen Container-Neustart.",
                    "Für MCP muss NEXT_PUBLIC_APP_URL die exakte öffentliche Herkunft sein und NEXT_PUBLIC_RECHLY_MCP_ENABLED vor dem Build gesetzt sein. Optionale Module wie Workspace folgen demselben Muster und brauchen zusätzlich ihre Migration. Setze Secrets über die Hosting-Umgebung, niemals im Git-Repository.",
                ],
                bullets: [
                    "Rotiere Server-API-Schlüssel, wenn Mitarbeitende oder Dienstleister Zugriff hatten.",
                    "Prüfe nach jedem Domainwechsel Plattform-Eintrag, OAuth-Rücksprungadressen und MCP-Discovery in einem privaten Browserfenster.",
                    "Halte Build- und Laufzeitwerte für NEXT_PUBLIC_-Variablen synchron, damit Browser und Server keine unterschiedlichen Installationen sehen.",
                ],
            },
            {
                id: "backups-updates",
                title: "4. Verschlüsselte Backups und Updates",
                steps: [
                    "Erzeuge ein age-Schlüsselpaar. Nur der öffentliche Empfängerschlüssel gehört in die Backup-Konfiguration auf dem Server; der private Schlüssel bleibt offline im Passwortmanager.",
                    "Installiere das Backup-Skript mit Ausführungsrechten nur für den Betreiber und plane es per Cron. Ein Lauf bündelt Datenbank-Dump, Upload-Volume und die Appwrite-Konfiguration verschlüsselt und kann optional per SFTP auslagern.",
                    "Teste eine Entschlüsselung und Wiederherstellung auf einem separaten System, bevor du dich auf die Sicherung verlässt. Notiere, welche Versionen und Schlüssel zusammengehören.",
                    "Vor jedem Rechly- oder Appwrite-Update: Backup auslösen, Release-Hinweise und Migrationsskripte lesen, auf Staging testen und erst danach Produktion umstellen.",
                    "Mache einen Rollback-Pfad ausdrücklich: vorheriges Image beziehungsweise vorherigen Commit, Datenbankstand und Zeitpunkt festhalten. Schema-Migrationen sind additiv gedacht, aber ein getestetes Backup bleibt die verlässliche Rückfallposition.",
                ],
            },
            {
                id: "betrieb-pruefen",
                title: "5. Betriebsprüfung nach jeder Änderung",
                bullets: [
                    "Startseite, Registrierung, Anmeldung, Passwort-Wiederherstellung und E-Mail-Bestätigung funktionieren mit einem Testkonto.",
                    "Ein Testkunde, ein Produkt und ein Rechnungsentwurf lassen sich erzeugen; PDF, ZUGFeRD und XRechnung lassen sich exportieren.",
                    "MCP-Discovery liefert den richtigen Aussteller, ein unautorisierter MCP-Aufruf liefert 401, und die Domainprüfung beziehungsweise der Connector funktioniert, falls MCP aktiv ist.",
                    "Speicherplatz, Containerzustand, Appwrite-Worker und application logs zeigen keine wiederkehrenden Schreibfehler. Richte eine Warnung deutlich vor 100 % Festplattennutzung ein.",
                    "Backup-Zeitstempel und Offsite-Kopie sind aktuell; eine Rücksicherung wurde mindestens einmal geübt.",
                ],
                paragraphs: [
                    "Bei einer Migration helfen ein read-only JSONL-Export und der Vergleich von Nutzerzahlen, Zeilen, Hashes und Eigentümern. Da offizielle Appwrite-Migrationen Zeitstempel zurücksetzen können, steht ein Reparaturskript bereit, das die ursprünglichen UTC-Zeitstempel aus dem Export wiederherstellt.",
                ],
            },
        ],
        related: ["datensicherung-und-umzug", "ki-assistenten-verbinden", "desktop-app"],
    },
];
