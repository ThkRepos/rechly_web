"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
    ArrowLeftRight, Calculator, CalendarDays, CalendarClock, CircleHelp, Clock, FileText,
    FolderKanban, Inbox, BriefcaseBusiness, Landmark, LayoutDashboard, Plug, Plus, Repeat, Settings, ShoppingBag, Tags, Users, Wallet,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/currencyUtils";
import { isInboxEnabled, isMcpEnabled } from "@/lib/features";
import { useClientStore, useInvoiceStore } from "@/store";
import InvoiceStatusBadge from "@/components/dashboard/InvoiceStatusBadge";
import {
    CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";

interface CommandEntry {
    key: string;
    label: string;
    hint?: string;
    icon: React.ReactNode;
    path: string;
}

export default function CommandPalette({
    open,
    onClose,
}: {
    open: boolean;
    onClose: () => void;
}) {
    const router = useRouter();
    const { language } = useLanguage();
    const l = (de: string, en: string) => (language === "de" ? de : en);

    // Besides pages and actions, the search finds invoices and customers by number or name.
    const [query, setQuery] = useState("");
    const { invoices, fetchInvoices } = useInvoiceStore();
    const { clients, fetchClients } = useClientStore();
    useEffect(() => {
        if (!open) return;
        void fetchInvoices();
        void fetchClients();
    }, [open, fetchInvoices, fetchClients]);
    const needle = query.trim().toLowerCase();
    const invoiceHits = needle.length < 2
        ? []
        : invoices.filter((invoice) => `${invoice.invoice_number} ${invoice.client?.name ?? ""}`.toLowerCase().includes(needle)).slice(0, 6);
    const clientHits = needle.length < 2
        ? []
        : clients.filter((client) => `${client.name} ${client.city ?? ""} ${client.email ?? ""}`.toLowerCase().includes(needle)).slice(0, 5);
    const open_ = (path: string) => {
        onClose();
        router.push(path);
    };

    const commands: CommandEntry[] = [
        { key: "new-invoice", label: l("Neue Rechnung erstellen", "Create new invoice"), hint: l("Aktion", "Action"), icon: <Plus />, path: "/dashboard/invoices/create" },
        { key: "new-offer", label: l("Neues Angebot erstellen", "Create new quote"), hint: l("Aktion", "Action"), icon: <Plus />, path: "/dashboard/offers/create" },
        { key: "new-client", label: l("Neuen Kunden anlegen", "Add new client"), hint: l("Aktion", "Action"), icon: <Plus />, path: "/dashboard/clients?new=1" },
        { key: "new-expense", label: l("Neue Ausgabe erfassen", "Add new expense"), hint: l("Aktion", "Action"), icon: <Plus />, path: "/dashboard/expenses?new=1" },
        { key: "home", label: l("Übersicht", "Overview"), icon: <LayoutDashboard />, path: "/dashboard" },
        { key: "invoices", label: l("Rechnungen", "Invoices"), icon: <FileText />, path: "/dashboard/invoices" },
        { key: "offers", label: l("Angebote", "Quotes"), icon: <Tags />, path: "/dashboard/offers" },
        { key: "recurring", label: l("Wiederkehrende Rechnungen", "Recurring invoices"), icon: <Repeat />, path: "/dashboard/recurring" },
        { key: "clients", label: l("Kunden", "Clients"), icon: <Users />, path: "/dashboard/clients" },
        { key: "products", label: l("Produkte & Leistungen", "Products & services"), icon: <ShoppingBag />, path: "/dashboard/products" },
        ...(isInboxEnabled() ? [{ key: "inbox", label: l("Rechnungseingang", "Invoice inbox"), icon: <Inbox />, path: "/dashboard/inbox" }] : []),
        { key: "advisor", label: l("Steuerberater-Paket", "Tax adviser package"), icon: <BriefcaseBusiness />, path: "/dashboard/steuerberater" },
        { key: "expenses", label: l("Ausgaben", "Expenses"), icon: <Wallet />, path: "/dashboard/expenses" },
        { key: "bank", label: l("Bank & Abgleich", "Bank & reconciliation"), icon: <Landmark />, path: "/dashboard/bank" },
        { key: "reports", label: l("Berichte & Controlling", "Reports & controlling"), icon: <Calculator />, path: "/dashboard/reports" },
        { key: "calendar", label: l("Kalender & Termine", "Calendar & appointments"), icon: <CalendarDays />, path: "/dashboard/calendar" },
        { key: "bookings", label: l("Buchungen & Zeiten", "Bookings & hours"), icon: <CalendarClock />, path: "/dashboard/termine/buchungen" },
        { key: "workspace", label: l("Projekte & Aufgaben", "Projects & tasks"), icon: <FolderKanban />, path: "/dashboard/workspace" },
        { key: "time", label: l("Zeiterfassung", "Time tracking"), icon: <Clock />, path: "/dashboard/workspace/time" },
        { key: "migration", label: l("Daten-Umzug & Import", "Migration & import"), icon: <ArrowLeftRight />, path: "/dashboard/migration" },
        { key: "settings", label: l("Einstellungen", "Settings"), icon: <Settings />, path: "/dashboard/settings" },
        { key: "help", label: l("Hilfe & Anleitungen", "Help (German)"), icon: <CircleHelp />, path: "/hilfe" },
        ...(isMcpEnabled() ? [{ key: "mcp-connections", label: l("KI & MCP verbinden (ChatGPT, Claude, Grok, Gemini)", "Connect AI & MCP (ChatGPT, Claude, Grok, Gemini)"), hint: "MCP", icon: <Plug />, path: "/dashboard/ai?tab=connections" }] : []),
    ];

    const run = (command: CommandEntry) => {
        open_(command.path);
    };

    return (
        <CommandDialog open={open} onOpenChange={(next) => { if (!next) onClose(); }} title={l("Befehl suchen", "Search command")} description={l("Seite, Aktion, Rechnung oder Kunde suchen", "Search a page, action, invoice or client")}>
            <CommandInput value={query} onValueChange={setQuery} placeholder={l("Seite, Rechnung oder Kunde suchen …", "Search a page, invoice or client …")} aria-label={l("Befehl suchen", "Search command")} />
            <CommandList>
                <CommandEmpty>{l("Nichts gefunden.", "Nothing found.")}</CommandEmpty>
                {invoiceHits.length > 0 && (
                    <CommandGroup heading={l("Rechnungen", "Invoices")}>
                        {invoiceHits.map((invoice) => (
                            <CommandItem
                                key={invoice.id}
                                value={`${invoice.invoice_number} ${invoice.client?.name ?? ""} ${invoice.id}`}
                                onSelect={() => open_(`/dashboard/invoices/${invoice.id}`)}
                            >
                                <span className="text-primary"><FileText /></span>
                                <span className="min-w-0 flex-1 truncate">
                                    <span className="font-medium">{invoice.invoice_number}</span>
                                    {invoice.client?.name ? ` · ${invoice.client.name}` : ""}
                                </span>
                                <span className="hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:inline">{formatCurrency(invoice.total_gross, language)}</span>
                                <InvoiceStatusBadge invoice={invoice} />
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                {clientHits.length > 0 && (
                    <CommandGroup heading={l("Kunden", "Clients")}>
                        {clientHits.map((client) => (
                            <CommandItem
                                key={client.id}
                                value={`${client.name} ${client.city ?? ""} ${client.email ?? ""} ${client.id}`}
                                onSelect={() => open_(`/dashboard/clients?client=${client.id}`)}
                            >
                                <span className="text-primary"><Users /></span>
                                <span className="min-w-0 flex-1 truncate font-medium">{client.name}</span>
                                {client.city && <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{client.city}</span>}
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                <CommandGroup heading={needle.length >= 2 && (invoiceHits.length > 0 || clientHits.length > 0) ? l("Seiten und Aktionen", "Pages and actions") : undefined}>
                    {commands.map((command) => (
                        <CommandItem key={command.key} value={command.label} onSelect={() => run(command)}>
                            <span className="text-primary">{command.icon}</span>
                            <span className="flex-1">{command.label}</span>
                            {command.hint && <Badge variant="secondary" className="text-[11px]">{command.hint}</Badge>}
                            {/* The route is a hint for keyboard users; on phones it only squeezes the label */}
                            <span className="hidden text-[11px] text-muted-foreground sm:inline">{command.path.replace("/dashboard", "").replace(/\?.*$/, "") || "/"}</span>
                        </CommandItem>
                    ))}
                </CommandGroup>
            </CommandList>
            <div className="hidden gap-4 border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:flex">
                <span>↑↓ {l("Navigieren", "Navigate")}</span>
                <span>↵ {l("Öffnen", "Open")}</span>
                <span>Esc {l("Schließen", "Close")}</span>
            </div>
        </CommandDialog>
    );
}
