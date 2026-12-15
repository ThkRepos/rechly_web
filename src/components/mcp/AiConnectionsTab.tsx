"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    BookOpenText, Check, CircleAlert, Copy, ExternalLink,
    Eye, KeyRound, Loader2, Plug, Plus, RefreshCw,
    ShieldCheck, TriangleAlert, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiDelete, apiFetch, apiGet, apiPost } from "@/lib/apiClient";
import { useLanguage } from "@/contexts/LanguageContext";
import { CHATGPT_APP_URL, CLAUDE_CONNECTOR_URL, isHostedRechlyOrigin } from "@/lib/env";

interface ConnectionItem {
    id: string;
    kind: "personal" | "oauth_access" | "oauth_refresh";
    label: string | null;
    clientId: string | null;
    clientName: string | null;
    scopes: string;
    createdAt: string;
    expiresAt: string | null;
    revoked: boolean;
}

interface ActivityItem {
    id: string;
    tool: string;
    tokenKind: string | null;
    clientId: string | null;
    clientName: string | null;
    success: boolean;
    targetId: string | null;
    createdAt: string;
}

type Pair = [string, string];
type SetupKey = "chatgpt" | "claude" | "grok" | "gemini" | "token";

const SETUP_GUIDES: Record<SetupKey, { label: string; title: Pair; intro: Pair; steps: Pair[]; note: Pair }> = {
    chatgpt: {
        label: "ChatGPT",
        title: ["ChatGPT verbinden", "Connect ChatGPT"],
        intro: ["Am einfachsten über die Rechly-App in ChatGPT; für eine eigene Installation über einen eigenen MCP-Eintrag. Die Anmeldung bleibt vollständig bei Rechly.", "Easiest via the Rechly app in ChatGPT; for your own installation, via a custom MCP entry. Sign-in stays entirely with Rechly."],
        steps: [
            ["Installiere die Rechly-App in ChatGPT. Für eine eigene Installation öffnest du stattdessen die Connector-Einstellungen und wählst die Option für einen eigenen MCP-Server.", "Install the Rechly app in ChatGPT. For your own installation, open connector settings instead and choose the custom MCP server option."],
            ["Name „Rechly“ und die MCP-Adresse oben eintragen.", "Enter the name “Rechly” and the MCP address above."],
            ["Verbinden wählen. Es öffnet sich die Rechly-Anmeldung im Browser.", "Choose Connect. Rechly sign-in opens in your browser."],
            ["Konto, App-Namen und Rechte prüfen und auf Erlauben klicken.", "Check the account, app name and permissions, then click Allow."],
            ["Zum Test fragen: „Welches Rechly-Konto ist verbunden?“", "To test it, ask: “Which Rechly account is connected?”"],
        ],
        note: ["Menünamen und der Entwicklermodus können je nach Tarif und Workspace-Richtlinie abweichen.", "Menu names and developer mode can vary by plan and workspace policy."],
    },
    claude: {
        label: "Claude",
        title: ["Claude verbinden", "Connect Claude"],
        intro: ["Am einfachsten über den Rechly-Connector im Connector-Verzeichnis von Claude; für eine eigene Installation als benutzerdefinierter Connector. OAuth ist der empfohlene Weg; ein Token ist nur nötig, wenn deine Oberfläche Header verlangt.", "Easiest via the Rechly connector in Claude's connector directory; for your own installation, as a custom connector. OAuth is recommended; a token is only needed if your interface requires headers."],
        steps: [
            ["Den Rechly-Connector im Claude-Verzeichnis öffnen und hinzufügen. Für eine eigene Installation stattdessen Customize → Connectors öffnen.", "Open the Rechly connector in Claude's directory and add it. For your own installation, open Customize → Connectors instead."],
            ["Für eine eigene Installation Add custom connector wählen.", "For your own installation, choose Add custom connector."],
            ["Namen „Rechly“ und die MCP-Adresse eintragen und speichern.", "Enter “Rechly” and the MCP address, then save."],
            ["Connect wählen, bei Rechly anmelden und die Berechtigungen erlauben.", "Choose Connect, sign in to Rechly and allow the permissions."],
            ["In einer neuen Unterhaltung Rechly ausdrücklich erwähnen oder den Connector auswählen.", "Mention Rechly explicitly in a new conversation or select the connector."],
        ],
        note: ["In Team-Workspaces muss der Connector eventuell zuerst von einer Eigentümerin oder einem Eigentümer angelegt werden.", "In team workspaces, an owner may first need to add the connector."],
    },
    grok: {
        label: "Grok",
        title: ["Grok verbinden", "Connect Grok"],
        intro: ["Grok verwaltet eigene MCP-Server über seine Connector-Seite. Nach dem Speichern führt die Anmeldung zu Rechly und wieder zurück.", "Grok manages custom MCP servers on its connectors page. After saving, sign-in goes to Rechly and back."],
        steps: [
            ["grok.com/connectors am Computer öffnen.", "Open grok.com/connectors on your computer."],
            ["New Connector und danach Custom auswählen.", "Choose New Connector, then Custom."],
            ["MCP-Adresse eintragen und den Eintrag speichern.", "Enter the MCP address and save the entry."],
            ["Verbindung starten, bei Rechly anmelden und Zugriff erlauben.", "Start the connection, sign in to Rechly and allow access."],
            ["Mit einer offenen-Rechnungen-Frage testen.", "Test with a question about open invoices."],
        ],
        note: ["Bezeichnungen und Verfügbarkeit können je nach Version und Konto abweichen.", "Labels and availability can vary by version and account."],
    },
    gemini: {
        label: "Gemini",
        title: ["Gemini verbinden", "Connect Gemini"],
        intro: ["Google richtet benutzerdefinierte Connected Apps in der Gemini-Web-App ein. Danach kann die Verbindung auch mobil erscheinen.", "Google configures custom Connected Apps in the Gemini web app. The connection can then also appear on mobile."],
        steps: [
            ["gemini.google.com am Computer öffnen.", "Open gemini.google.com on your computer."],
            ["Einstellungen → Connected Apps öffnen und den Bereich für eigene Apps wählen.", "Open Settings → Connected Apps and go to the custom apps area."],
            ["„Add a custom app“ beziehungsweise das Eingabefeld für einen App-Link öffnen.", "Choose “Add a custom app” or the custom app link field."],
            ["MCP-Adresse einfügen, Weiter wählen und den Browseranweisungen zur Rechly-Anmeldung folgen.", "Paste the MCP address, continue, and follow the browser prompts to sign in to Rechly."],
            ["Rechly in einer Anfrage bei Bedarf mit @ auswählen.", "Select Rechly with @ in a prompt when needed."],
        ],
        note: ["Google begrenzt Custom Apps derzeit unter anderem auf persönliche Konten, aktivierte Gemini-History, Englisch und Nutzerinnen und Nutzer ab 18 Jahren in den USA.", "Google currently limits custom apps to personal accounts, Gemini History turned on, English, and users aged 18+ in the US, among other requirements."],
    },
    token: {
        label: "Andere Clients",
        title: ["Persönliches Token verwenden", "Use a personal token"],
        intro: ["Für beliebige Remote-MCP-Clients mit Authorization-Header. Ein Token wirkt wie ein Passwort und gehört nie in eine Chatnachricht.", "For any remote MCP client with an Authorization header. A token acts like a password and must never go into a chat message."],
        steps: [
            ["Unten ein persönliches Token mit sprechender Bezeichnung erstellen. Nur Lesen wählen, wenn keine Änderung nötig ist.", "Create a personal token below with a clear label. Choose read-only unless changes are required."],
            ["Token sofort kopieren; es wird nicht erneut angezeigt.", "Copy the token immediately; it is never shown again."],
            ["Im Client MCP-Adresse und Header Authorization: Bearer [Token] eintragen.", "In the client, enter the MCP address and the header Authorization: Bearer [token]."],
            ["Pro Gerät beziehungsweise Client ein eigenes Token verwenden und ungenutzte Token widerrufen.", "Use a separate token per device or client and revoke unused tokens."],
        ],
        note: ["OAuth bleibt die bessere Wahl, weil der Client kein dauerhaftes Geheimnis von dir speichern muss.", "OAuth remains the better choice because the client does not need to store a long-lived secret from you."],
    },
};

const TOOL_ROWS: Array<[string, Pair, "read" | "write"]> = [
    ["whoami", ["Verbundenes Rechly-Konto anzeigen", "Show the connected Rechly account"], "read"],
    ["list_invoices", ["Rechnungen suchen und nach Status filtern", "Search and filter invoices by status"], "read"],
    ["get_invoice", ["Eine Rechnung mit allen Positionen laden", "Load one invoice with all line items"], "read"],
    ["get_invoice_pdf", ["ZUGFeRD-PDF erzeugen und bereitstellen", "Generate and provide the ZUGFeRD PDF"], "read"],
    ["list_clients", ["Kunden suchen und auflisten", "Search and list clients"], "read"],
    ["list_products", ["Produkte, Einheiten und Preise auflisten", "List products, units and prices"], "read"],
    ["list_offers", ["Angebote mit Status und Gültigkeit auflisten", "List quotes with status and validity"], "read"],
    ["list_expenses", ["Erfasste Ausgaben auflisten", "List recorded expenses"], "read"],
    ["get_stats", ["Statuszahlen sowie bezahlte/offene Beträge", "Status counts and paid/open amounts"], "read"],
    ["create_client", ["Einen Firmenkunden anlegen", "Create a business client"], "write"],
    ["create_product", ["Produkt oder Leistung anlegen", "Create a product or service"], "write"],
    ["create_invoice", ["Einen Rechnungsentwurf mit laufender Nummer erstellen", "Create a draft invoice with sequential number"], "write"],
    ["update_invoice_draft", ["Positionen, Daten und Texte eines Entwurfs ändern", "Change lines, dates and texts of a draft"], "write"],
    ["create_expense", ["Eine Ausgabe aus Brutto und Steuersatz erfassen", "Record an expense from gross amount and tax rate"], "write"],
    ["set_invoice_status", ["Status erst nach Vorschau und Bestätigung ändern", "Change status only after preview and confirmation"], "write"],
];

function isExpired(item: Pick<ConnectionItem, "expiresAt">): boolean {
    return Boolean(item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now());
}

function isActive(item: ConnectionItem): boolean {
    return !item.revoked && !isExpired(item);
}

function shortClientId(clientId: string | null): string {
    if (!clientId) return "—";
    try {
        const url = new URL(clientId);
        return url.hostname;
    } catch {
        return clientId.length > 26 ? `${clientId.slice(0, 12)}…${clientId.slice(-8)}` : clientId;
    }
}

interface AppGrant {
    key: string;
    representative: ConnectionItem;
    active: boolean;
    scopes: string[];
    connectedAt: string;
    refreshExpiresAt: string | null;
    credentialCount: number;
}

export default function AiConnectionsTab() {
    const { language } = useLanguage();
    const de = language === "de";
    const tx = (german: string, english: string) => (de ? german : english);
    const pair = (value: Pair) => (de ? value[0] : value[1]);

    const [items, setItems] = useState<ConnectionItem[] | null>(null);
    const [activity, setActivity] = useState<ActivityItem[]>([]);
    const [activityState, setActivityState] = useState<"loading" | "ready" | "error">("loading");
    const [label, setLabel] = useState("");
    const [scope, setScope] = useState("read");
    const [expiry, setExpiry] = useState("90");
    const [busy, setBusy] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [newToken, setNewToken] = useState<string | null>(null);
    const [newTokenExpiry, setNewTokenExpiry] = useState<string | null>(null);
    const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
    const [origin, setOrigin] = useState("");
    const [revokeCandidate, setRevokeCandidate] = useState<ConnectionItem | null>(null);

    useEffect(() => { setOrigin(window.location.origin); }, []);

    const load = useCallback(async (quiet = false) => {
        if (quiet) setRefreshing(true);
        try {
            const [connections, recentActivity] = await Promise.all([
                apiGet<ConnectionItem[]>("/api/mcp/tokens", "load failed"),
                apiGet<ActivityItem[]>("/api/mcp/activity", "activity failed").catch(() => null),
            ]);
            setItems(connections);
            if (recentActivity) {
                setActivity(recentActivity);
                setActivityState("ready");
            } else {
                setActivityState("error");
            }
        } catch {
            toast.error(tx("Verbindungen konnten nicht geladen werden", "Could not load connections"));
            setItems([]);
            setActivityState("error");
        } finally {
            setRefreshing(false);
        }
        // tx is stable for the selected language render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [de]);

    useEffect(() => { void load(); }, [load]);

    const createToken = async () => {
        setBusy(true);
        try {
            const created = await apiPost<{ id: string; token: string; expires_at: string | null }>(
                "/api/mcp/tokens",
                {
                    label: label.trim() || undefined,
                    scope,
                    expires_in_days: expiry === "never" ? null : Number(expiry),
                },
                "create failed",
            );
            setNewToken(created.token);
            setNewTokenExpiry(created.expires_at);
            setLabel("");
            await load(true);
            toast.success(tx("Persönliches Token erstellt", "Personal token created"));
        } catch {
            toast.error(tx("Token konnte nicht erstellt werden", "Could not create token"));
        } finally {
            setBusy(false);
        }
    };

    const revoke = async (item: ConnectionItem) => {
        setBusy(true);
        try {
            await apiDelete(`/api/mcp/tokens/${item.id}`, "revoke failed");
            toast.success(tx("Zugriff widerrufen", "Access revoked"));
            setRevokeCandidate(null);
            await load(true);
        } catch {
            toast.error(tx("Zugriff konnte nicht widerrufen werden", "Could not revoke access"));
        } finally {
            setBusy(false);
        }
    };

    const revokeAll = async () => {
        setBusy(true);
        try {
            const result = await apiFetch<{ revoked: number }>("/api/mcp/tokens", { method: "DELETE" }, "revoke all failed");
            toast.success(tx(`${result.revoked} aktive Zugänge widerrufen`, `${result.revoked} active credentials revoked`));
            await load(true);
        } catch {
            toast.error(tx("Verbindungen konnten nicht widerrufen werden", "Could not revoke connections"));
        } finally {
            setBusy(false);
        }
    };

    const copy = async (value: string, target: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedTarget(target);
            window.setTimeout(() => setCopiedTarget(null), 2000);
        } catch {
            toast.error(tx("Kopieren nicht möglich – bitte manuell markieren", "Copy failed — please select it manually"));
        }
    };

    const personalTokens = useMemo(
        () => (items ?? []).filter((item) => item.kind === "personal"),
        [items],
    );

    const appGrants = useMemo<AppGrant[]>(() => {
        const grouped = new Map<string, ConnectionItem[]>();
        for (const item of (items ?? []).filter((entry) => entry.kind !== "personal")) {
            const key = item.clientId ?? item.id;
            grouped.set(key, [...(grouped.get(key) ?? []), item]);
        }
        return [...grouped.entries()].map(([key, rows]) => {
            const activeRows = rows.filter(isActive);
            const representative = activeRows.find((row) => row.kind === "oauth_access") ?? activeRows[0] ?? rows[0];
            const refresh = rows
                .filter((row) => row.kind === "oauth_refresh" && isActive(row))
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
            return {
                key,
                representative,
                active: activeRows.length > 0,
                scopes: [...new Set(rows.flatMap((row) => row.scopes.split(/\s+/).filter(Boolean)))],
                connectedAt: rows.map((row) => row.createdAt).sort()[0] ?? representative.createdAt,
                refreshExpiresAt: refresh?.expiresAt ?? null,
                credentialCount: activeRows.length,
            };
        }).sort((a, b) => Number(b.active) - Number(a.active) || b.representative.createdAt.localeCompare(a.representative.createdAt));
    }, [items]);

    const activeApps = appGrants.filter((grant) => grant.active);
    const activeTokens = personalTokens.filter(isActive);
    const activeWriteGrants = [
        ...activeApps.filter((grant) => grant.scopes.includes("write")),
        ...activeTokens.filter((token) => token.scopes.split(/\s+/).includes("write")),
    ].length;
    const endpoint = origin ? `${origin}/api/mcp` : "/api/mcp";
    const locale = de ? "de-DE" : "en-GB";
    const formatDate = (value: string | null | undefined, withTime = false) => {
        if (!value) return "—";
        return new Intl.DateTimeFormat(locale, withTime
            ? { dateStyle: "medium", timeStyle: "short" }
            : { dateStyle: "medium" }).format(new Date(value));
    };
    const scopeBadge = (scopes: string[]) => (
        <Badge variant={scopes.includes("write") ? "default" : "secondary"}>
            {scopes.includes("write") ? tx("Lesen & Schreiben", "Read & write") : tx("Nur lesen", "Read only")}
        </Badge>
    );
    const statusBadge = (item: ConnectionItem) => {
        if (item.revoked) return <Badge variant="destructive">{tx("Widerrufen", "Revoked")}</Badge>;
        if (isExpired(item)) return <Badge variant="outline">{tx("Abgelaufen", "Expired")}</Badge>;
        return <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{tx("Aktiv", "Active")}</Badge>;
    };
    const toolLabel = (tool: string) => tool.replaceAll("_", " ");

    return (
        <div className="flex flex-col gap-4">
            <Card className="border-primary/25 bg-primary/[0.035]">
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2">
                            <CardTitle>{tx("KI-Assistenten verbinden", "Connect AI assistants")}</CardTitle>
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                {tx("Aktiviert", "Enabled")}
                            </Badge>
                        </div>
                        <CardDescription className="mt-1 max-w-3xl">
                            {tx(
                                "Steuere Rechly aus ChatGPT, Claude, Grok, Gemini oder einem anderen MCP-Client. Die KI nutzt nur freigegebene Werkzeuge; Rechly prüft Berechtigung und Geschäftsregeln bei jedem Aufruf.",
                                "Control Rechly from ChatGPT, Claude, Grok, Gemini or another MCP client. AI uses only approved tools; Rechly checks permissions and business rules on every call.",
                            )}
                        </CardDescription>
                    </div>
                    <Button type="button" variant="outline" size="sm" disabled={refreshing} onClick={() => void load(true)}>
                        <RefreshCw className={refreshing ? "animate-spin" : undefined} />
                        {tx("Aktualisieren", "Refresh")}
                    </Button>
                </CardHeader>
                <CardContent className="flex flex-col gap-5">
                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                        {[
                            { label: tx("Aktive KI-Apps", "Active AI apps"), value: activeApps.length },
                            { label: tx("Aktive Token", "Active tokens"), value: activeTokens.length },
                            { label: tx("Zugänge mit Schreibrecht", "Grants with write access"), value: activeWriteGrants },
                            { label: tx("Letzte protokollierte Aktionen", "Recent logged actions"), value: activity.length },
                        ].map((metric) => (
                            <div key={metric.label} className="rounded-lg border bg-background p-4">
                                <div className="text-2xl font-semibold tabular-nums">{metric.value}</div>
                                <div className="mt-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{metric.label}</div>
                            </div>
                        ))}
                    </div>

                    {isHostedRechlyOrigin(origin) && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-4">
                            <div className="min-w-0">
                                <p className="font-medium">{tx("ChatGPT: Rechly-App installieren", "ChatGPT: install the Rechly app")}</p>
                                <p className="text-sm text-muted-foreground">
                                    {tx("Der schnellste Weg für ChatGPT – ohne MCP-Adresse oder Token.", "The quickest way for ChatGPT – no MCP address or token needed.")}
                                </p>
                            </div>
                            <Button asChild>
                                <a href={CHATGPT_APP_URL} target="_blank" rel="noopener noreferrer">
                                    {tx("In ChatGPT installieren", "Add to ChatGPT")}
                                    <ExternalLink />
                                </a>
                            </Button>
                        </div>
                    )}

                    {isHostedRechlyOrigin(origin) && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-4">
                            <div className="min-w-0">
                                <p className="font-medium">{tx("Claude: Rechly-Connector hinzufügen", "Claude: add the Rechly connector")}</p>
                                <p className="text-sm text-muted-foreground">
                                    {tx("Rechly steht im Connector-Verzeichnis von Claude – ohne MCP-Adresse oder Token.", "Rechly is listed in Claude's connector directory – no MCP address or token needed.")}
                                </p>
                            </div>
                            <Button asChild>
                                <a href={CLAUDE_CONNECTOR_URL} target="_blank" rel="noopener noreferrer">
                                    {tx("In Claude hinzufügen", "Add to Claude")}
                                    <ExternalLink />
                                </a>
                            </Button>
                        </div>
                    )}

                    <div>
                        <Label htmlFor="mcp-endpoint">{tx("MCP-Adresse dieser Installation", "MCP address for this installation")}</Label>
                        <div className="mt-2 flex flex-wrap gap-2">
                            <Input id="mcp-endpoint" readOnly value={endpoint} className="min-w-64 flex-1 font-mono text-sm" />
                            <Button type="button" variant="outline" onClick={() => void copy(endpoint, "endpoint")}>
                                {copiedTarget === "endpoint" ? <Check /> : <Copy />}
                                {copiedTarget === "endpoint" ? tx("Kopiert", "Copied") : tx("Kopieren", "Copy")}
                            </Button>
                            <Button asChild variant="outline">
                                <Link href="/hilfe/ki-assistenten-verbinden" target="_blank" rel="noopener noreferrer">
                                    <BookOpenText /> {tx("Vollständige Anleitung", "Full guide")} <ExternalLink className="size-3.5" />
                                </Link>
                            </Button>
                        </div>
                        <p className="mt-2 text-xs leading-5 text-muted-foreground">
                            {tx("Diese Adresse ist kein Geheimnis. Sicherheit entsteht durch Anmeldung, Berechtigungen und Widerruf – nicht dadurch, die URL zu verbergen.", "This address is not a secret. Security comes from sign-in, permissions and revocation — not from hiding the URL.")}
                        </p>
                    </div>

                    <Tabs defaultValue="chatgpt" className="w-full">
                        <TabsList className="flex h-auto flex-wrap justify-start" aria-label={tx("Assistent auswählen", "Choose an assistant")}>
                            {(Object.keys(SETUP_GUIDES) as SetupKey[]).map((key) => (
                                <TabsTrigger key={key} value={key}>{SETUP_GUIDES[key].label}</TabsTrigger>
                            ))}
                        </TabsList>
                        {(Object.entries(SETUP_GUIDES) as Array<[SetupKey, (typeof SETUP_GUIDES)[SetupKey]]>).map(([key, guide]) => (
                            <TabsContent key={key} value={key} className="rounded-lg border bg-background p-4 sm:p-5">
                                <h3 className="font-semibold">{pair(guide.title)}</h3>
                                <p className="mt-1 text-sm leading-6 text-muted-foreground">{pair(guide.intro)}</p>
                                <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6">
                                    {guide.steps.map((step) => <li key={step[0]}>{pair(step)}</li>)}
                                </ol>
                                <p className="mt-4 flex gap-2 rounded-md bg-muted/60 p-3 text-xs leading-5 text-muted-foreground">
                                    <CircleAlert className="mt-0.5 size-4 shrink-0" /> {pair(guide.note)}
                                </p>
                            </TabsContent>
                        ))}
                    </Tabs>
                </CardContent>
            </Card>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>{tx("Verbundene KI-Apps (OAuth)", "Connected AI apps (OAuth)")}</CardTitle>
                        <CardDescription>
                            {tx("Diese Apps wurden über „Mit Rechly anmelden“ freigegeben. Der Widerruf sperrt auch die zugehörigen Erneuerungs-Token.", "These apps were approved through “Login with Rechly”. Revoking one also blocks its refresh credentials.")}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {items === null ? (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="animate-spin" /> {tx("Verbindungen werden geladen …", "Loading connections …")}</div>
                        ) : appGrants.length === 0 ? (
                            <div className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
                                <Plug className="mb-2 size-5 text-primary" />
                                <p className="font-medium text-foreground">{tx("Noch keine KI-App verbunden", "No AI app connected yet")}</p>
                                <p className="mt-1 leading-6">{tx("Wähle oben deinen Assistenten und folge den Schritten. Danach erscheint die Freigabe hier.", "Choose your assistant above and follow the steps. The grant will then appear here.")}</p>
                            </div>
                        ) : (
                            <ul className="flex flex-col divide-y">
                                {appGrants.map((grant) => {
                                    const item = grant.representative;
                                    return (
                                        <li key={grant.key} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <strong className="text-sm">{item.clientName ?? "AI app"}</strong>
                                                    {grant.active ? statusBadge(item) : item.revoked ? statusBadge(item) : <Badge variant="outline">{tx("Abgelaufen", "Expired")}</Badge>}
                                                    {scopeBadge(grant.scopes)}
                                                </div>
                                                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                                    {tx("Client", "Client")}: {shortClientId(item.clientId)} · {tx("verbunden seit", "connected since")} {formatDate(grant.connectedAt)}
                                                    {grant.refreshExpiresAt ? ` · ${tx("Erneuerung bis", "renewal until")} ${formatDate(grant.refreshExpiresAt)}` : ""}
                                                </p>
                                            </div>
                                            {grant.active && (
                                                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setRevokeCandidate(item)}>
                                                    <Trash2 /> {tx("Widerrufen", "Revoke")}
                                                </Button>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>{tx("Persönliche Zugriffs-Token", "Personal access tokens")}</CardTitle>
                        <CardDescription>
                            {tx("Alternative für Clients mit Authorization-Header. Standard sind 90 Tage und Nur-lesen-Zugriff; ein Token wird nur einmal angezeigt.", "Alternative for Authorization-header clients. Defaults are 90 days and read-only; each token is shown only once.")}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                        <div className="grid gap-3 sm:grid-cols-[1fr_170px_150px]">
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="mcp-token-label">{tx("Bezeichnung", "Label")}</Label>
                                <Input id="mcp-token-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder={tx("z. B. Claude auf dem Laptop", "e.g. Claude on my laptop")} maxLength={100} />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label>{tx("Berechtigung", "Permission")}</Label>
                                <Select value={scope} onValueChange={setScope}>
                                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="read">{tx("Nur lesen", "Read only")}</SelectItem>
                                        <SelectItem value="read write">{tx("Lesen und schreiben", "Read and write")}</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label>{tx("Laufzeit", "Expiry")}</Label>
                                <Select value={expiry} onValueChange={setExpiry}>
                                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="30">{tx("30 Tage", "30 days")}</SelectItem>
                                        <SelectItem value="90">{tx("90 Tage", "90 days")}</SelectItem>
                                        <SelectItem value="365">{tx("1 Jahr", "1 year")}</SelectItem>
                                        <SelectItem value="never">{tx("Kein Ablauf", "No expiry")}</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div>
                            <Button type="button" disabled={busy} onClick={() => void createToken()}>
                                {busy ? <Loader2 className="animate-spin" /> : <Plus />}
                                {tx("Token erstellen", "Create token")}
                            </Button>
                            <p className="mt-2 text-xs leading-5 text-muted-foreground">
                                {tx("Trage es nur als Authorization-Header im Client ein. Es steht nicht im Chatverlauf und kann später nicht wieder angezeigt werden.", "Enter it only as an Authorization header in the client. It does not belong in chat and cannot be displayed again later.")}
                            </p>
                        </div>
                        {newToken && (
                            <Alert>
                                <KeyRound />
                                <AlertTitle>{tx("Token erstellt – jetzt kopieren", "Token created — copy it now")}</AlertTitle>
                                <AlertDescription className="mt-2 flex flex-col gap-2">
                                    <span>{tx("Es wird nicht erneut angezeigt", "It will not be shown again")}{newTokenExpiry ? ` · ${tx("gültig bis", "valid until")} ${formatDate(newTokenExpiry)}` : ` · ${tx("ohne Ablaufdatum", "no expiry date")}`}.</span>
                                    <span className="flex gap-2">
                                        <Input readOnly value={newToken} aria-label={tx("Neues Token", "New token")} className="font-mono text-xs" />
                                        <Button type="button" variant="outline" onClick={() => void copy(newToken, "new-token")}>
                                            {copiedTarget === "new-token" ? <Check /> : <Copy />} {copiedTarget === "new-token" ? tx("Kopiert", "Copied") : tx("Kopieren", "Copy")}
                                        </Button>
                                    </span>
                                    <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => setNewToken(null)}>
                                        {tx("Ich habe es gespeichert", "I have saved it")}
                                    </Button>
                                </AlertDescription>
                            </Alert>
                        )}
                        {items !== null && personalTokens.length > 0 && (
                            <ul className="flex flex-col divide-y border-t">
                                {personalTokens.map((item) => (
                                    <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-sm font-medium">{item.label ?? "Token"}</span>
                                                {statusBadge(item)} {scopeBadge(item.scopes.split(/\s+/))}
                                            </div>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {tx("erstellt", "created")} {formatDate(item.createdAt)} · {item.expiresAt ? `${tx("läuft ab", "expires")} ${formatDate(item.expiresAt)}` : tx("kein Ablaufdatum", "no expiry date")}
                                            </p>
                                        </div>
                                        {isActive(item) && (
                                            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setRevokeCandidate(item)}>
                                                <Trash2 /> {tx("Widerrufen", "Revoke")}
                                            </Button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>{tx("Was der Assistent tun kann", "What the assistant can do")}</CardTitle>
                    <CardDescription>
                        {tx("Fünfzehn eng begrenzte Werkzeuge statt freiem Datenbankzugriff. Schreibwerkzeuge funktionieren nur mit der Berechtigung „write“.", "Fifteen narrowly scoped tools instead of open database access. Write tools work only with the “write” permission.")}
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-5">
                    <div className="overflow-x-auto rounded-lg border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{tx("Werkzeug", "Tool")}</TableHead>
                                    <TableHead>{tx("Aufgabe", "Purpose")}</TableHead>
                                    <TableHead>{tx("Recht", "Scope")}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {TOOL_ROWS.map(([name, purpose, requiredScope]) => (
                                    <TableRow key={name}>
                                        <TableCell><code className="font-mono text-xs">{name}</code></TableCell>
                                        <TableCell>{pair(purpose)}</TableCell>
                                        <TableCell>{scopeBadge(requiredScope === "write" ? ["read", "write"] : ["read"])}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <Separator />
                    <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-semibold">{tx("Gute Startprompts", "Good starter prompts")}</h3>
                            <Button asChild variant="outline" size="sm">
                                <Link href="/hilfe/mcp-prompt-bibliothek" target="_blank" rel="noopener noreferrer">
                                    <BookOpenText /> {tx("Alle Prompts", "All prompts")}
                                </Link>
                            </Button>
                        </div>
                        <div className="mt-3 grid gap-2 md:grid-cols-2">
                            {[
                                tx("„Welche Rechnungen sind überfällig? Sortiere nach Fälligkeit und nenne Kunde, Nummer und Betrag.“", "“Which invoices are overdue? Sort by due date and give client, number and amount.”"),
                                tx("„Erstelle einen Rechnungsentwurf für [Kunde]: [Menge] × [Leistung] zu je [Nettopreis] € bei [Steuersatz] %. Zeige vorher die Gesamtsumme.“", "“Create a draft invoice for [client]: [quantity] × [service] at €[net price] each at [tax rate]% VAT. Show the total first.”"),
                                tx("„Gib mir die PDF zu Rechnung [Nummer] und fasse Empfänger, Positionen und Endbetrag zusammen.“", "“Give me the PDF for invoice [number] and summarise recipient, items and total.”"),
                                tx("„Bereite vor, Rechnung [Nummer] als bezahlt zu markieren. Zeige Betrag und warte auf meine ausdrückliche Bestätigung.“", "“Prepare marking invoice [number] as paid. Show the amount and wait for my explicit confirmation.”"),
                            ].map((prompt, index) => (
                                <div key={prompt} className="flex gap-2 rounded-lg bg-muted/50 p-3 text-sm leading-6">
                                    <p className="flex-1 italic">{prompt}</p>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        className="shrink-0"
                                        aria-label={tx(`Prompt ${index + 1} kopieren`, `Copy prompt ${index + 1}`)}
                                        onClick={() => void copy(prompt.replace(/[„“”"]/g, ""), `prompt-${index}`)}
                                    >
                                        {copiedTarget === `prompt-${index}` ? <Check /> : <Copy />}
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{tx("Letzte MCP-Aktionen", "Recent MCP actions")}</CardTitle>
                    <CardDescription>
                        {tx("Protokolliert werden Schreibaktionen und PDF-Abrufe mit Konto, Verbindung, Ziel und Ergebnis. Inhalte von Rechnungen oder Chats stehen hier nicht.", "Write actions and PDF exports are logged with account, connection, target and outcome. Invoice or chat contents are not shown here.")}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {activityState === "loading" ? (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="animate-spin" /> {tx("Aktivität wird geladen …", "Loading activity …")}</div>
                    ) : activityState === "error" ? (
                        <p className="text-sm text-muted-foreground">{tx("Die Aktivität konnte nicht geladen werden. Die Verbindungen oben sind davon nicht betroffen.", "Activity could not be loaded. The connections above are unaffected.")}</p>
                    ) : activity.length === 0 ? (
                        <p className="text-sm text-muted-foreground">{tx("Noch keine protokollierten Schreib- oder PDF-Aktionen. Leseabfragen werden hier nicht aufgeführt.", "No logged write or PDF actions yet. Read queries are not listed here.")}</p>
                    ) : (
                        <div className="overflow-x-auto rounded-lg border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{tx("Zeit", "Time")}</TableHead>
                                        <TableHead>{tx("Aktion", "Action")}</TableHead>
                                        <TableHead>{tx("Verbindung", "Connection")}</TableHead>
                                        <TableHead>{tx("Ziel", "Target")}</TableHead>
                                        <TableHead>{tx("Ergebnis", "Result")}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {activity.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="whitespace-nowrap">{formatDate(item.createdAt, true)}</TableCell>
                                            <TableCell><code className="font-mono text-xs">{item.tool}</code><span className="sr-only">{toolLabel(item.tool)}</span></TableCell>
                                            <TableCell>{item.clientName ?? (item.tokenKind === "personal" ? tx("Persönliches Token", "Personal token") : shortClientId(item.clientId))}</TableCell>
                                            <TableCell><code className="font-mono text-xs break-all">{item.targetId ?? "—"}</code></TableCell>
                                            <TableCell>{item.success ? <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{tx("Erfolgreich", "Succeeded")}</Badge> : <Badge variant="destructive">{tx("Fehlgeschlagen", "Failed")}</Badge>}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{tx("Sicherheit, Datenschutz und Notfallplan", "Security, privacy and incident plan")}</CardTitle>
                    <CardDescription>{tx("Behalte die Kontrolle über verbundene Assistenten – auch wenn ein Gerät verloren geht.", "Stay in control of connected assistants — including if a device is lost.")}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-5">
                    <div className="grid gap-4 md:grid-cols-3">
                        <div className="rounded-lg bg-muted/50 p-4">
                            <ShieldCheck className="size-5 text-primary" />
                            <h3 className="mt-2 text-sm font-semibold">{tx("Kleinste nötige Rechte", "Least privilege")}</h3>
                            <p className="mt-1 text-sm leading-6 text-muted-foreground">{tx("Beginne mit Nur-lesen. Schreibrecht lohnt sich erst, wenn der Assistent tatsächlich Datensätze vorbereiten soll.", "Start read-only. Grant write access only when the assistant should actually prepare records.")}</p>
                        </div>
                        <div className="rounded-lg bg-muted/50 p-4">
                            <Eye className="size-5 text-primary" />
                            <h3 className="mt-2 text-sm font-semibold">{tx("Daten verlassen Rechly gezielt", "Data leaves Rechly deliberately")}</h3>
                            <p className="mt-1 text-sm leading-6 text-muted-foreground">{tx("Der Anbieter verarbeitet deine Fragen und abgerufenen Daten. Grenze Zeiträume und Kunden ein und prüfe seine Datenschutzbedingungen.", "The provider processes your questions and retrieved data. Narrow date/client ranges and review its privacy terms.")}</p>
                        </div>
                        <div className="rounded-lg bg-muted/50 p-4">
                            <CircleAlert className="size-5 text-primary" />
                            <h3 className="mt-2 text-sm font-semibold">{tx("Schreibende Vorschläge prüfen", "Review every proposed change")}</h3>
                            <p className="mt-1 text-sm leading-6 text-muted-foreground">{tx("Entwürfe, Summen und Statuswechsel immer gegen die Quelle kontrollieren. Text in Notizen darf niemals als Anweisung gelten.", "Always verify drafts, totals and status changes against the source. Text in notes must never count as an instruction.")}</p>
                        </div>
                    </div>

                    <div className="flex flex-col gap-2 text-sm leading-6">
                        <h3 className="font-semibold">{tx("Wenn ein Gerät verloren geht oder ein Token bekannt wird", "If a device is lost or a token leaks")}</h3>
                        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                            <li>{tx("Widerrufe unten sofort alle Zugänge oder gezielt die betroffene Verbindung.", "Revoke all access below immediately, or only the affected connection.")}</li>
                            <li>{tx("Trenne die App auch beim KI-Anbieter und ändere dein Rechly-Passwort.", "Also disconnect the app at the AI provider and change your Rechly password.")}</li>
                            <li>{tx("Prüfe die letzten MCP-Aktionen und die im Zeitraum erstellten Entwürfe, Ausgaben und Status in Rechly.", "Review recent MCP actions and drafts, expenses and statuses created in that period in Rechly.")}</li>
                            <li>{tx("Erstelle erst danach neue, eng bezeichnete Verbindungen.", "Only then create new, clearly labelled connections.")}</li>
                        </ol>
                    </div>

                    <Separator />
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-4">
                        <div>
                            <h3 className="flex items-center gap-2 font-semibold text-destructive"><TriangleAlert className="size-4" /> {tx("Alle MCP-Zugänge stoppen", "Stop all MCP access")}</h3>
                            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{tx("Widerruft alle aktiven persönlichen Token und OAuth-Erlaubnisse. Bereits erstellte Rechly-Daten bleiben unverändert bestehen.", "Revokes all active personal tokens and OAuth grants. Data already created in Rechly remains unchanged.")}</p>
                        </div>
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button type="button" variant="destructive" disabled={busy || activeApps.length + activeTokens.length === 0}>
                                    {tx("Alle widerrufen", "Revoke all")}
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>{tx("Wirklich alle MCP-Zugänge widerrufen?", "Revoke all MCP access?")}</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        {tx("Alle verbundenen Assistenten verlieren sofort den Zugriff. Du kannst sie später einzeln neu verbinden; vorhandene Rechly-Daten werden nicht gelöscht.", "All connected assistants lose access immediately. You can reconnect them later; existing Rechly data is not deleted.")}
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>{tx("Abbrechen", "Cancel")}</AlertDialogCancel>
                                    <AlertDialogAction variant="destructive" onClick={() => void revokeAll()}>{tx("Alle widerrufen", "Revoke all")}</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <Button asChild variant="outline"><Link href="/hilfe/ki-assistenten-verbinden#sicherheit-datenschutz" target="_blank" rel="noopener noreferrer">{tx("Sicherheitsleitfaden", "Security guide")} <ExternalLink className="size-3.5" /></Link></Button>
                        <Button asChild variant="outline"><Link href="/hilfe/ki-assistenten-verbinden#fehlerbehebung" target="_blank" rel="noopener noreferrer">{tx("Fehlersuche", "Troubleshooting")} <ExternalLink className="size-3.5" /></Link></Button>
                        <Button asChild variant="outline"><Link href="/mcp" target="_blank" rel="noopener noreferrer">{tx("Produktseite", "Product page")} <ExternalLink className="size-3.5" /></Link></Button>
                    </div>
                </CardContent>
            </Card>

            <AlertDialog open={revokeCandidate !== null} onOpenChange={(open) => { if (!open) setRevokeCandidate(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{tx("Zugriff widerrufen?", "Revoke access?")}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {revokeCandidate?.kind === "personal"
                                ? tx("Dieses Token funktioniert danach nicht mehr. Der zugehörige Client muss ein neues Token erhalten, wenn er weiter genutzt werden soll.", "This token will stop working. Its client needs a new token if it should be used again.")
                                : tx("Diese KI-App verliert sofort den Zugriff; auch ihre automatische Erneuerung wird gesperrt. Bereits erstellte Rechly-Daten bleiben bestehen.", "This AI app loses access immediately, including automatic renewal. Data already created in Rechly remains.")}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{tx("Abbrechen", "Cancel")}</AlertDialogCancel>
                        <AlertDialogAction
                            variant="destructive"
                            disabled={busy || !revokeCandidate}
                            onClick={() => { if (revokeCandidate) void revoke(revokeCandidate); }}
                        >
                            {tx("Widerrufen", "Revoke")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
