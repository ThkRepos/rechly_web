"use client";

import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import { getContactEmail } from "@/lib/env";
import type { Operator } from "@/lib/server/operator";

/**
 * Google Analytics only loads when an instance sets this ID and the visitor
 * consents (ConsentAnalytics). rechly.de sets none, so the analytics section
 * is shown only to self-hosted instances that turn it on.
 */
const analyticsConfigured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID);

interface Section {
    title: string;
    paragraphs?: string[];
    items?: string[];
    after?: string[];
}

const content: Record<"de" | "en", { title: string; sections: Section[]; analytics: Section; lastUpdated: string }> = {
    de: {
        title: "Datenschutzerklärung",
        sections: [
            {
                title: "1. Datenschutz auf einen Blick",
                paragraphs: [
                    "Diese Datenschutzerklärung erklärt, welche personenbezogenen Daten bei der Nutzung von Rechly verarbeitet werden, wozu und wo. Rechly ist kostenlos und Open Source. Wir zeigen keine Werbung, verkaufen keine Daten und setzen keine Analyse- oder Tracking-Werkzeuge ein.",
                ],
            },
            {
                title: "2. Verantwortlicher",
                paragraphs: [
                    "Verantwortlich für die Datenverarbeitung ist der Betreiber dieses Open-Source-Projekts (siehe Impressum).",
                ],
            },
            {
                title: "3. Welche Daten wir verarbeiten",
                items: [
                    "Kontodaten: E-Mail-Adresse, Name (falls angegeben) und Passwort (nur als sicherer Hash gespeichert).",
                    "Inhalte, die du selbst eingibst: Firmendaten, Kunden, Produkte, Rechnungen, Angebote, Ausgaben mit hochgeladenen Belegen, importierte Bankumsätze, Zeiterfassung, Projekte und Termine.",
                    "Technische Daten: Beim Aufruf der Seiten verarbeitet der Server deine IP-Adresse und Browserangaben, damit er die Seite ausliefern kann. Zum Schutz vor Missbrauch (Begrenzung von Anmelde- und Formularversuchen) wird die IP-Adresse kurzzeitig im Arbeitsspeicher gehalten und nicht dauerhaft gespeichert.",
                ],
                after: [
                    "Rechtsgrundlagen sind Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung von Rechly) und Art. 6 Abs. 1 lit. f DSGVO (sicherer Betrieb).",
                ],
            },
            {
                title: "4. Hosting und Auftragsverarbeiter",
                paragraphs: [
                    "Die Rechly-Webanwendung sowie die zugehörige Appwrite-Datenbank- und Speicherinstanz laufen auf einem eigenen Server der Hetzner Online GmbH in deren Rechenzentrum in Helsinki (Finnland). Alle Anwendungsdaten (Konten, Kunden, Rechnungen und Belege) bleiben damit in der EU.",
                    "Transaktionale E-Mails (z. B. Bestätigungs-, Termin- und Passwort-zurücksetzen-E-Mails) versenden wir über den US-Anbieter Resend, ohne Öffnungs- oder Klick-Tracking. Der Versand läuft über dessen EU-Region (Irland). Resend verarbeitet Daten nach eigenen Angaben auch in den USA; die Übermittlung stützt sich auf die EU-Standardvertragsklauseln und auf die Zertifizierung von Resend nach dem EU-US Data Privacy Framework.",
                    // Evidence: DPA with Hetzner Online GmbH under Art. 28 GDPR, concluded 13.12.2026 (held by the operator); Resend DPA at resend.com/legal/dpa (part of its terms, sections 6 and 11).
                    "Mit der Hetzner Online GmbH haben wir einen Auftragsverarbeitungsvertrag nach Art. 28 DSGVO geschlossen. Für Resend gilt dessen Auftragsverarbeitungsvereinbarung (Data Processing Addendum), die Bestandteil der Nutzungsbedingungen von Resend ist.",
                ],
            },
            {
                title: "5. Cookies und lokale Speicherung",
                paragraphs: [
                    "Wir setzen nur technisch notwendige Speicher ein: ein Sitzungs-Cookie für die Anmeldung sowie Einträge im lokalen Speicher deines Browsers für Sprache, Darstellung des Dashboards und deine Cookie-Einstellungen. Analyse-, Tracking- oder Werbe-Cookies verwenden wir nicht, auch kein Google Analytics. Rechtsgrundlage ist § 25 Abs. 2 TDDDG.",
                ],
            },
            {
                title: "6. Optionale Funktionen mit Drittanbietern",
                paragraphs: ["Die folgenden Funktionen sind freiwillig. Daten werden nur übertragen, wenn du sie nutzt:"],
                items: [
                    "KI-Assistent: Wenn du ihn in den Einstellungen mit einem eigenen API-Schlüssel aktivierst, sendet unser Server die Inhalte deiner Anfrage (z. B. Text oder ein Beleg für die Belegerkennung) an den von dir gewählten Anbieter (OpenAI, Anthropic, Google Gemini, Mistral, xAI oder OpenRouter). Dort gelten dessen Datenschutzbedingungen. Mit Ollama auf deinem eigenen Server verlassen die Daten deine Umgebung nicht. Dein API-Schlüssel wird verschlüsselt gespeichert.",
                    "Verbindung mit KI-Assistenten (MCP), z. B. ChatGPT oder Claude: Wenn du einen Assistenten verbindest, kann er im Rahmen der erteilten Berechtigung deine Rechly-Daten lesen und, falls erlaubt, Entwürfe anlegen. Schreibaktionen und PDF-Abrufe werden protokolliert (Werkzeug, Zeitpunkt, Erfolg). Du kannst die Verbindung jederzeit trennen.",
                    "Prüfung der USt-IdNr.: Die eingegebene Nummer wird zur Prüfung an das MIAS/VIES-System der EU-Kommission übermittelt.",
                    "Freigabelinks für Rechnungen: Wer den Link kennt, kann die Rechnung ansehen. Du kannst Links jederzeit deaktivieren.",
                    "Video-Tutorials von YouTube: Auf einigen Seiten (z. B. unter /tutorials) zeigen wir Videos unseres YouTube-Kanals. Bis du auf Abspielen klickst, wird nur ein Vorschaubild von unserem eigenen Server geladen und keine Verbindung zu YouTube aufgebaut. Erst nach dem Klick lädt dein Browser den Player im erweiterten Datenschutzmodus von youtube-nocookie.com. Dabei erhält die Google Ireland Limited (Gordon House, Barrow Street, Dublin 4, Irland) u. a. deine IP-Adresse und Informationen über deinen Browser; Google kann Daten auch in die USA übermitteln und beim Abspielen Daten auf deinem Gerät speichern. Rechtsgrundlage ist deine Einwilligung durch den Klick (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG). Es gilt die Datenschutzerklärung von Google: https://policies.google.com/privacy",
                ],
            },
            {
                title: "7. Online-Terminbuchung",
                paragraphs: [
                    "Wenn du über eine Rechly-Buchungsseite einen Termin buchst, ist der jeweilige Betrieb für deine Daten verantwortlich; Rechly verarbeitet sie nur in dessen Auftrag. Verarbeitet werden Name, E-Mail-Adresse, optional Telefonnummer und Nachricht sowie der gebuchte Termin. Du erhältst Bestätigungs- und Erinnerungs-E-Mails (über Resend) und einen Link, mit dem du den Termin verschieben oder absagen kannst. Für Auskunft oder Löschung wende dich bitte an den Betrieb (siehe dessen Impressum auf der Buchungsseite).",
                ],
            },
            {
                title: "8. Speicherdauer",
                paragraphs: [
                    "Deine Daten bleiben gespeichert, bis du sie löschst oder dein Konto löschst. Gastzugänge werden nach 24 Stunden automatisch gelöscht. Gesetzliche Aufbewahrungspflichten für deine Rechnungen (z. B. nach GoBD) liegen bei dir. Exportiere deine Unterlagen daher, bevor du sie löschst.",
                ],
            },
            {
                title: "9. Deine Rechte",
                paragraphs: [
                    "Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Kontaktiere uns dazu über die im Impressum genannte E-Mail-Adresse. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO).",
                ],
            },
            {
                title: "10. Selbstständige Konto- und Datenlöschung",
                paragraphs: [
                    "Du kannst dein Konto und sämtliche zugehörigen Daten (Rechnungen, Angebote, Kunden, Produkte, Ausgaben, Belege und Einstellungen) jederzeit selbstständig in den Kontoeinstellungen („Einstellungen → Konto → Konto löschen“) mit einem Klick sofort und unwiderruflich löschen – ohne manuelle Prüfung oder Wartezeit.",
                ],
            },
            {
                title: "11. Benachrichtigung bei pausierten Registrierungen",
                paragraphs: [
                    "Wenn neue Registrierungen vorübergehend pausiert sind, kannst du dich mit deiner E-Mail-Adresse eintragen, um einmalig informiert zu werden, sobald sie wieder möglich sind. Wir senden dir zuerst eine Bestätigungs-E-Mail (Double-Opt-in) über Resend (siehe Abschnitt 4). Gespeichert wird deine Adresse erst, nachdem du den Link darin geöffnet hast; ohne Bestätigung wird nichts gespeichert. Rechtsgrundlage ist deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO. Wir verwenden die Adresse nur für diese eine Benachrichtigung und löschen sie nach dem Versand dieser Benachrichtigung. Du kannst deine Einwilligung jederzeit widerrufen, über den Löschlink in der E-Mail oder per Nachricht an die im Impressum genannte Adresse; die bis dahin erfolgte Verarbeitung bleibt rechtmäßig.",
                ],
            },
        ],
        analytics: {
            title: "Optionale Analyse (nur auf dieser Instanz aktiviert)",
            paragraphs: [
                "Der Betreiber dieser Instanz hat Google Analytics (Google Ireland Limited) eingerichtet. Es wird nur mit deiner ausdrücklichen Einwilligung geladen, um Seitenaufrufe und die technische Qualität zu messen. Dabei können Geräte- und Browserinformationen, aufgerufene Seiten, gekürzte IP-Informationen und Online-Kennungen verarbeitet werden. Google-Signale und Werbepersonalisierung sind deaktiviert. Rechtsgrundlage ist deine Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG. Du kannst sie jederzeit in den Cookie-Einstellungen widerrufen. Für mögliche Übermittlungen in die USA stützt sich Google auf das EU-US Data Privacy Framework und, soweit erforderlich, auf EU-Standardvertragsklauseln.",
            ],
        },
        lastUpdated: "Stand: Dezember 2026",
    },
    en: {
        title: "Privacy Policy",
        sections: [
            {
                title: "1. Privacy at a Glance",
                paragraphs: [
                    "This privacy policy explains which personal data is processed when you use Rechly, why, and where. Rechly is free and open source. We show no ads, sell no data and use no analytics or tracking tools.",
                ],
            },
            {
                title: "2. Data Controller",
                paragraphs: ["The operator of this open-source project is responsible for data processing (see Imprint)."],
            },
            {
                title: "3. Data We Process",
                items: [
                    "Account data: email address, name (if provided) and password (stored only in hashed form).",
                    "Content you enter yourself: company details, customers, products, invoices, quotes, expenses with uploaded receipts, imported bank transactions, time tracking, projects and appointments.",
                    "Technical data: when you open a page, the server processes your IP address and browser details to deliver it. To prevent abuse (limiting login and form attempts), the IP address is kept briefly in memory and is not stored permanently.",
                ],
                after: [
                    "The legal bases are Article 6(1)(b) GDPR (providing Rechly) and Article 6(1)(f) GDPR (secure operation).",
                ],
            },
            {
                title: "4. Hosting and Processors",
                paragraphs: [
                    "The Rechly web application and its Appwrite database and storage instance run on our own server operated by Hetzner Online GmbH in its data center in Helsinki (Finland). All application data (accounts, customers, invoices and receipts) therefore stays in the EU.",
                    "Transactional emails (e.g. verification, appointment and password-reset messages) are sent via the US provider Resend, without open or click tracking. Sending runs through its EU region (Ireland). According to Resend, it also processes data in the United States; the transfer relies on the EU Standard Contractual Clauses and on Resend's certification under the EU-US Data Privacy Framework.",
                    "We have concluded a data processing agreement under Article 28 GDPR with Hetzner Online GmbH. For Resend, its Data Processing Addendum applies, which is part of Resend's terms of service.",
                ],
            },
            {
                title: "5. Cookies and Local Storage",
                paragraphs: [
                    "We only use technically necessary storage: a session cookie for login and entries in your browser's local storage for language, dashboard appearance and your cookie settings. We do not use analytics, tracking or advertising cookies, and no Google Analytics.",
                ],
            },
            {
                title: "6. Optional Features with Third Parties",
                paragraphs: ["The following features are optional. Data is only transferred when you use them:"],
                items: [
                    "AI assistant: if you enable it in the settings with your own API key, our server sends the content of your request (e.g. text or a receipt for receipt recognition) to the provider you chose (OpenAI, Anthropic, Google Gemini, Mistral, xAI or OpenRouter), whose privacy terms apply. With Ollama on your own server, the data stays in your environment. Your API key is stored encrypted.",
                    "Connecting AI assistants (MCP), e.g. ChatGPT or Claude: if you connect an assistant, it can read your Rechly data within the permission you grant and, if allowed, create drafts. Write actions and PDF downloads are logged (tool, time, success). You can disconnect at any time.",
                    "VAT ID check: the number you enter is sent to the European Commission's MIAS/VIES system for verification.",
                    "Invoice share links: anyone with the link can view the invoice. You can disable links at any time.",
                    "Video tutorials from YouTube: some pages (e.g. /tutorials) show videos from our YouTube channel. Until you click play, only a preview image is loaded from our own server and no connection to YouTube is made. Only after the click does your browser load the player in YouTube's privacy-enhanced mode (youtube-nocookie.com). Google Ireland Limited (Gordon House, Barrow Street, Dublin 4, Ireland) then receives, among other things, your IP address and information about your browser; Google may also transfer data to the USA and store data on your device during playback. The legal basis is your consent by clicking (Art. 6(1)(a) GDPR, § 25(1) TDDDG). Google's privacy policy applies: https://policies.google.com/privacy",
                ],
            },
            {
                title: "7. Online Appointment Booking",
                paragraphs: [
                    "If you book an appointment via a Rechly booking page, the business you book with is responsible for your data; Rechly processes it only on their behalf. This covers your name, email address, optionally phone number and message, and the booked appointment. You receive confirmation and reminder emails (via Resend) and a link to reschedule or cancel. For access or deletion requests, please contact the business (see its imprint on the booking page).",
                ],
            },
            {
                title: "8. Retention",
                paragraphs: [
                    "Your data is kept until you delete it or delete your account. Guest accounts are deleted automatically after 24 hours. Statutory retention obligations for your invoices (e.g. under GoBD) are your responsibility, so export your records before deleting them.",
                ],
            },
            {
                title: "9. Your Rights",
                paragraphs: [
                    "You have the right to access, rectification, erasure, restriction of processing, data portability and objection. Contact us via the email address listed in the Imprint. You can also lodge a complaint with a data protection supervisory authority (Article 77 GDPR).",
                ],
            },
            {
                title: "10. Self-Service Account and Data Deletion",
                paragraphs: [
                    "You can immediately and permanently delete your account and all associated data (invoices, quotes, customers, products, expenses, receipts, and settings) yourself at any time in the account settings (\"Settings → Account → Delete Account\") with a single click, without manual review or waiting period.",
                ],
            },
            {
                title: "11. Notification when sign-ups are paused",
                paragraphs: [
                    "While new sign-ups are temporarily paused, you can enter your e-mail address to be told once when they are possible again. We first send you a confirmation e-mail (double opt-in) via Resend (see section 4). Your address is stored only after you have opened the link in it; without confirmation nothing is stored. The legal basis is your consent under Art. 6(1)(a) GDPR. We use the address only for this one notification and delete it after sending that notification. You can withdraw your consent at any time using the removal link in the e-mail or by writing to the address in the imprint; processing until then remains lawful.",
                ],
            },
        ],
        analytics: {
            title: "Optional Analytics (enabled on this instance only)",
            paragraphs: [
                "The operator of this instance has set up Google Analytics (Google Ireland Limited). It is loaded only with your explicit consent, to measure page views and technical quality. Device and browser information, visited pages, shortened IP information and online identifiers may be processed. Google Signals and advertising personalization are disabled. Processing is based on your consent under Article 6(1)(a) GDPR and applicable cookie law. You can withdraw consent at any time in Cookie Settings. For potential transfers to the United States, Google relies on the EU-US Data Privacy Framework and, where required, EU Standard Contractual Clauses.",
            ],
        },
        lastUpdated: "Last updated: December 2026",
    },
};

/** Section 2 names the operator directly when the instance has set one. */
function controllerText(language: "de" | "en", operator: Operator): string {
    const where = [operator.name, ...operator.addressLines].join(", ");
    return language === "de"
        ? `Verantwortlich für die Datenverarbeitung ist ${where}, E-Mail: ${getContactEmail()} (siehe auch Impressum).`
        : `The controller responsible for data processing is ${where}, email: ${getContactEmail()} (see also Imprint).`;
}

export default function DatenschutzClient({ operator }: { operator: Operator | null }) {
    const { language } = useLanguage();
    const t = content[language];
    const withController = operator
        ? t.sections.map((section, index) => (index === 1 ? { ...section, paragraphs: [controllerText(language, operator)] } : section))
        : t.sections;
    const sections = analyticsConfigured ? [...withController, t.analytics] : withController;

    return (
        <div style={{ minHeight: "100vh", background: "#fff" }}>
            <Navbar />

            <main
                style={{
                    paddingTop: 100,
                    paddingBottom: 60,
                    paddingLeft: 24,
                    paddingRight: 24,
                    maxWidth: 700,
                    margin: "0 auto",
                }}
            >
                <Card className="legal-prose" style={{ borderRadius: 10 }}>
                    <CardContent>
                        <h1 className="text-3xl font-bold" style={{ marginBottom: 24 }}>
                            {t.title}
                        </h1>

                        {sections.map((section) => (
                            <section key={section.title} id={/^11\./.test(section.title) ? "warteliste" : undefined}>
                                <h2>{section.title}</h2>
                                {section.paragraphs?.map((text) => (
                                    <p key={text} style={{ fontSize: 15 }}>
                                        {text}
                                    </p>
                                ))}
                                {section.items && (
                                    <ul style={{ fontSize: 15, paddingLeft: 20, listStyle: "disc" }}>
                                        {section.items.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                )}
                                {section.after?.map((text) => (
                                    <p key={text} style={{ fontSize: 15 }}>
                                        {text}
                                    </p>
                                ))}
                            </section>
                        ))}

                        <span
                            className="text-muted-foreground"
                            style={{
                                fontSize: 13,
                                marginTop: 24,
                                display: "block",
                            }}
                        >
                            {t.lastUpdated}
                        </span>
                    </CardContent>
                </Card>
            </main>

            <Footer />
        </div>
    );
}
