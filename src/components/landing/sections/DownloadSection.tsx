"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
    Monitor,
    Laptop,
    Download,
    Code2,
    ChevronDown,
    Info,
    ExternalLink,
} from "lucide-react";
import s from "./downloadSection.module.css";

const DOWNLOAD_URLS = {
    windows:
        "https://github.com/myaxyo/rechly_desktop/releases/latest/download/Rechly-Desktop-Setup-win-x64.exe",
    macArm:
        "https://github.com/myaxyo/rechly_desktop/releases/latest/download/Rechly-Desktop-mac-arm64.dmg",
    macIntel:
        "https://github.com/myaxyo/rechly_desktop/releases/latest/download/Rechly-Desktop-mac-x64.dmg",
    releases: "https://github.com/myaxyo/rechly_desktop/releases",
    sourceCode: "https://github.com/myaxyo/rechly_desktop",
};

type DetectedOS = "windows" | "mac" | "other" | "unknown";
type MacArch = "arm64" | "x86";
type PlatformId = "windows" | "macArm" | "macIntel";

type PlatformNavigator = Navigator & {
    userAgentData?: {
        platform?: string;
        mobile?: boolean;
        getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>;
    };
};

const PLATFORMS: {
    id: PlatformId;
    name: string;
    detail: string;
    file: string;
    href: string;
    icon: typeof Monitor;
}[] = [
    {
        id: "windows",
        name: "Windows",
        detail: "Windows 10 & 11 · 64-Bit",
        file: "Rechly-Desktop-Setup-win-x64.exe",
        href: DOWNLOAD_URLS.windows,
        icon: Monitor,
    },
    {
        id: "macArm",
        name: "Mac mit Apple Silicon",
        detail: "M1, M2, M3, M4 · macOS 13+",
        file: "Rechly-Desktop-mac-arm64.dmg",
        href: DOWNLOAD_URLS.macArm,
        icon: Laptop,
    },
    {
        id: "macIntel",
        name: "Mac mit Intel-Prozessor",
        detail: "Intel-Macs · macOS 13+",
        file: "Rechly-Desktop-mac-x64.dmg",
        href: DOWNLOAD_URLS.macIntel,
        icon: Laptop,
    },
];

// The platform is stable for the lifetime of a browser page. The server uses
// "unknown" so hydration agrees before reading browser-only information.
const subscribePlatform = () => () => {};
const serverPlatform = (): DetectedOS => "unknown";
function browserPlatform(): DetectedOS {
    const nav = navigator as PlatformNavigator;
    const ua = nav.userAgent || "";
    const mobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)
        || (nav.maxTouchPoints > 1 && /Macintosh/i.test(ua) && !("MSStream" in window))
        || nav.userAgentData?.mobile === true;
    if (mobile) return "other";
    const platform = nav.userAgentData?.platform || nav.platform || "";
    if (/Windows|Win32|Win64|WOW64/i.test(ua) || /Win/i.test(platform)) return "windows";
    if (/Macintosh|MacIntel|MacPPC|Mac68K/i.test(ua) || /Mac/i.test(platform)) return "mac";
    return "other";
}

export default function DownloadSection() {
    const detectedOS = useSyncExternalStore(subscribePlatform, browserPlatform, serverPlatform);
    const [macArch, setMacArch] = useState<MacArch>("arm64");

    useEffect(() => {
        if (detectedOS !== "mac") return;
        const data = (navigator as PlatformNavigator).userAgentData;
        if (!data?.getHighEntropyValues) return;
        let active = true;
        // The Mac user agent reports Intel on Apple Silicon too. Prefer the
        // browser's architecture hint when available.
        data.getHighEntropyValues(["architecture"]).then(values => {
            if (active && values.architecture === "x86") setMacArch("x86");
        }).catch(() => { /* Keep Apple Silicon default. */ });
        return () => { active = false; };
    }, [detectedOS]);

    const recommended: PlatformId | null =
        detectedOS === "windows"
            ? "windows"
            : detectedOS === "mac"
            ? macArch === "x86" ? "macIntel" : "macArm"
            : null;

    return (
        <section id="download" className={s.section} aria-labelledby="download-title">
            <div className={s.inner}>
                <div className={s.head}>
                    <p className={s.kicker}>Download</p>
                    <h2 id="download-title">Rechly Desktop kostenlos herunterladen</h2>
                    <p className={s.intro}>
                        Neueste Version direkt aus den GitHub-Releases des Projekts. Ohne Registrierung und ohne
                        E-Mail-Adresse.
                    </p>
                </div>

                {detectedOS === "other" && (
                    <p className={s.notice} role="note">
                        <Info size={16} aria-hidden="true" />
                        <span>
                            Rechly Desktop läuft auf <strong>Windows</strong> und <strong>macOS</strong>. Auf dem
                            Smartphone, Tablet oder unter Linux nutzt du die{" "}
                            <Link prefetch={false} href="/register">Web-Version im Browser</Link>.
                        </span>
                    </p>
                )}

                <ul className={s.grid}>
                    {PLATFORMS.map(({ id, name, detail, file, href, icon: Icon }) => {
                        const isRecommended = recommended === id;
                        const filled = recommended === null || isRecommended;
                        return (
                            <li
                                key={id}
                                className={[s.card, isRecommended ? s.cardRecommended : ""].join(" ")}
                            >
                                {isRecommended && <span className={s.badge}>Passend für dein System</span>}
                                <span className={s.cardIcon}>
                                    <Icon size={22} aria-hidden="true" />
                                </span>
                                <h3>{name}</h3>
                                <p className={s.detail}>{detail}</p>
                                <a
                                    href={href}
                                    className={filled ? s.button : s.buttonOutline}
                                    aria-label={`Rechly Desktop für ${name} herunterladen`}
                                >
                                    <Download size={17} aria-hidden="true" />
                                    Herunterladen
                                </a>
                                <p className={s.file}>{file}</p>
                            </li>
                        );
                    })}
                </ul>

                <div className={s.links}>
                    <a href={DOWNLOAD_URLS.releases} target="_blank" rel="noopener noreferrer">
                        <ExternalLink size={14} aria-hidden="true" />
                        Alle Versionen & Versionshinweise
                    </a>
                    <a href={DOWNLOAD_URLS.sourceCode} target="_blank" rel="noopener noreferrer">
                        <Code2 size={14} aria-hidden="true" />
                        Quellcode auf GitHub (AGPL-3.0)
                    </a>
                </div>

                <div className={s.hints}>
                    <details className={s.hint}>
                        <summary>
                            <Monitor size={16} aria-hidden="true" />
                            <span>Hinweis für Windows (SmartScreen)</span>
                            <ChevronDown size={16} aria-hidden="true" className={s.chevron} />
                        </summary>
                        <p>
                            Falls Windows SmartScreen erscheint: auf „Weitere Informationen“ und dann „Trotzdem
                            ausführen“ klicken.
                        </p>
                    </details>
                    <details className={s.hint}>
                        <summary>
                            <Laptop size={16} aria-hidden="true" />
                            <span>Hinweis für macOS (DMG & Gatekeeper)</span>
                            <ChevronDown size={16} aria-hidden="true" className={s.chevron} />
                        </summary>
                        <p>
                            DMG öffnen und Rechly in den Programme-Ordner ziehen. Falls macOS die App nicht öffnen
                            will: App einmal starten, dann unter Systemeinstellungen → Datenschutz & Sicherheit →
                            „Dennoch öffnen“.
                        </p>
                    </details>
                </div>
            </div>
        </section>
    );
}
