"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Loader2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { appReturn } from "@/lib/gtb/appReturn";

type Step = "OPEN" | "SCANNED" | "RETURN" | "APPROVED" | "DECLINED" | "EXPIRED" | "CANCELLED" | "FAILED" | "ELSEWHERE";

const POLL_MS = 2000;

/** Sign-in with the phone paired with GTB. `onSignedIn` runs once the session cookie is set. */
export default function GtbSignIn({ language, company, onSignedIn }: { language: string; company: string | null; onSignedIn: () => void }) {
    const l = (de: string, en: string) => (language === "de" ? de : en);
    const [qr, setQr] = useState<string | null>(null);
    /** Opens the app on this phone. Only Android has it. */
    const [appLink, setAppLink] = useState<string | null>(null);
    const [entry, setEntry] = useState<{ request: string; code: string } | null>(null);
    const linked = useRef(false);
    const [step, setStep] = useState<Step | null>(null);
    const [starting, setStarting] = useState(false);
    const done = useRef(onSignedIn);
    useEffect(() => { done.current = onSignedIn; });

    const start = async () => {
        setStarting(true);
        setStep(null);
        try {
            const response = await fetch("/api/auth/gtb", { method: "POST" });
            if (!response.ok) throw new Error();
            const opened = (await response.json()) as { qrPng: string; appLink?: string | null };
            linked.current = false;
            setAppLink(/Android/i.test(navigator.userAgent) ? opened.appLink ?? null : null);
            setQr(opened.qrPng);
            setStep("OPEN");
        } catch {
            setQr(null);
            setStep("FAILED");
        } finally {
            setStarting(false);
        }
    };

    const cancel = useCallback(() => {
        setQr(null);
        setStep(null);
        void fetch("/api/auth/gtb", { method: "DELETE" }).catch(() => undefined);
    }, []);

    const confirm = async () => {
        if (!entry) return;
        setStarting(true);
        try {
            const response = await fetch("/api/auth/gtb", { method: "PATCH", body: JSON.stringify(entry) });
            if (!response.ok) throw new Error();
            const { state } = (await response.json()) as { state: Step };
            setStep(state);
            if (state === "APPROVED") done.current();
        } catch {
            setStep("FAILED");
        } finally {
            setEntry(null);
            setStarting(false);
        }
    };

    // The app has opened this page on the same phone.
    useEffect(() => {
        const take = async () => {
            const back = appReturn(window.location.hash);
            if (!back) return;
            // The code must not stay in the history.
            window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
            if (back.kind === "enter") return setEntry({ request: back.request, code: back.code });
            setStarting(true);
            try {
                const response = await fetch("/api/auth/gtb", { method: "PUT", body: JSON.stringify(back.kind === "return" ? { code: back.code } : {}) });
                if (!response.ok) throw new Error();
                const { state } = (await response.json()) as { state: Step };
                setStep(state === "EXPIRED" || state === "RETURN" ? "ELSEWHERE" : state);
                if (state === "APPROVED") done.current();
            } catch {
                setStep("FAILED");
            } finally {
                setStarting(false);
            }
        };
        const listen = () => void take();
        listen();
        window.addEventListener("hashchange", listen);
        return () => window.removeEventListener("hashchange", listen);
    }, []);

    useEffect(() => {
        if (!qr) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        const poll = async () => {
            try {
                const response = await fetch("/api/auth/gtb", { method: "PUT" });
                // A short outage does not end the sign-in, the ticket runs out on its own.
                if (response.ok && active) {
                    const { state } = (await response.json()) as { state: Step };
                    if (!active) return;
                    // The tab that the app has opened may have finished the sign-in already.
                    if (state === "EXPIRED" && linked.current && (await fetch("/api/auth/user").catch(() => null))?.ok) {
                        if (active) done.current();
                        return;
                    }
                    if (!active) return;
                    setStep(state);
                    if (state !== "OPEN" && state !== "SCANNED" && state !== "RETURN") {
                        setQr(null);
                        if (state === "APPROVED") done.current();
                        return;
                    }
                }
            } catch {
                // Try again.
            }
            if (active) timer = setTimeout(poll, POLL_MS);
        };
        timer = setTimeout(poll, POLL_MS);
        return () => { active = false; clearTimeout(timer); };
    }, [qr]);

    const text: Record<Step, string> = {
        OPEN: l("In der GTB-App „Web-Anmeldung“ wählen und den Code scannen. Er gilt 60 Sekunden.",
            "Choose “Web-Anmeldung” in the GTB app and scan the code. It is valid for 60 seconds."),
        SCANNED: l("Bitte am Handy prüfen und bestätigen.", "Please check and confirm on your phone."),
        RETURN: l("Bestätigt. Weiter geht es in dem Tab, den die App geöffnet hat.", "Confirmed. Continue in the tab the app has opened."),
        APPROVED: l("Bestätigt. Das Konto wird geöffnet …", "Confirmed. Opening the account …"),
        DECLINED: l("Am Handy abgelehnt.", "Declined on the phone."),
        EXPIRED: l("Die Zeit ist abgelaufen. Bitte noch einmal starten.", "Time ran out. Please start again."),
        CANCELLED: l("Die Anmeldung wurde beendet. Bitte noch einmal versuchen.", "The sign-in was ended. Please try again."),
        ELSEWHERE: l("Die Anmeldung ist abgelaufen oder wurde in einem anderen Browser begonnen. Bitte hier noch einmal starten.",
            "The sign-in has expired or was started in another browser. Please start again here."),
        FAILED: l("GTB ist gerade nicht erreichbar. Bitte noch einmal versuchen.",
            "GTB is not available right now. Please try again."),
    };

    return (
        <section aria-label={l("Anmeldung mit GTB-Handy", "Sign-in with GTB phone")} className="flex flex-col items-center gap-3">
            {entry ? (
                <>
                    <p className="text-center text-sm">
                        {l(`Die GTB-App hat die Anmeldung freigegeben. Bei ${company ?? "diesem Unternehmen"} anmelden?`,
                            `The GTB app has approved the sign-in. Log in to ${company ?? "this company"}?`)}
                    </p>
                    <Button type="button" className="h-[46px] w-full" onClick={confirm} disabled={starting}>
                        {starting && <Loader2 className="animate-spin" />}
                        {l("Anmelden", "Log in")}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setEntry(null)} disabled={starting}>{l("Abbrechen", "Cancel")}</Button>
                </>
            ) : qr ? (
                <>
                    {appLink && step === "OPEN" && (
                        <>
                            <Button asChild className="h-[46px] w-full">
                                <a href={appLink} onClick={() => { linked.current = true; }}>
                                    <Smartphone />
                                    {l("GTB-App auf diesem Handy öffnen", "Open the GTB app on this phone")}
                                </a>
                            </Button>
                            <p className="text-center text-sm text-muted-foreground">{l("Oder mit einem anderen Handy scannen:", "Or scan with another phone:")}</p>
                        </>
                    )}
                    {step === "SCANNED" || step === "RETURN"
                        ? <Smartphone className="my-6 size-16 text-primary" aria-hidden />
                        : <Image unoptimized src={`data:image/png;base64,${qr}`} width={220} height={220}
                            alt={l("QR-Code zur Anmeldung mit der GTB-App", "QR code for signing in with the GTB app")}
                            className="rounded-md border bg-white p-2" />}
                    <p role="status" className="text-center text-sm text-muted-foreground">{text[step ?? "OPEN"]}</p>
                    <Button type="button" variant="outline" onClick={cancel}>{l("Abbrechen", "Cancel")}</Button>
                </>
            ) : (
                <>
                    <Button type="button" className="h-[46px] w-full" onClick={start} disabled={starting || step === "APPROVED"}>
                        {starting || step === "APPROVED" ? <Loader2 className="animate-spin" /> : <Smartphone />}
                        {l("Mit GTB-Handy anmelden", "Sign in with GTB phone")}
                    </Button>
                    {step && <p role="status" className="text-center text-sm text-muted-foreground">{text[step]}</p>}
                </>
            )}
        </section>
    );
}
