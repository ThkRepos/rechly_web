"use client";

import { useState } from "react";
import Link from "next/link";
import {
    ArrowRight,
    ArrowUpRight,
    Bot,
    Check,
    ChevronDown,
    ClipboardList,
    Copy,
    Eye,
    FileText,
    KeyRound,
    Landmark,
    LockKeyhole,
    MessageSquareText,
    PenLine,
    Receipt,
    ShieldCheck,
    UserRound,
} from "lucide-react";
import Footer from "@/components/landing/Footer";
import Navbar from "@/components/landing/Navbar";
import { useLanguage } from "@/contexts/LanguageContext";
import { CHATGPT_APP_URL, CLAUDE_CONNECTOR_URL, getSiteUrl } from "@/lib/env";
import { mcpFaqsDe, mcpFaqsEn } from "@/lib/mcp-faq";
import s from "./mcp.module.css";

type Pair = [string, string];
type ClientKey = "chatgpt" | "claude" | "grok" | "gemini" | "token";

const capabilities: Array<{
    icon: React.ElementType;
    title: Pair;
    text: Pair;
    scope: Pair;
    write?: boolean;
}> = [
    {
        icon: MessageSquareText,
        title: ["Offene Posten verstehen", "Understand what is outstanding"],
        text: ["Frag nach unbezahlten oder überfälligen Rechnungen, Kunden, Angeboten und bisherigen Umsätzen. Der Assistent ruft nur die Daten ab, die er für deine Frage braucht, und erklärt sie im Zusammenhang.", "Ask about unpaid or overdue invoices, clients, quotes and past revenue. The assistant retrieves only the data needed for your question and explains it in context."],
        scope: ["Lesen", "Read"],
    },
    {
        icon: PenLine,
        title: ["Entwürfe vorbereiten", "Prepare drafts"],
        text: ["Lege Kunden und Produkte an und erstelle Rechnungsentwürfe im Dialog. Rechly validiert Pflichtfelder, Steuersätze und Summen und vergibt die nächste fortlaufende Rechnungsnummer wie in der Web-App.", "Create clients and products and prepare draft invoices in conversation. Rechly validates required fields, tax rates and totals and allocates the next sequential invoice number just as in the web app."],
        scope: ["Schreiben", "Write"],
        write: true,
    },
    {
        icon: FileText,
        title: ["PDF direkt im Chat", "PDFs right in chat"],
        text: ["Bitte einfach um die PDF zu einer Rechnung. Rechly erzeugt die ZUGFeRD-Datei serverseitig und liefert sie als Datei und als 15 Minuten gültigen, signierten Download-Link.", "Ask for an invoice PDF. Rechly generates the ZUGFeRD file on the server and returns it as a file and as a signed download link valid for 15 minutes."],
        scope: ["Lesen", "Read"],
    },
    {
        icon: Landmark,
        title: ["Zahlungsstatus mit Kontrolle", "Payment status with control"],
        text: ["Bevor eine Rechnung auf versendet, bezahlt oder storniert wechselt, zeigt der Assistent Nummer und Betrag in einer Vorschau. Erst deine ausdrückliche Bestätigung führt die Änderung aus.", "Before an invoice moves to sent, paid or cancelled, the assistant previews its number and amount. The change runs only after your explicit confirmation."],
        scope: ["Schreiben", "Write"],
        write: true,
    },
    {
        icon: Receipt,
        title: ["Ausgaben unterwegs erfassen", "Capture expenses on the go"],
        text: ["Diktiere Lieferant, Betrag, Datum und Kategorie. Rechly berechnet Netto- und Steuerbetrag. Den Originalbeleg ergänzt und verwahrst du weiterhin geordnet in Rechly.", "Dictate vendor, amount, date and category. Rechly calculates the net and VAT amounts. You still add and retain the original receipt in Rechly."],
        scope: ["Schreiben", "Write"],
        write: true,
    },
    {
        icon: ClipboardList,
        title: ["Nachvollziehbar arbeiten", "Work with an audit trail"],
        text: ["Schreibende MCP-Aktionen und PDF-Abrufe werden serverseitig mit Konto, App, Werkzeug, Ziel und Ergebnis protokolliert. So lässt sich später nachvollziehen, welche Verbindung eine Änderung ausgelöst hat.", "Write actions and PDF exports are logged on the server with account, app, tool, target and outcome, so you can trace which connection caused a change."],
        scope: ["Kontrolle", "Control"],
    },
];

const workflows: Array<{ label: Pair; title: Pair; prompt: Pair; text: Pair }> = [
    {
        label: ["Täglicher Überblick", "Daily overview"],
        title: ["Offene Rechnungen priorisieren", "Prioritise open invoices"],
        prompt: ["„Welche meiner gesendeten Rechnungen sind seit mehr als 30 Tagen fällig? Sortiere nach Betrag und nenne Kunde, Nummer und Fälligkeit.“", "“Which sent invoices have been due for more than 30 days? Sort by amount and include client, number and due date.”"],
        text: ["Der Assistent liest die passenden Rechnungen und macht aus einer Liste eine verständliche Prioritätenübersicht. Für Mahnungen oder Kundenkontakt springst du anschließend direkt in Rechly.", "The assistant retrieves matching invoices and turns the list into a clear set of priorities. Jump into Rechly for reminders or contacting the client."],
    },
    {
        label: ["Vom Gespräch zum Entwurf", "From conversation to draft"],
        title: ["Rechnung diktieren, in Rechly prüfen", "Dictate an invoice, review it in Rechly"],
        prompt: ["„Erstelle einen Entwurf für Studio Nord: 6 Stunden Beratung zu je 95 € netto und eine Reisekostenpauschale von 40 €, jeweils 19 % Umsatzsteuer.“", "“Create a draft for Studio Nord: 6 hours of consulting at €95 net each and a €40 travel allowance, both at 19% VAT.”"],
        text: ["Rechly sucht den Kunden, erstellt einen Entwurf mit der nächsten Nummer und berechnet alle Summen serverseitig. Du prüfst den Entwurf, bevor irgendetwas versendet wird.", "Rechly finds the client, creates a draft with the next number and calculates all totals on the server. You review it before anything is sent."],
    },
    {
        label: ["Dokument teilen", "Share a document"],
        title: ["PDF prüfen und herunterladen", "Review and download the PDF"],
        prompt: ["„Gib mir die PDF zur neuesten Rechnung und fass Empfänger, Positionen und Endbetrag zusammen.“", "“Give me the PDF for my latest invoice and summarise the recipient, line items and total.”"],
        text: ["Rechly erzeugt die ZUGFeRD-PDF serverseitig. Du erhältst je nach App die Datei im Chat und einen signierten, kurzlebigen Download-Link für deinen Browser.", "Rechly generates the ZUGFeRD PDF on the server. Depending on the app, you receive the file in chat and a short-lived signed download link for your browser."],
    },
    {
        label: ["Monatsabschluss vorbereiten", "Prepare month-end"],
        title: ["Zahlen mit Belegen abgleichen", "Reconcile the numbers"],
        prompt: ["„Fasse diesen Monat zusammen: bezahlte und offene Rechnungen, die größten offenen Beträge und alle erfassten Ausgaben. Zeige die Rechnungsnummern hinter jeder Summe.“", "“Summarise this month: paid and open invoices, the largest outstanding amounts and recorded expenses. Show the invoice numbers behind each total.”"],
        text: ["Die KI bereitet die Arbeitsansicht vor. Der Abgleich mit Kontoauszug, Originalbelegen und deiner Steuerlogik bleibt bewusst ein geprüfter Schritt in Rechly.", "AI prepares the working view. Reconciliation with bank statements, original receipts and your tax treatment deliberately remains a reviewed step in Rechly."],
    },
];

const connectGuides: Record<ClientKey, { label: string; title: Pair; intro: Pair; steps: Pair[]; note: Pair }> = {
    chatgpt: {
        label: "ChatGPT",
        title: ["ChatGPT verbinden", "Connect ChatGPT"],
        intro: ["Am einfachsten installierst du die Rechly-App über „In ChatGPT installieren“ oben auf dieser Seite. Für eine eigene Rechly-Installation fügst du Rechly als eigenen MCP-Server hinzu. Die Anmeldung erfolgt in beiden Fällen über Rechly im Browser.", "The easiest way is the Rechly app via “Add to ChatGPT” at the top of this page. For your own Rechly installation, add Rechly as a custom MCP server. Either way, sign-in happens through Rechly in your browser."],
        steps: [
            ["Öffne die Rechly-App in ChatGPT und installiere sie. Für eine eigene Installation öffnest du stattdessen die Connector-Einstellungen und wählst die Option für einen eigenen MCP-Server.", "Open the Rechly app in ChatGPT and install it. For your own installation, open connector settings instead and choose the option for a custom MCP server."],
            ["Trage als Name „Rechly“ und als URL die MCP-Adresse aus dieser Seite ein.", "Enter “Rechly” as the name and the MCP address from this page as the URL."],
            ["Wähle Verbinden beziehungsweise OAuth. Erfinde keinen API-Schlüssel für die Standardverbindung.", "Choose Connect or OAuth. Do not invent an API key for the standard connection."],
            ["Melde dich auf rechly.de an, prüfe App und Rechte und bestätige mit Erlauben.", "Sign in at rechly.de, check the app and permissions, then confirm with Allow."],
            ["Frage in einem neuen Chat: „Welches Rechly-Konto ist verbunden?“", "Ask in a new chat: “Which Rechly account is connected?”"],
        ],
        note: ["Menünamen und der Entwicklermodus können je nach Tarif, Workspace-Richtlinie und ChatGPT-Version abweichen.", "Menu names and developer mode can vary by plan, workspace policy and ChatGPT version."],
    },
    claude: {
        label: "Claude",
        title: ["Claude verbinden", "Connect Claude"],
        intro: ["Am einfachsten fügst du den Rechly-Connector über „In Claude hinzufügen“ oben auf dieser Seite aus dem Connector-Verzeichnis von Claude hinzu. Für eine eigene Rechly-Installation legst du einen benutzerdefinierten Connector an. Die Anmeldung läuft über OAuth; ein Token ist nur eine Alternative für Clients mit Header-Feld.", "The easiest way is the Rechly connector from Claude's connector directory via “Add to Claude” at the top of this page. For your own Rechly installation, add a custom connector. Sign-in uses OAuth; a token is only an alternative for clients with a header field."],
        steps: [
            ["Öffne den Rechly-Connector im Claude-Verzeichnis und füge ihn hinzu. Für eine eigene Installation öffnest du stattdessen Customize → Connectors.", "Open the Rechly connector in Claude's directory and add it. For your own installation, open Customize → Connectors instead."],
            ["Für eine eigene Installation: Wähle Add custom connector.", "For your own installation: choose Add custom connector."],
            ["Trage „Rechly“ und die MCP-Adresse ein und speichere den Connector.", "Enter “Rechly” and the MCP address, then save the connector."],
            ["Wähle Connect, melde dich bei Rechly an und bestätige die Berechtigungen.", "Choose Connect, sign in to Rechly and confirm the permissions."],
            ["Erwähne Rechly in deiner ersten Frage oder wähle den Connector aus, falls Claude ihn nicht automatisch nutzt.", "Mention Rechly in your first prompt or select the connector if Claude does not use it automatically."],
        ],
        note: ["In Team- oder Enterprise-Arbeitsbereichen muss ein Eigentümer den Connector gegebenenfalls zuerst für die Organisation hinzufügen.", "In Team or Enterprise workspaces, an owner may first need to add the connector for the organization."],
    },
    grok: {
        label: "Grok",
        title: ["Grok verbinden", "Connect Grok"],
        intro: ["Grok nimmt eigene MCP-Server über seine Connector-Verwaltung auf. Nach der URL führt dich die OAuth-Anmeldung zu Rechly zurück.", "Grok accepts custom MCP servers through its connector management. After entering the URL, its OAuth flow takes you to Rechly and back."],
        steps: [
            ["Öffne grok.com/connectors am Computer.", "Open grok.com/connectors on your computer."],
            ["Wähle New Connector und dann Custom.", "Choose New Connector, then Custom."],
            ["Trage die MCP-Adresse ein und speichere den Eintrag.", "Enter the MCP address and save the entry."],
            ["Starte die Verbindung, melde dich bei Rechly an und erlaube den Zugriff.", "Start the connection, sign in to Rechly and allow access."],
            ["Teste mit einer Lesefrage zu offenen Rechnungen.", "Test it with a read-only question about open invoices."],
        ],
        note: ["Bezeichnungen und Verfügbarkeit können je nach Grok-Version und Konto abweichen.", "Labels and availability can vary by Grok version and account."],
    },
    gemini: {
        label: "Gemini",
        title: ["Gemini verbinden", "Connect Gemini"],
        intro: ["Google richtet benutzerdefinierte Connected Apps in der Gemini-Web-App ein. Danach kann die Verbindung auch mobil erscheinen.", "Google configures custom Connected Apps in the Gemini web app. The connection can then also appear on mobile."],
        steps: [
            ["Öffne gemini.google.com am Computer.", "Open gemini.google.com on your computer."],
            ["Gehe zu Einstellungen → Connected Apps und öffne den Bereich für eigene Apps.", "Go to Settings → Connected Apps and open the custom apps area."],
            ["Wähle „Add a custom app“ beziehungsweise das Eingabefeld für einen eigenen App-Link.", "Choose “Add a custom app” or the input for a custom app link."],
            ["Füge die MCP-Adresse ein, wähle Weiter und folge der Rechly-Anmeldung.", "Paste the MCP address, continue, and follow the Rechly sign-in."],
            ["Wähle Rechly bei Bedarf mit @ in deiner Anfrage aus.", "Select Rechly with @ in your prompt when needed."],
        ],
        note: ["Google begrenzt Custom Apps derzeit unter anderem auf persönliche Konten, aktivierte Gemini-History, Englisch und Nutzerinnen und Nutzer ab 18 Jahren in den USA. Prüfe die aktuellen Voraussetzungen, wenn der Menüpunkt fehlt.", "Google currently limits custom apps to personal accounts, Gemini History turned on, English, and users aged 18+ in the US, among other requirements. Check the current requirements if the menu is missing."],
    },
    token: {
        label: "Token / andere Clients",
        title: ["Andere MCP-Clients und persönliche Token", "Other MCP clients and personal tokens"],
        intro: ["Jeder Client mit Remote-MCP über Streamable HTTP kann dieselbe Adresse nutzen. OAuth ist bevorzugt; ein persönliches Token ist die Alternative für Clients mit Authorization-Header.", "Any client with remote MCP over Streamable HTTP can use the same address. OAuth is preferred; a personal token is the alternative for clients with an Authorization header."],
        steps: [
            ["Erstelle unter KI & MCP ein persönliches Token für genau diesen Client. Wähle nur Lesen, wenn keine Änderung nötig ist.", "Create a personal token for exactly this client under AI & MCP. Choose read-only unless changes are required."],
            ["Kopiere das Token sofort; es wird nicht erneut angezeigt.", "Copy the token immediately; it is never shown again."],
            ["Trage die MCP-Adresse und den Header Authorization: Bearer DEIN-TOKEN nur in den Connector-Einstellungen ein.", "Enter the MCP address and the header Authorization: Bearer YOUR-TOKEN only in connector settings."],
            ["Sende das Token niemals in einer Chatnachricht, einem Screenshot oder Supportticket.", "Never send the token in a chat message, screenshot or support ticket."],
            ["Widerrufe ungenutzte Token regelmäßig in Rechly.", "Revoke unused tokens regularly in Rechly."],
        ],
        note: ["Ein Token ist ein Passwort für diese Schnittstelle. Eine Person mit dem Token kann alle freigegebenen Werkzeuge in deinem Konto verwenden.", "A token is a password for this interface. Anyone holding it can use every approved tool in your account."],
    },
};

const tools: Array<[string, Pair, "read" | "write"]> = [
    ["whoami", ["Verbundenes Konto anzeigen", "Show the connected account"], "read"],
    ["list_invoices", ["Rechnungen filtern und auflisten", "Filter and list invoices"], "read"],
    ["get_invoice", ["Rechnung mit Positionen laden", "Load an invoice with line items"], "read"],
    ["get_invoice_pdf", ["ZUGFeRD-PDF und Datei abrufen", "Get a ZUGFeRD PDF link and file"], "read"],
    ["list_clients", ["Kunden suchen und auflisten", "Search and list clients"], "read"],
    ["list_products", ["Produkte und Preise auflisten", "List products and prices"], "read"],
    ["list_offers", ["Angebote auflisten", "List quotes"], "read"],
    ["list_expenses", ["Ausgaben auflisten", "List expenses"], "read"],
    ["get_stats", ["Statuszahlen und Beträge zusammenfassen", "Summarise counts and amounts"], "read"],
    ["create_client", ["Kunden anlegen", "Create a client"], "write"],
    ["create_product", ["Produkt oder Leistung anlegen", "Create a product or service"], "write"],
    ["create_invoice", ["Rechnungsentwurf erstellen", "Create a draft invoice"], "write"],
    ["update_invoice_draft", ["Rechnungsentwurf ändern (nur Entwürfe)", "Edit a draft invoice (drafts only)"], "write"],
    ["create_expense", ["Ausgabe erfassen", "Record an expense"], "write"],
    ["set_invoice_status", ["Status nach Vorschau und Bestätigung ändern", "Change status after preview and confirmation"], "write"],
];

export default function McpClient() {
    const { language } = useLanguage();
    const l = (pair: Pair) => (language === "de" ? pair[0] : pair[1]);
    const tx = (de: string, en: string) => (language === "de" ? de : en);
    const [activeClient, setActiveClient] = useState<ClientKey>("chatgpt");
    const [copied, setCopied] = useState(false);
    const siteUrl = getSiteUrl().replace(/\/$/, "");
    const endpoint = `${siteUrl}/api/mcp`;
    const faqs = language === "de" ? mcpFaqsDe : mcpFaqsEn;
    const activeGuide = connectGuides[activeClient];

    const copyEndpoint = async () => {
        try {
            await navigator.clipboard.writeText(endpoint);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopied(false);
        }
    };

    return (
        <div className={s.root} lang={language}>
            <a href="#inhalt" className={s.skip}>{tx("Zum Inhalt", "Skip to content")}</a>
            <Navbar reserveSpace />
            <main id="inhalt" tabIndex={-1}>
                <section className={[s.container, s.hero].join(" ")} aria-labelledby="mcp-title">
                    <div>
                        <nav aria-label={tx("Brotkrümelnavigation", "Breadcrumb")}>
                            <Link href="/" className={s.textLink}>{tx("Startseite", "Home")}</Link>
                            <span aria-hidden="true"> / </span><span aria-current="page">MCP</span>
                        </nav>
                        <p className={s.eyebrow} style={{ marginTop: 28 }}>{tx("Rechly MCP-Connector", "Rechly MCP connector")}</p>
                        <h1 id="mcp-title">
                            {tx("Dein Büro, ", "Your office, ")}<span>{tx("direkt im KI-Chat.", "right in AI chat.")}</span>
                        </h1>
                        <p className={s.lede}>
                            {tx(
                                "Verbinde Rechly sicher mit ChatGPT, Claude, Grok, Gemini oder einem anderen MCP-Client. Frage offene Rechnungen ab, lege Kunden und Rechnungsentwürfe an, erfasse Ausgaben und hole dir die passende ZUGFeRD-PDF – ohne die KI in Rechly selbst konfigurieren zu müssen.",
                                "Connect Rechly securely to ChatGPT, Claude, Grok, Gemini or another MCP client. Ask about open invoices, create clients and draft invoices, record expenses and fetch the matching ZUGFeRD PDF — without configuring AI inside Rechly itself.",
                            )}
                        </p>
                        <div className={s.actions}>
                            <a href={CHATGPT_APP_URL} target="_blank" rel="noopener noreferrer" className={s.button}>
                                {tx("In ChatGPT installieren", "Add to ChatGPT")} <ArrowUpRight size={18} aria-hidden="true" />
                            </a>
                            <a href={CLAUDE_CONNECTOR_URL} target="_blank" rel="noopener noreferrer" className={s.button}>
                                {tx("In Claude hinzufügen", "Add to Claude")} <ArrowUpRight size={18} aria-hidden="true" />
                            </a>
                            <Link href="#verbinden" className={s.buttonSecondary}>{tx("Andere KI verbinden", "Connect another AI")}</Link>
                        </div>
                        <div className={s.heroFacts} aria-label={tx("Vorteile", "Benefits")}>
                            <span><Check size={17} />{tx("Anmeldung mit Rechly", "Login with Rechly")}</span>
                            <span><Check size={17} />{tx("Lesen oder Schreiben freigeben", "Grant read or write access")}</span>
                            <span><Check size={17} />{tx("Jederzeit widerrufbar", "Revocable anytime")}</span>
                        </div>
                    </div>

                    <figure className={s.chatPanel} aria-label={tx("Beispiel-Chat mit Rechly", "Example chat with Rechly")}>
                        <div className={s.chatHeader}>
                            <div><strong>Rechly MCP</strong><small>{tx("Beispiel mit Musterdaten", "Example with sample data")}</small></div>
                            <span className={s.connected}>{tx("Verbunden", "Connected")}</span>
                        </div>
                        <div className={s.chatBody}>
                            <div className={`${s.message} ${s.userMessage}`}>
                                <span className={s.messageLabel}>{tx("Du", "You")}</span>
                                <p>{tx("Welche Rechnungen sind seit mehr als 30 Tagen offen? Erstelle danach einen Entwurf für Studio Nord über 6 Stunden Beratung zu je 95 €.", "Which invoices have been open for more than 30 days? Then create a draft for Studio Nord for 6 hours of consulting at €95 each.")}</p>
                            </div>
                            <div className={`${s.message} ${s.assistantMessage}`}>
                                <span className={s.messageLabel}>Rechly</span>
                                <p>{tx("Eine gesendete Rechnung ist überfällig: RE-2026-0018 an Studio Nord über 1.428 €. Ich habe außerdem den Entwurf RE-2026-0024 über 678,30 € erstellt. Du kannst ihn jetzt prüfen.", "One sent invoice is overdue: RE-2026-0018 to Studio Nord for €1,428. I also created draft RE-2026-0024 for €678.30. You can review it now.")}</p>
                                <div className={s.toolLine}><FileText size={15} /> list_invoices · create_invoice</div>
                            </div>
                            <div className={`${s.message} ${s.userMessage}`}>
                                <span className={s.messageLabel}>{tx("Du", "You")}</span>
                                <p>{tx("Gib mir bitte die PDF zum Entwurf.", "Please give me the PDF for the draft.")}</p>
                            </div>
                            <div className={`${s.message} ${s.assistantMessage}`}>
                                <span className={s.messageLabel}>Rechly</span>
                                <p>{tx("Die ZUGFeRD-PDF ist bereit. Der Download-Link ist aus Sicherheitsgründen 15 Minuten gültig.", "The ZUGFeRD PDF is ready. For security, the download link is valid for 15 minutes.")}</p>
                                <div className={s.toolLine}><FileText size={15} /> get_invoice_pdf</div>
                            </div>
                        </div>
                        <figcaption className={s.chatCaption}>{tx("So könnte ein Arbeitsablauf in deinem bevorzugten Assistenten aussehen.", "This is what a workflow can look like in your preferred assistant.")}</figcaption>
                    </figure>
                </section>

                <div className={s.providerStrip}>
                    <div className={[s.container, s.providerInner].join(" ")}>
                        <p>{tx("Ein Anschluss für die Assistenten, die du schon nutzt", "One connection for the assistants you already use")}</p>
                        {[
                            ["ChatGPT", ["Plugin oder eigener MCP-Server", "Plugin or custom MCP server"] as Pair],
                            ["Claude", ["Verzeichnis oder Custom Connector", "Directory or custom connector"] as Pair],
                            ["Grok", ["Custom Connector", "Custom connector"] as Pair],
                            ["Gemini", ["Custom Connected App", "Custom Connected App"] as Pair],
                        ].map(([name, note]) => (
                            <div className={s.provider} key={String(name)}><strong>{String(name)}</strong><span>{l(note as Pair)}</span></div>
                        ))}
                    </div>
                </div>

                <section className={[s.container, s.section].join(" ")} aria-labelledby="capabilities-title">
                    <div className={s.sectionHeader}>
                        <div>
                            <p className={s.sectionKicker}>{tx("Was der Assistent darf", "What the assistant may do")}</p>
                            <h2 id="capabilities-title">{tx("Mehr erledigen, ohne die Kontrolle abzugeben.", "Get more done without giving up control.")}</h2>
                        </div>
                        <p>{tx("Der Assistent erhält keinen Freifahrtschein. Er nutzt eng definierte Rechly-Werkzeuge, und du legst beim Verbinden fest, ob er nur lesen oder auch Entwürfe und Einträge erstellen darf.", "The assistant does not get a blank cheque. It uses narrowly defined Rechly tools, and you decide when connecting whether it may only read or also create drafts and records.")}</p>
                    </div>
                    <div className={s.capabilityLayout}>
                        <aside className={s.principle}>
                            <ShieldCheck size={30} aria-hidden="true" />
                            <h3>{tx("Kein KI-Schlüssel in Rechly nötig", "No AI key needed in Rechly")}</h3>
                            <p>{tx("Dein KI-Abo bleibt bei ChatGPT, Claude, Grok oder Gemini. Rechly stellt die geprüften Geschäftswerkzeuge bereit und kontrolliert jede Aktion auf dem Server. So musst du kein Modell, keinen API-Schlüssel und keine separaten KI-Kosten in Rechly verwalten.", "Your AI subscription stays with ChatGPT, Claude, Grok or Gemini. Rechly provides the checked business tools and controls every action on the server, so there is no model, API key or separate AI bill to manage in Rechly.")}</p>
                            <Link href="/hilfe/ki-assistenten-verbinden#sicherheit-datenschutz">{tx("Sicherheit im Detail", "Security in detail")} <ArrowRight size={16} aria-hidden="true" /></Link>
                        </aside>
                        <div className={s.capabilityRows}>
                            {capabilities.map((capability) => (
                                <article className={s.capabilityRow} key={capability.title[0]}>
                                    <span className={s.capabilityIcon}><capability.icon size={21} aria-hidden="true" /></span>
                                    <div>
                                        <h3>{l(capability.title)}</h3>
                                        <p>{l(capability.text)}</p>
                                    </div>
                                    <span className={[s.scope, capability.write ? s.scopeWrite : ""].join(" ")}>{l(capability.scope)}</span>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                <section id="verbinden" className={s.sectionAlt} aria-labelledby="connect-title">
                    <div className={[s.container, s.section].join(" ")} style={{ paddingInline: 0 }}>
                        <div className={s.sectionHeader}>
                            <div>
                                <p className={s.sectionKicker}>{tx("In wenigen Minuten verbunden", "Connected in a few minutes")}</p>
                                <h2 id="connect-title">{tx("Einmal anmelden. Danach per Chat arbeiten.", "Sign in once. Then work by chat.")}</h2>
                            </div>
                            <p>{tx("Die Anmeldung erfolgt immer auf deiner Rechly-Domain. Prüfe dort App-Name, Konto und Rechte, bevor du auf Erlauben klickst.", "Sign-in always happens on your Rechly domain. Check the app name, account and permissions there before you click Allow.")}</p>
                        </div>
                        <div className={s.connectLayout}>
                            <aside className={s.endpointCard}>
                                <label htmlFor="mcp-endpoint">{tx("MCP-Adresse dieser Installation", "MCP address for this installation")}</label>
                                <div className={s.endpointValue}>
                                    <code id="mcp-endpoint">{endpoint}</code>
                                    <button type="button" className={s.copyButton} onClick={() => void copyEndpoint()} aria-label={tx("MCP-Adresse kopieren", "Copy MCP address")}>
                                        {copied ? <Check size={18} /> : <Copy size={18} />}
                                    </button>
                                </div>
                                <p aria-live="polite">{copied ? tx("Adresse kopiert.", "Address copied.") : tx("Verwende genau diese Adresse im Connector. Bei einer eigenen Installation steht sie in den Rechly-Einstellungen.", "Use exactly this address in the connector. On your own installation, it is shown in Rechly settings.")}</p>
                                <Link href="/hilfe/ki-assistenten-verbinden" className={s.textLink}>{tx("Ausführliche Anleitung öffnen", "Open the detailed guide")} <ArrowRight size={16} /></Link>
                            </aside>
                            <div>
                                <div className={s.tabs} role="tablist" aria-label={tx("Assistent auswählen", "Choose an assistant")}>
                                    {(Object.keys(connectGuides) as ClientKey[]).map((key) => (
                                        <button
                                            key={key}
                                            type="button"
                                            role="tab"
                                            id={`tab-${key}`}
                                            aria-selected={activeClient === key}
                                            aria-controls={`panel-${key}`}
                                            className={s.tab}
                                            onClick={() => setActiveClient(key)}
                                        >
                                            {connectGuides[key].label}
                                        </button>
                                    ))}
                                </div>
                                <article className={s.connectPanel} role="tabpanel" id={`panel-${activeClient}`} aria-labelledby={`tab-${activeClient}`}>
                                    <h3>{l(activeGuide.title)}</h3>
                                    <p className={s.connectIntro}>{l(activeGuide.intro)}</p>
                                    <ol className={s.steps}>
                                        {activeGuide.steps.map((step) => <li key={step[0]}>{l(step)}</li>)}
                                    </ol>
                                    <p className={s.connectNote}>{l(activeGuide.note)}</p>
                                </article>
                            </div>
                        </div>
                    </div>
                </section>

                <section className={[s.container, s.section].join(" ")} aria-labelledby="workflows-title">
                    <div className={s.sectionHeader}>
                        <div>
                            <p className={s.sectionKicker}>{tx("Im Arbeitsalltag", "In everyday work")}</p>
                            <h2 id="workflows-title">{tx("Formulierungen, die aus einer Frage eine erledigte Aufgabe machen.", "Wording that turns a question into completed work.")}</h2>
                        </div>
                        <p>{tx("Beginne mit einem klaren Ziel, Datumsbereich und gewünschten Ergebnis. Lass dir bei Zahlen die zugrunde liegenden Rechnungsnummern zeigen.", "Start with a clear goal, date range and desired result. For figures, ask to see the invoice numbers behind them.")}</p>
                    </div>
                    <div className={s.workflowGrid}>
                        {workflows.map((workflow, index) => (
                            <article className={s.workflow} key={workflow.label[0]}>
                                <div className={s.workflowTop}><span>{String(index + 1).padStart(2, "0")}</span><span className={s.scope}>{l(workflow.label)}</span></div>
                                <h3>{l(workflow.title)}</h3>
                                <p className={s.prompt}>“{l(workflow.prompt)}”</p>
                                <p>{l(workflow.text)}</p>
                            </article>
                        ))}
                    </div>
                </section>

                <section className={s.sectionAlt} aria-labelledby="tools-title">
                    <div className={[s.container, s.section].join(" ")} style={{ paddingInline: 0 }}>
                        <div className={s.sectionHeader}>
                            <div>
                                <p className={s.sectionKicker}>{tx("Werkzeugkatalog", "Tool catalogue")}</p>
                                <h2 id="tools-title">{tx("Fünfzehn geprüfte Werkzeuge statt freiem Datenbankzugriff.", "Fifteen checked tools instead of open database access.")}</h2>
                            </div>
                            <p>{tx("Jeder Aufruf wird serverseitig auf angemeldetes Konto, Berechtigung, Eingaben und Geschäftsregeln geprüft.", "Every call is checked on the server for account, permission, inputs and business rules.")}</p>
                        </div>
                        <div className={s.tableWrap} role="region" aria-label={tx("MCP-Werkzeuge", "MCP tools")} tabIndex={0}>
                            <table className={s.table}>
                                <caption className={s.srOnly}>{tx("Alle MCP-Werkzeuge und ihre Berechtigungen", "All MCP tools and their permissions")}</caption>
                                <thead><tr><th scope="col">{tx("Werkzeug", "Tool")}</th><th scope="col">{tx("Zweck", "Purpose")}</th><th scope="col">{tx("Recht", "Scope")}</th></tr></thead>
                                <tbody>
                                    {tools.map(([name, purpose, scope]) => (
                                        <tr key={name}>
                                            <th scope="row"><code>{name}</code></th>
                                            <td>{l(purpose)}</td>
                                            <td>{scope === "write" ? "write" : "read"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>

                <section className={[s.container, s.section].join(" ")} aria-labelledby="security-title">
                    <div className={s.sectionHeader}>
                        <div>
                            <p className={s.sectionKicker}>{tx("Sicherheit & Kontrolle", "Security & control")}</p>
                            <h2 id="security-title">{tx("Die KI fragt bei Rechly an. Rechly entscheidet.", "AI asks Rechly. Rechly decides.")}</h2>
                        </div>
                        <p>{tx("Verbindungen lassen sich pro App ansehen und einzeln beenden. Schreibrechte sind nicht Voraussetzung, um den Assistenten nützlich zu verwenden.", "Connections can be reviewed and ended app by app. Write access is not required to make the assistant useful.")}</p>
                    </div>
                    <div className={s.securityGrid}>
                        <article className={s.securityItem}>
                            <LockKeyhole size={24} aria-hidden="true" />
                            <h3>{tx("Anmeldung statt Passwort-Weitergabe", "Sign-in, not password sharing")}</h3>
                            <p>{tx("Beim OAuth-Login bleibst du auf deiner Rechly-Domain. Der Anbieter erhält ein begrenztes Zugriffstoken, niemals dein Rechly-Passwort.", "With OAuth login you stay on your Rechly domain. The provider receives a limited access token, never your Rechly password.")}</p>
                        </article>
                        <article className={s.securityItem}>
                            <Eye size={24} aria-hidden="true" />
                            <h3>{tx("Vorschau vor Statuswechseln", "Preview before status changes")}</h3>
                            <p>{tx("Bezahlt, versendet oder storniert wird erst nach Vorschau und ausdrücklicher Bestätigung. Endzustände kann das Werkzeug nicht zurückdrehen.", "Paid, sent or cancelled only happens after a preview and explicit confirmation. Final states cannot be reversed by the tool.")}</p>
                        </article>
                        <article className={s.securityItem}>
                            <UserRound size={24} aria-hidden="true" />
                            <h3>{tx("Nur dein Konto", "Only your account")}</h3>
                            <p>{tx("Jede Abfrage wird auf dein Rechly-Konto begrenzt. Auch eine fremde Dokument-ID liefert keinen Zugriff auf Daten anderer Nutzer.", "Every query is limited to your Rechly account. Even knowing another document ID grants no access to other users' data.")}</p>
                        </article>
                        <article className={s.securityItem}>
                            <KeyRound size={24} aria-hidden="true" />
                            <h3>{tx("Token nur als Hash", "Tokens stored only as hashes")}</h3>
                            <p>{tx("Persönliche Zugriffs-Token werden einmal angezeigt und in Rechly nur als Hash gespeichert. Vergessene Token ersetzt du durch neue und widerrufst die alten.", "Personal access tokens are shown once and stored in Rechly only as hashes. Replace a forgotten token with a new one and revoke the old one.")}</p>
                        </article>
                        <article className={s.securityItem}>
                            <FileText size={24} aria-hidden="true" />
                            <h3>{tx("Zeitlich begrenzte Datei-Links", "Expiring file links")}</h3>
                            <p>{tx("PDF-Download-Links sind signiert, an eine Rechnung gebunden und nach 15 Minuten ungültig. Sie sind kein dauerhafter öffentlicher Rechnungslink.", "PDF download links are signed, bound to one invoice and invalid after 15 minutes. They are not permanent public invoice links.")}</p>
                        </article>
                        <article className={s.securityItem}>
                            <Bot size={24} aria-hidden="true" />
                            <h3>{tx("Aktionen protokolliert", "Actions logged")}</h3>
                            <p>{tx("Schreibende MCP-Aktionen und PDF-Abrufe werden mit Konto, Verbindung, Ziel und Ergebnis protokolliert. So bleiben Änderungen nachvollziehbar.", "Write actions and PDF exports are logged with account, connection, target and outcome, keeping changes traceable.")}</p>
                        </article>
                    </div>
                    <div className={s.securityBand}>
                        <article>
                            <h3>{tx("Datenfluss bewusst wählen", "Choose the data flow consciously")}</h3>
                            <p>{tx("Was ein Assistent abruft, verarbeitet sein Anbieter im Chat. Für besonders sensible Auswertungen kannst du nur Lesezugriff vergeben, Fragen eng eingrenzen oder weiterhin vollständig in der Web- beziehungsweise Desktop-App arbeiten.", "Whatever an assistant retrieves is processed by its provider in chat. For especially sensitive analysis, grant read-only access, keep questions narrow, or continue working entirely in the web or desktop app.")}</p>
                        </article>
                        <article>
                            <h3>{tx("Keine Löschwerkzeuge", "No delete tools")}</h3>
                            <p>{tx("Per Chat lassen sich keine Kunden, Produkte, Rechnungen oder Firmenangaben löschen und keine Einstellungen ändern. Diese bewussten Grenzen bleiben der Oberfläche in Rechly vorbehalten.", "Chat cannot delete clients, products or invoices, or change settings. Those deliberate limits remain reserved for the Rechly interface.")}</p>
                        </article>
                    </div>
                </section>

                <section className={s.sectionAlt} aria-labelledby="faq-title">
                    <div className={[s.container, s.section].join(" ")} style={{ paddingInline: 0 }}>
                        <div className={s.sectionHeader}>
                            <div>
                                <p className={s.sectionKicker}>{tx("Häufige Fragen", "FAQ")}</p>
                                <h2 id="faq-title">{tx("Kosten, Datenhoheit und Grenzen – klar beantwortet.", "Costs, data control and limits — answered clearly.")}</h2>
                            </div>
                            <p>{tx("Die vollständige Schritt-für-Schritt-Anleitung mit Berechtigungen, Prompt-Beispielen und Fehlertabelle steht im Hilfebereich.", "The complete step-by-step guide with permissions, prompt examples and a troubleshooting table is in the help centre.")}</p>
                        </div>
                        <div className={s.faqList}>
                            {faqs.map((faq) => (
                                <details key={faq.question} className={s.faqItem}>
                                    <summary>{faq.question}<ChevronDown size={18} aria-hidden="true" /></summary>
                                    <p>{faq.answer}</p>
                                </details>
                            ))}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 24px", marginTop: 24 }}>
                            <Link href="/hilfe/ki-assistenten-verbinden" className={s.textLink}>
                                {tx("Ausführliche MCP-Anleitung im Hilfebereich", "Detailed MCP guide in the help centre")} <ArrowRight size={16} />
                            </Link>
                            <Link href="/hilfe/mcp-prompt-bibliothek" className={s.textLink}>
                                {tx("Exakte Prompts für jede Aktion", "Exact prompts for every action")} <ArrowRight size={16} />
                            </Link>
                        </div>
                    </div>
                </section>

                <div className={s.container}>
                    <section className={s.cta} aria-labelledby="mcp-start-title">
                        <div>
                            <h2 id="mcp-start-title">{tx("Bereit, Rechly per Chat zu steuern?", "Ready to control Rechly by chat?")}</h2>
                            <p>{tx("Erstelle ein kostenloses Konto oder öffne direkt deine KI-Verbindungen. Beginne mit Lesezugriff und erweitere ihn erst, wenn du die Arbeitsweise kennst.", "Create a free account or open your AI connections directly. Start read-only and expand access only once you know the workflow.")}</p>
                        </div>
                        <div className={s.ctaActions}>
                            <Link href="/register" className={s.button}>{tx("Kostenlos starten", "Start free")} <ArrowRight size={17} /></Link>
                            <Link href="/dashboard/ai?tab=connections" className={s.buttonSecondary}>{tx("Verbindung einrichten", "Set up connection")}</Link>
                        </div>
                    </section>
                </div>
            </main>
            <Footer />
        </div>
    );
}



