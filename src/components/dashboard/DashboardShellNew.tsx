"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    ArrowLeftRight, Calculator, ChevronDown, CalendarDays, CalendarClock, CircleHelp, Clock, FileText, FolderKanban,
    Inbox, BriefcaseBusiness, BookUser, Landmark, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plus, Repeat,
    Languages, MessageSquare, Plug, Search, Settings, ShoppingBag, Star, Tags, Users, Wallet,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { isDesktopRuntime } from "@/lib/runtime";
import { isAdvisorEnabled, isInboxEnabled, isMcpEnabled, isTermineEnabled, isWorkspaceEnabled } from "@/lib/features";
import { getRepoUrl, OMR_REVIEWS_URL } from "@/lib/env";
import { cn } from "@/lib/utils";
import { AI_PAGE_PATH } from "@/lib/dashboardRoutes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
    DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, TriangleAlert } from "lucide-react";
import WorkspaceActivity from "@/components/workspace/WorkspaceActivity";
import CommandPalette from "@/components/dashboard/CommandPalette";
import UpdateBanner from "@/components/dashboard/UpdateBanner";
import { VerifyEmailBanner } from "@/components/dashboard/VerifyEmail";
import { AppearanceSelect } from "./DashboardAppearance";
import LanguageSelectNew from "./LanguageSelectNew";

interface NavItem { key: string; icon: ReactNode; label: string }
interface NavGroup { id: string; label: string; items: NavItem[] }

const SIDEBAR_KEY = "rechly.dashboard.sidebar";
const NAV_GROUPS_KEY = "rechly.dashboard.navClosed";

/** A small UI preference kept in this browser; reading and writing never throw. */
function readStored(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
}
function writeStored(key: string, value: string) {
    try { localStorage.setItem(key, value); } catch { /* The preference simply lasts for this visit. */ }
}

/**
 * The only scrolling region of the sidebar. Fades the edge that still has
 * hidden items so a clipped menu never looks complete.
 */
function SidebarScroll({ children }: { children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const [edges, setEdges] = useState({ top: false, bottom: false });
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const update = () => {
            const top = el.scrollTop > 2;
            const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
            setEdges((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
        };
        update();
        el.addEventListener("scroll", update, { passive: true });
        const observer = new ResizeObserver(update);
        observer.observe(el);
        if (el.firstElementChild) observer.observe(el.firstElementChild);
        return () => { el.removeEventListener("scroll", update); observer.disconnect(); };
    }, []);
    return (
        <div className="relative flex min-h-0 flex-1 flex-col">
            <div ref={ref} className="min-h-0 flex-1 overflow-y-auto">{children}</div>
            <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-sidebar to-transparent transition-opacity", edges.top ? "opacity-100" : "opacity-0")} />
            <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 bottom-0 flex h-10 items-end justify-center bg-gradient-to-t from-sidebar via-sidebar/80 to-transparent pb-0.5 transition-opacity", edges.bottom ? "opacity-100" : "opacity-0")}>
                <ChevronDown className="size-4 text-muted-foreground" />
            </div>
        </div>
    );
}

const FEEDBACK_MAILTO = "mailto:admin@rechly.de?subject=Rechly%20Feedback";

const pageTitles: Record<string, string> = {
    "/dashboard": "dashboard.home",
    "/dashboard/invoices": "dashboard.invoices",
    "/dashboard/offers": "dashboard.offers",
    "/dashboard/recurring": "recurring.title",
    "/dashboard/clients": "dashboard.clients",
    "/dashboard/products": "dashboard.products",
    "/dashboard/expenses": "dashboard.expenses",
    "/dashboard/inbox": "inbox.title",
    "/dashboard/steuerberater": "advisor.title",
    "/dashboard/mandanten": "advisor.clients.title",
    "/dashboard/bank": "dashboard.bank",
    "/dashboard/reports": "dashboard.reports",
    "/dashboard/settings": "dashboard.settings",
    "/dashboard/migration": "dashboard.migration",
};

export default function DashboardShellNew({ children }: { children: ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const { user, loading, logout, isAnonymous } = useAuth();
    const { language, setLanguage, t } = useLanguage();
    const de = language === "de";
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [closedGroups, setClosedGroups] = useState<string[]>([]);
    const [mobileOpen, setMobileOpen] = useState(false);

    // Sidebar width and folded menu groups are remembered per browser. They are read after
    // the first render so the server HTML and the first client render agree.
    useEffect(() => {
        setCollapsed(readStored(SIDEBAR_KEY) === "collapsed");
        try {
            const stored: unknown = JSON.parse(readStored(NAV_GROUPS_KEY) ?? "[]");
            if (Array.isArray(stored)) setClosedGroups(stored.filter((id): id is string => typeof id === "string"));
        } catch { /* An unreadable value means: everything open. */ }
    }, []);
    const toggleCollapsed = () => {
        setCollapsed((value) => {
            writeStored(SIDEBAR_KEY, value ? "expanded" : "collapsed");
            return !value;
        });
    };
    const toggleGroup = (id: string) => {
        setClosedGroups((current) => {
            const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
            writeStored(NAV_GROUPS_KEY, JSON.stringify(next));
            return next;
        });
    };

    const workspaceEnabled = isWorkspaceEnabled();
    const termineEnabled = isTermineEnabled();
    const mcpEnabled = isMcpEnabled();
    const inboxEnabled = isInboxEnabled();
    const advisorEnabled = isAdvisorEnabled();
    // "Mandanten" only appears for people who were invited as a tax adviser.
    const [hasAdvisorClients, setHasAdvisorClients] = useState(false);
    // Accounts created through an adviser invitation see only what an adviser needs,
    // until they switch the full app on for their own bookkeeping.
    const [advisorOnly, setAdvisorOnly] = useState(false);

    const fullGroups: NavGroup[] = [
        { id: "home", label: "", items: [{ key: "/dashboard", icon: <LayoutDashboard />, label: t("dashboard.home") }] },
        ...((workspaceEnabled || termineEnabled)
            ? [{
                  id: "planning",
                  label: de ? "Planung & Projekte" : "Scheduling & Projects",
                  items: [
                      { key: "/dashboard/calendar", icon: <CalendarDays />, label: de ? "Kalender & Termine" : "Calendar" },
                      ...(termineEnabled ? [{ key: "/dashboard/termine/buchungen", icon: <CalendarClock />, label: de ? "Buchungen & Zeiten" : "Bookings & Hours" }] : []),
                      ...(workspaceEnabled
                          ? [
                                { key: "/dashboard/workspace", icon: <FolderKanban />, label: de ? "Projekte & Aufgaben" : "Projects & Tasks" },
                                { key: "/dashboard/workspace/time", icon: <Clock />, label: de ? "Zeiterfassung" : "Time & Billing" },
                            ]
                          : []),
                  ],
              }]
            : []),
        {
            id: "documents",
            label: t("dashboard.navDocuments"),
            items: [
                { key: "/dashboard/offers", icon: <Tags />, label: t("dashboard.offers") },
                { key: "/dashboard/invoices", icon: <FileText />, label: t("dashboard.invoices") },
                { key: "/dashboard/recurring", icon: <Repeat />, label: t("dashboard.recurring") },
            ],
        },
        {
            id: "accounting",
            label: t("dashboard.navAccounting"),
            items: [
                ...(inboxEnabled ? [{ key: "/dashboard/inbox", icon: <Inbox />, label: t("inbox.title") }] : []),
                { key: "/dashboard/expenses", icon: <Wallet />, label: t("dashboard.expenses") },
                { key: "/dashboard/bank", icon: <Landmark />, label: t("dashboard.bank") },
                { key: "/dashboard/reports", icon: <Calculator />, label: de ? "Berichte & Controlling" : "Reports & Controlling" },
                { key: "/dashboard/steuerberater", icon: <BriefcaseBusiness />, label: t("advisor.title") },
                ...(hasAdvisorClients ? [{ key: "/dashboard/mandanten", icon: <BookUser />, label: t("advisor.clients.title") }] : []),
            ],
        },
        {
            id: "master",
            label: de ? "Stammdaten & System" : "Contacts & Catalog",
            items: [
                { key: "/dashboard/clients", icon: <Users />, label: t("dashboard.clients") },
                { key: "/dashboard/products", icon: <ShoppingBag />, label: de ? "Produkte & Leistungen" : "Products & Services" },
                { key: "/dashboard/migration", icon: <ArrowLeftRight />, label: t("dashboard.migration") },
                { key: AI_PAGE_PATH, icon: <Plug />, label: t(mcpEnabled ? "aiPage.title" : "aiPage.titleShort") },
            ],
        },
    ];

    const groups: NavGroup[] = advisorOnly
        ? [{ id: "advisor", label: "", items: [{ key: "/dashboard/mandanten", icon: <BookUser />, label: t("advisor.clients.title") }] }]
        : fullGroups;

    const selectedKey = (() => {
        if (pathname === "/dashboard/calendar" || pathname === "/dashboard/workspace/calendar" || pathname === "/dashboard/termine/kalender") return "/dashboard/calendar";
        if (pathname.startsWith("/dashboard/termine")) return "/dashboard/termine/buchungen";
        if (pathname.startsWith("/dashboard/workspace/time")) return "/dashboard/workspace/time";
        if (pathname.startsWith("/dashboard/workspace/reports")) return "/dashboard/reports";
        if (pathname.startsWith("/dashboard/workspace/overview")) return "/dashboard";
        if (pathname.startsWith("/dashboard/workspace")) return "/dashboard/workspace";
        for (const prefix of [AI_PAGE_PATH, "/dashboard/invoices", "/dashboard/offers", "/dashboard/recurring", "/dashboard/inbox", "/dashboard/steuerberater", "/dashboard/mandanten", "/dashboard/expenses", "/dashboard/bank", "/dashboard/reports", "/dashboard/clients", "/dashboard/products", "/dashboard/migration"]) {
            if (pathname.startsWith(prefix)) return prefix;
        }
        return pathname;
    })();

    const settingsSelected = pathname === "/dashboard/settings" || pathname.startsWith("/dashboard/settings/");
    const headerTitle = settingsSelected
        ? t("dashboard.settings")
        : pathname.startsWith("/dashboard/workspace/overview")
          ? de ? "Business-Übersicht" : "Business overview"
          : selectedKey === "/dashboard/calendar"
          ? de ? "Kalender & Termine" : "Calendar"
          : selectedKey === "/dashboard/termine/buchungen"
            ? de ? "Buchungen & Zeiten" : "Bookings & Hours"
            : selectedKey === "/dashboard/workspace"
              ? de ? "Projekte & Aufgaben" : "Projects & Tasks"
              : selectedKey === "/dashboard/workspace/time"
                ? de ? "Zeiterfassung" : "Time & Billing"
                : selectedKey === "/dashboard/reports"
                  ? de ? "Berichte & Controlling" : "Reports & Controlling"
                  : selectedKey === "/dashboard/products"
                    ? de ? "Produkte & Leistungen" : "Products & Services"
                    : selectedKey === AI_PAGE_PATH
                      ? t(mcpEnabled ? "aiPage.title" : "aiPage.titleShort")
                      : pageTitles[selectedKey]
                        ? t(pageTitles[selectedKey])
                        : t("dashboard.home");

    // The browser tab names the page ("Rechnungen | Rechly"), so several open tabs and the
    // browser history stay tellable apart. Create/detail pages get their own name.
    const subPageTitle = (() => {
        const sub: Array<[RegExp, string, string]> = [
            [/^\/dashboard\/invoices\/create/, "Neue Rechnung", "New invoice"],
            [/^\/dashboard\/invoices\/[^/]+\/edit/, "Rechnung bearbeiten", "Edit invoice"],
            [/^\/dashboard\/invoices\/[^/]+\/pdf/, "Rechnung als PDF", "Invoice PDF"],
            [/^\/dashboard\/invoices\/[^/]+/, "Rechnung", "Invoice"],
            [/^\/dashboard\/offers\/create/, "Neues Angebot", "New quote"],
            [/^\/dashboard\/offers\/[^/]+/, "Angebot", "Quote"],
            [/^\/dashboard\/recurring\/create/, "Neue Vorlage", "New template"],
            [/^\/dashboard\/inbox\/[^/]+/, "Eingangsrechnung", "Incoming invoice"],
        ];
        const hit = sub.find(([pattern]) => pattern.test(pathname));
        return hit ? (de ? hit[1] : hit[2]) : null;
    })();
    const tabTitle = `${subPageTitle ?? headerTitle} | Rechly`;
    useEffect(() => {
        document.title = tabTitle;
        // Next.js can write the layout's static title after a client-side navigation; set ours again after it.
        const timer = window.setTimeout(() => { document.title = tabTitle; }, 50);
        return () => window.clearTimeout(timer);
    }, [tabTitle]);

    useEffect(() => {
        if (!loading && !user) router.push("/login");
    }, [user, loading, router]);

    const userId = user?.$id;
    useEffect(() => {
        if (!advisorEnabled || !userId) return;
        let active = true;
        fetch("/api/advisor/clients", { cache: "no-store" })
            .then((response) => (response.ok ? response.json() : null))
            .then((data: { clients?: unknown[]; me?: { advisorOnly?: boolean } } | null) => {
                if (!active) return;
                setHasAdvisorClients(Boolean(data?.clients?.length));
                setAdvisorOnly(data?.me?.advisorOnly === true);
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, [advisorEnabled, userId]);

    useEffect(() => {
        if (advisorOnly && pathname === "/dashboard") router.replace("/dashboard/mandanten");
    }, [advisorOnly, pathname, router]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setPaletteOpen((v) => !v);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    useEffect(() => { setMobileOpen(false); }, [pathname]);

    const handleLogout = async () => { await logout(); router.push("/login"); };
    const go = (key: string) => { setMobileOpen(false); router.push(key); };

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-background">
                <Loader2 className="size-8 animate-spin text-primary" />
            </div>
        );
    }
    if (!user) return null;

    const nav = (isCollapsed: boolean) => (
        <nav className="flex flex-col gap-1.5 pb-1" aria-label="Dashboard">
            {groups.map((group) => {
                // A folded group still shows the page you are on, so the menu never hides where you are.
                const folded = !isCollapsed && Boolean(group.label) && closedGroups.includes(group.id);
                const items = folded ? group.items.filter((item) => item.key === selectedKey) : group.items;
                return (
                    <div key={group.id} className="flex flex-col gap-px">
                        {group.label && !isCollapsed && (
                            <button
                                type="button"
                                onClick={() => toggleGroup(group.id)}
                                aria-expanded={!folded}
                                className="group/label flex h-7 items-center justify-between rounded-md px-3 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                                <span className="truncate">{group.label}</span>
                                <ChevronDown className={cn("size-3.5 shrink-0 opacity-0 transition-[opacity,transform] duration-200 group-hover/label:opacity-100 group-focus-visible/label:opacity-100", folded && "-rotate-90 opacity-100")} />
                            </button>
                        )}
                        {group.label && isCollapsed && <div aria-hidden className="mx-auto my-1 h-px w-6 bg-border" />}
                        {items.map((item) => {
                            const active = selectedKey === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => go(item.key)}
                                    aria-current={active ? "page" : undefined}
                                    title={isCollapsed ? item.label : undefined}
                                    className={cn(
                                        "dashboard-nav-item relative flex min-h-[34px] items-center gap-3 rounded-lg px-3 text-sm transition-colors [&_svg]:size-[18px] [&_svg]:shrink-0",
                                        active
                                            ? "is-active bg-primary/10 font-semibold text-primary dark:bg-primary/15"
                                            : "font-medium text-foreground/75 hover:bg-accent hover:text-foreground",
                                        isCollapsed && "justify-center px-0",
                                    )}
                                >
                                    {item.icon}
                                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                                </button>
                            );
                        })}
                    </div>
                );
            })}
        </nav>
    );

    const tabs: NavItem[] = [
        { key: "/dashboard", icon: <LayoutDashboard />, label: de ? "Start" : "Home" },
        { key: "/dashboard/invoices", icon: <FileText />, label: t("dashboard.invoices") },
        { key: "/dashboard/expenses", icon: <Wallet />, label: t("dashboard.expenses") },
    ];
    const tab = (item: NavItem) => {
        const active = selectedKey === item.key;
        return (
            <button
                key={item.key}
                type="button"
                onClick={() => go(item.key)}
                aria-current={active ? "page" : undefined}
                className={cn("dashboard-tab flex min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-medium [&_svg]:size-5", active ? "is-active text-primary" : "text-muted-foreground")}
            >
                {item.icon}
                <span className="max-w-full truncate px-1">{item.label}</span>
            </button>
        );
    };

    const sidebarFooter = (isCollapsed: boolean) => (
        <div className="flex flex-col gap-px border-t border-border pt-2">
            <button type="button" onClick={() => go("/dashboard/settings")} aria-current={settingsSelected ? "page" : undefined}
                className={cn("dashboard-nav-item relative flex min-h-[34px] items-center gap-3 rounded-lg px-3 text-sm transition-colors [&_svg]:size-[18px]",
                    settingsSelected ? "is-active bg-primary/10 font-semibold text-primary dark:bg-primary/15" : "font-medium text-foreground/75 hover:bg-accent hover:text-foreground", isCollapsed && "justify-center px-0")}
                title={isCollapsed ? t("dashboard.settings") : undefined}>
                <Settings />{!isCollapsed && <span>{t("dashboard.settings")}</span>}
            </button>
            <a href={FEEDBACK_MAILTO}
                className={cn("flex min-h-8 items-center gap-2.5 rounded-lg px-3 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-4", isCollapsed && "justify-center px-0")}
                title={isCollapsed ? t("dashboard.feedbackAria") : undefined}
                aria-label={isCollapsed ? t("dashboard.feedbackAria") : undefined}>
                <MessageSquare />{!isCollapsed && <span className="truncate">{t("dashboard.feedbackCta")}</span>}
            </a>
            <a href={OMR_REVIEWS_URL} target="_blank" rel="noopener noreferrer"
                className={cn("flex min-h-8 items-center gap-2.5 rounded-lg px-3 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-4", isCollapsed && "justify-center px-0")}
                title={t("dashboard.reviewAria")}
                aria-label={t("dashboard.reviewAria")}>
                <Star />{!isCollapsed && <span className="truncate">{t("dashboard.reviewCta")}</span>}
            </a>
        </div>
    );

    const sidebar = (isCollapsed: boolean) => (
        <div className="flex h-full flex-col gap-3 p-3">
            <div className={cn("flex items-center gap-2.5 px-2 pt-1", isCollapsed && "justify-center px-0")}>
                <Image src="/logo.png" alt="" width={36} height={36} priority className="rounded-lg" />
                {!isCollapsed && <span className="text-lg font-bold tracking-tight">Rechly</span>}
            </div>
            {!advisorOnly && (
                <Button type="button" onClick={() => go("/dashboard/invoices/create")} className={cn("w-full", isCollapsed && "px-0")}>
                    <Plus />{!isCollapsed && t("dashboard.newInvoice")}
                </Button>
            )}
            <SidebarScroll>{nav(isCollapsed)}</SidebarScroll>
            {sidebarFooter(isCollapsed)}
        </div>
    );

    return (
        <div className="min-h-screen bg-background text-foreground">
            {/* Desktop sidebar */}
            <aside className={cn("dashboard-sidebar fixed inset-y-0 left-0 z-40 hidden overflow-hidden border-r border-border bg-sidebar text-sidebar-foreground lg:block", collapsed ? "w-[76px]" : "w-60")}>
                {sidebar(collapsed)}
            </aside>

            {/* Mobile drawer */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent side="left" className="w-[290px] p-0">
                    <SheetHeader className="sr-only"><SheetTitle>Rechly</SheetTitle></SheetHeader>
                    {sidebar(false)}
                </SheetContent>
            </Sheet>

            <div className={cn("dashboard-main flex min-h-screen flex-col", collapsed ? "lg:pl-[76px]" : "lg:pl-60")}>
                <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur sm:px-4">
                    <Button type="button" variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label={de ? "Navigation öffnen" : "Open navigation"}>
                        <Menu />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={toggleCollapsed}
                        aria-label={collapsed ? (de ? "Navigation ausklappen" : "Expand navigation") : (de ? "Navigation einklappen" : "Collapse navigation")}>
                        {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
                    </Button>
                    <h1 className="min-w-0 truncate font-semibold text-[17px]! leading-6! md:text-lg!">{headerTitle}</h1>
                    {isDesktopRuntime && <Badge variant="secondary" className="hidden 2xl:inline-flex">Offline · Local</Badge>}

                    <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setPaletteOpen(true)}
                            className="hidden h-9 w-36 justify-start gap-2 text-muted-foreground md:inline-flex 2xl:w-44" aria-label={de ? "Suche öffnen (Strg+K)" : "Open search (Ctrl+K)"}>
                            <Search className="size-4" />
                            <span className="flex-1 text-left">{de ? "Suchen …" : "Search …"}</span>
                            <kbd className="text-[11px]">⌘K</kbd>
                        </Button>
                        <Button type="button" variant="ghost" size="icon" onClick={() => setPaletteOpen(true)} className="md:hidden" aria-label={de ? "Suche öffnen" : "Open search"}>
                            <Search />
                        </Button>
                        <AppearanceSelect />
                        <span className="hidden sm:block"><LanguageSelectNew /></span>
                        <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 px-2.5" asChild>
                            <a href={FEEDBACK_MAILTO} title={t("dashboard.feedbackAria")} aria-label={t("dashboard.feedbackAria")}>
                                <MessageSquare />
                                <span className="hidden sm:inline">{t("dashboard.feedbackShort")}</span>
                            </a>
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button type="button" variant="ghost" className="h-9 gap-2 px-1.5">
                                    <Avatar className="size-7"><AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary dark:bg-primary/20">{(user?.email ?? "?").slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>
                                    <span className="hidden max-w-44 truncate text-sm xl:inline">{user?.email || t("settings.guest")}</span>
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuLabel className="truncate">{user?.email || t("settings.guest")}</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => go("/dashboard/settings")}><Settings />{t("dashboard.settings")}</DropdownMenuItem>
                                <DropdownMenuItem className="sm:hidden" onClick={() => setLanguage(de ? "en" : "de")}>
                                    <Languages />{de ? "Switch to English" : "Auf Deutsch wechseln"}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem asChild>
                                    <Link href="/hilfe" target="_blank" rel="noopener noreferrer"><CircleHelp />{t("dashboard.helpLink")}</Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                    <a href={getRepoUrl()} target="_blank" rel="noopener noreferrer"><Star />{t("dashboard.starOnGithub")}</a>
                                </DropdownMenuItem>
                                {!isDesktopRuntime && <DropdownMenuSeparator />}
                                {!isDesktopRuntime && (
                                    <DropdownMenuItem onClick={handleLogout}><LogOut />{t("auth.logout")}</DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </header>

                <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 pt-4 pb-[calc(1rem+var(--dash-tabbar))] sm:px-5 sm:pt-6 sm:pb-[calc(1.5rem+var(--dash-tabbar))]">
                    {isAnonymous && (
                        <Alert className="mb-4">
                            <AlertTitle>{t("dashboard.guestModeActive")}</AlertTitle>
                            <AlertDescription>
                                {t("dashboard.guestModeDesc")}
                                <Link href="/register" className="font-semibold underline underline-offset-2">{t("dashboard.guestModeRegister")}</Link>
                                {t("dashboard.guestModeSuffix")}
                            </AlertDescription>
                        </Alert>
                    )}
                    <UpdateBanner />
                    <VerifyEmailBanner />
                    <WorkspaceActivity />
                    <div key={pathname} className="dashboard-page-enter">{children}</div>
                </main>
            </div>

            {/* Phones and small tablets: the four places people go most, one thumb away. */}
            {!advisorOnly && (
                <nav className="dashboard-tabbar fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background/95 backdrop-blur lg:hidden" aria-label={de ? "Schnellzugriff" : "Quick access"}>
                    {tabs.slice(0, 2).map(tab)}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button type="button" className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-primary outline-none" aria-label={de ? "Neu anlegen" : "Create"}>
                                <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_4px_12px_rgba(40,85,217,0.28)] transition-transform active:scale-95"><Plus className="size-5" /></span>
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent side="top" align="center" sideOffset={10} className="w-56">
                            <DropdownMenuLabel>{de ? "Neu anlegen" : "Create"}</DropdownMenuLabel>
                            <DropdownMenuItem className="min-h-11" onClick={() => go("/dashboard/invoices/create")}><FileText />{de ? "Rechnung" : "Invoice"}</DropdownMenuItem>
                            <DropdownMenuItem className="min-h-11" onClick={() => go("/dashboard/offers/create")}><Tags />{de ? "Angebot" : "Quote"}</DropdownMenuItem>
                            <DropdownMenuItem className="min-h-11" onClick={() => go("/dashboard/expenses?new=1")}><Wallet />{de ? "Ausgabe" : "Expense"}</DropdownMenuItem>
                            <DropdownMenuItem className="min-h-11" onClick={() => go("/dashboard/clients?new=1")}><Users />{de ? "Kunde" : "Client"}</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    {tabs.slice(2).map(tab)}
                    <button type="button" onClick={() => setMobileOpen(true)} className="dashboard-tab flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground [&_svg]:size-5">
                        <Menu />
                        <span>{de ? "Mehr" : "More"}</span>
                    </button>
                </nav>
            )}
            <CommandPalette key={String(paletteOpen)} open={paletteOpen} onClose={() => setPaletteOpen(false)} />
        </div>
    );
}
