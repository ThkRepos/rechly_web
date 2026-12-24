"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Loader2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

type Step = "OPEN" | "SCANNED" | "APPROVED" | "DECLINED" | "EXPIRED" | "CANCELLED" | "FAILED";

const POLL_MS = 2000;

/** Sign-in with the phone paired with GTB. `onSignedIn` runs once the session cookie is set. */
export default function GtbSignIn({ language, onSignedIn }: { language: string; onSignedIn: () => void }) {
    const l = (de: string, en: string) => (language === "de" ? de : en);
    const [qr, setQr] = useState<string | null>(null);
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
            setQr((await response.json()).qrPng);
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
                    setStep(state);
                    if (state !== "OPEN" && state !== "SCANNED") {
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
        APPROVED: l("Bestätigt. Das Konto wird geöffnet …", "Confirmed. Opening the account …"),
        DECLINED: l("Am Handy abgelehnt.", "Declined on the phone."),
        EXPIRED: l("Die Zeit ist abgelaufen. Bitte noch einmal starten.", "Time ran out. Please start again."),
        CANCELLED: l("Die Anmeldung wurde beendet. Bitte noch einmal versuchen.", "The sign-in was ended. Please try again."),
        FAILED: l("GTB ist gerade nicht erreichbar. Bitte noch einmal versuchen oder mit Passwort anmelden.",
            "GTB is not available right now. Please try again or use your password."),
    };

    return (
        <section aria-label={l("Anmeldung mit GTB-Handy", "Sign-in with GTB phone")} className="flex flex-col items-center gap-3">
            {qr ? (
                <>
                    {step === "SCANNED"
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
