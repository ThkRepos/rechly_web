"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
export function useWords() { const { language } = useLanguage(); return { language, l: (de: string, en: string) => language === "de" ? de : en }; }
export function localDay(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
export function addDays(day: string, count: number) { const date = new Date(day + "T12:00:00"); date.setDate(date.getDate() + count); return localDay(date); }
/** Show a stored yyyy-mm-dd day as 16.12.2026 (de) or 16 Dec 2026 (en). */
export function showDay(day: string, language = "de") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
    const [y, m, d] = day.split("-");
    if (language === "de") return `${d}.${m}.${y}`;
    return new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
/** Hours with the locale's decimal separator, e.g. 4,5 Std. */
export const hours = (minutes: number, language = "de") => new Intl.NumberFormat(language === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 2 }).format(minutes / 60);
export const money = (value: number, language = "de") => new Intl.NumberFormat(language === "de" ? "de-DE" : "en-GB", { style: "currency", currency: "EUR" }).format(value);
export function download(blob: Blob, filename: string) { const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
export function useResource<T>(url: string) {
    const [data, setData] = useState<T>(); const [error, setError] = useState(""); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
    const generation = useRef(0);
    const load = useCallback(async () => {
        const current = ++generation.current;
        setLoading(true);
        try { const response = await fetch(url, { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error || "Unable to load workspace"); if (current === generation.current) { setData(body); setError(""); } }
        catch (error) { if (current === generation.current) setError((error as Error).message); } finally { if (current === generation.current) setLoading(false); }
    }, [url]);
    useEffect(() => { void load(); }, [load]);
    async function mutate(body: object) {
        setBusy(true);
        try {
            const response = await fetch(url.split("?")[0], { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
            const result = await response.json(); if (!response.ok) throw new Error(result.error || "Unable to save");
            await load(); window.dispatchEvent(new Event("rechly-workspace-change")); return result.result;
        } finally { setBusy(false); }
    }
    return { data, error, setError, loading, busy, load, mutate };
}
/** `title` is optional: pages named in the top bar pass only a description. */
export function WorkspaceFrame({ title, description, error, retry, children }: { title?: string; description: string; error?: string; retry: () => void; children: React.ReactNode }) {
    const { l } = useWords();
    return <div className="mx-auto w-full max-w-[1280px]">{title && <h2 className="text-2xl font-semibold">{title}</h2>}<p className={`mb-4 text-sm text-muted-foreground ${title ? "mt-1" : ""}`}>{description}</p>{error && <Alert variant="destructive" className="mb-4"><AlertTitle>{error}</AlertTitle><AlertDescription><Button type="button" size="sm" className="mt-2" onClick={retry}>{l("Erneut versuchen", "Retry")}</Button></AlertDescription></Alert>}{children}</div>;
}
