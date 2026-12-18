"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Monitor, Moon, Sun } from "lucide-react";
import {
    DASHBOARD_TEXT_SIZE_EVENT, DASHBOARD_TEXT_SIZES, DEFAULT_DASHBOARD_TEXT_SIZE, type DashboardTextSize,
    readDashboardTextSize, writeDashboardTextSize,
} from "@/lib/dashboardTextSize";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
    DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Appearance = "light" | "dark" | "system";
let memoryAppearance: Appearance = "light";
function getAppearance(): Appearance {
    try {
        const saved = localStorage.getItem("rechly.dashboard.appearance");
        if (saved === "light" || saved === "dark" || saved === "system") return saved;
    } catch {}
    return memoryAppearance;
}
function subscribeAppearance(notify: () => void) {
    window.addEventListener("storage", notify);
    window.addEventListener("rechly-appearance", notify);
    return () => {
        window.removeEventListener("storage", notify);
        window.removeEventListener("rechly-appearance", notify);
    };
}
let memoryTextSize: DashboardTextSize = DEFAULT_DASHBOARD_TEXT_SIZE;
function getTextSize(): DashboardTextSize {
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch {}
    return readDashboardTextSize(storage, memoryTextSize);
}
function subscribeTextSize(notify: () => void) {
    window.addEventListener("storage", notify);
    window.addEventListener(DASHBOARD_TEXT_SIZE_EVENT, notify);
    return () => {
        window.removeEventListener("storage", notify);
        window.removeEventListener(DASHBOARD_TEXT_SIZE_EVENT, notify);
    };
}
function changeTextSize(value: DashboardTextSize) {
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch {}
    memoryTextSize = writeDashboardTextSize(storage, value);
    window.dispatchEvent(new Event(DASHBOARD_TEXT_SIZE_EVENT));
}
function subscribeSystem(notify: () => void) {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", notify);
    return () => query.removeEventListener("change", notify);
}
const AppearanceContext = createContext<{
    appearance: Appearance;
    change: (value: Appearance) => void;
    textSize: DashboardTextSize;
    changeTextSize: (value: DashboardTextSize) => void;
}>({ appearance: "light", change: () => {}, textSize: DEFAULT_DASHBOARD_TEXT_SIZE, changeTextSize: () => {} });

export default function DashboardAppearance({ children }: { children: React.ReactNode }) {
    const appearance = useSyncExternalStore(subscribeAppearance, getAppearance, () => "light" as Appearance);
    const textSize = useSyncExternalStore(subscribeTextSize, getTextSize, () => DEFAULT_DASHBOARD_TEXT_SIZE);
    const systemDark = useSyncExternalStore(subscribeSystem, () => window.matchMedia("(prefers-color-scheme: dark)").matches, () => false);
    const dark = appearance === "dark" || (appearance === "system" && systemDark);
    const change = (value: Appearance) => {
        memoryAppearance = value;
        try { localStorage.setItem("rechly.dashboard.appearance", value); } catch {}
        window.dispatchEvent(new Event("rechly-appearance"));
    };
    // Keep <html class="dark"> in sync so Radix portals (Dialog, Select,
    // Popover, Sheet, toasts) pick up .dark tokens outside this wrapper.
    useEffect(() => {
        const root = document.documentElement;
        root.classList.toggle("dark", dark);
        root.style.colorScheme = dark ? "dark" : "light";
        return () => {
            root.classList.remove("dark");
            root.style.colorScheme = "";
        };
    }, [dark]);
    return (
        <AppearanceContext.Provider value={{ appearance, change, textSize, changeTextSize }}>
            {/* data-text-size only scales on-screen dashboard text (dashboard.css, @media screen). */}
            <div className={`dashboard-appearance${dark ? " dark" : ""}`} data-appearance={dark ? "dark" : "light"} data-text-size={textSize}
                style={{ minHeight: "100vh", colorScheme: dark ? "dark" : "light" }}>
                {children}
            </div>
        </AppearanceContext.Provider>
    );
}

/** Appearance (light/dark/system) switcher for the dashboard header: an icon button so it never crowds out the page title. */
export function AppearanceSelect() {
    const { appearance, change, textSize, changeTextSize: setTextSize } = useContext(AppearanceContext);
    const { t } = useLanguage();
    const Icon = appearance === "dark" ? Moon : appearance === "system" ? Monitor : Sun;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" aria-label={`${t("appearance.label")}: ${t(`appearance.${appearance}`)}`} title={t("appearance.label")}>
                    <Icon />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuLabel>{t("appearance.label")}</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={appearance} onValueChange={(v) => change(v as Appearance)}>
                    <DropdownMenuRadioItem value="light"><Sun />{t("appearance.light")}</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dark"><Moon />{t("appearance.dark")}</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="system"><Monitor />{t("appearance.system")}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{t("textSize.label")}</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={textSize} onValueChange={(v) => setTextSize(v as DashboardTextSize)}>
                    {DASHBOARD_TEXT_SIZES.map((size) => (
                        <DropdownMenuRadioItem key={size} value={size}>{t(`textSize.${size}`)}</DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** "Schriftgröße" choice for the settings page: three buttons, the current one pressed. */
export function TextSizeSetting() {
    const { textSize, changeTextSize: setTextSize } = useContext(AppearanceContext);
    const { t } = useLanguage();
    return (
        <div className="flex flex-col gap-2">
            <p id="dashboard-text-size-label" className="font-medium text-sm">{t("textSize.label")}</p>
            <div role="radiogroup" aria-labelledby="dashboard-text-size-label" className="flex flex-wrap gap-2" data-testid="text-size-setting">
                {DASHBOARD_TEXT_SIZES.map((size) => (
                    <Button key={size} type="button" role="radio" aria-checked={textSize === size}
                        variant={textSize === size ? "default" : "outline"} size="sm"
                        onClick={() => setTextSize(size)} data-testid={`text-size-${size}`}>
                        {t(`textSize.${size}`)}
                    </Button>
                ))}
            </div>
            <p className="text-sm text-muted-foreground">{t("textSize.hint")}</p>
        </div>
    );
}
