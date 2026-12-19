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
interface NavGroup { label: string; items: NavItem[] }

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
    const [mobileOpen, setMobileOpen] = useState(false);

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
        { label: "", items: [{ key: "/dashboard", icon: <LayoutDashboard />, label: t("dashboard.home") }] },
        ...((workspaceEnabled || termineEnabled)
            ? [{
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
            label: t("dashboard.navDocuments"),
            items: [
                { key: "/dashboard/offers", icon: <Tags />, label: t("dashboard.offers") },
                { key: "/dashboard/invoices", icon: <FileText />, label: t("dashboard.invoices") },
                { key: "/dashboard/recurring", icon: <Repeat />, label: t("dashboard.recurring") },
            ],
        },
        {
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
        ? [{ label: "", items: [{ key: "/dashboard/mandanten", icon: <BookUser />, label: t("advisor.clients.title") }] }]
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
        <nav className="flex flex-col gap-2.5 pb-1" aria-label="Dashboard">
            {groups.map((group, gi) => (
                <div key={gi} className="flex flex-col gap-0.5">
                    {group.label && !isCollapsed && (
                        <p className="px-3 pt-1 pb-0.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{group.label}</p>
                    )}
                    {group.items.map((item) => {
                        const active = selectedKey === item.key;
                        return (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => go(item.key)}
                                aria-current={active ? "page" : undefined}
                                title={isCollapsed ? item.label : undefined}
                                className={cn(
                                    "flex min-h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors [&_svg]:size-[18px] [&_svg]:shrink-0",
                                    active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
                                    isCollapsed && "justify-center px-0",
                                )}
                            >
                                {item.icon}
                                {!isCollapsed && <span className="truncate">{item.label}</span>}
                            </button>
                        );
                    })}
                </div>
            ))}
        </nav>
    );

    const sidebarFooter = (isCollapsed: boolean) => (
        <div className="flex flex-col gap-1 border-t border-border pt-2">
            <button type="button" onClick={() => go("/dashboard/settings")} aria-current={settingsSelected ? "page" : undefined}
                className={cn("flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium [&_svg]:size-[18px]",
                    settingsSelected ? "bg-accent text-accent-foreground" : "text-foreground/80 hover:bg-accent", isCollapsed && "justify-center px-0")}
                title={isCollapsed ? t("dashboard.settings") : undefined}>
                <Settings />{!isCollapsed && <span>{t("dashboard.settings")}</span>}
            </button>
            <a href={FEEDBACK_MAILTO}
                className={cn("flex min-h-9 items-center gap-2.5 rounded-lg px-3 text-xs text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-4", isCollapsed && "justify-center px-0")}
                title={isCollapsed ? t("dashboard.feedbackAria") : undefined}
                aria-label={isCollapsed ? t("dashboard.feedbackAria") : undefined}>
                <MessageSquare />{!isCollapsed && <span className="truncate">{t("dashboard.feedbackCta")}</span>}
            </a>
            <a href={OMR_REVIEWS_URL} target="_blank" rel="noopener noreferrer"
                className={cn("flex min-h-9 items-center gap-2.5 rounded-lg px-3 text-xs text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-4", isCollapsed && "justify-center px-0")}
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
            <aside className={cn("fixed inset-y-0 left-0 z-40 hidden border-r border-border bg-sidebar text-sidebar-foreground lg:block", collapsed ? "w-[76px]" : "w-60")}>
                {sidebar(collapsed)}
            </aside>

            {/* Mobile drawer */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent side="left" className="w-[290px] p-0">
                    <SheetHeader className="sr-only"><SheetTitle>Rechly</SheetTitle></SheetHeader>
                    {sidebar(false)}
                </SheetContent>
            </Sheet>

            <div className={cn("flex min-h-screen flex-col", collapsed ? "lg:pl-[76px]" : "lg:pl-60")}>
                <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur sm:px-4">
                    <Button type="button" variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label={de ? "Navigation öffnen" : "Open navigation"}>
                        <Menu />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={() => setCollapsed(!collapsed)}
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
                                    <Avatar className="size-7"><AvatarFallback>{(user?.email ?? "?").slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>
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

                <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-4 sm:px-5 sm:py-6">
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
                    {children}
                </main>
            </div>
            <CommandPalette key={String(paletteOpen)} open={paletteOpen} onClose={() => setPaletteOpen(false)} />
        </div>
    );
}
