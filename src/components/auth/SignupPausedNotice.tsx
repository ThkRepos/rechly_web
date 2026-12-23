"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";

export interface SignupStatus {
    paused: boolean;
    guestsPaused: boolean;
}

/** null until known. Failing open is fine: the server refuses new accounts itself. */
export function useSignupStatus(): SignupStatus | null {
    const [status, setStatus] = useState<SignupStatus | null>(null);
    useEffect(() => {
        let alive = true;
        fetch("/api/auth/signup-status", { cache: "no-store" })
            .then((res) => (res.ok ? res.json() : {}))
            .then((data: { paused?: boolean; guestsPaused?: boolean }) =>
                alive && setStatus({ paused: Boolean(data.paused), guestsPaused: Boolean(data.guestsPaused) }))
            .catch(() => alive && setStatus({ paused: false, guestsPaused: false }));
        return () => {
            alive = false;
        };
    }, []);
    return status;
}

/**
 * Shown instead of the sign-up form while new sign-ups are paused. Asks for the
 * e-mail address with explicit consent (double opt-in), and points to Rechly Desktop.
 */
export default function SignupPausedNotice({ outcome }: { outcome?: string | null }) {
    const { language } = useLanguage();
    const l = (de: string, en: string) => (language === "de" ? de : en);
    const [email, setEmail] = useState("");
    const [consent, setConsent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        if (!consent) {
            setError(l("Bitte stimme der Benachrichtigung per E-Mail zu.", "Please agree to be notified by e-mail."));
            return;
        }
        setBusy(true);
        try {
            const res = await fetch("/api/waitlist", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, consent: true }),
            });
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) throw new Error(data.error || "error");
            setSent(true);
        } catch (failure) {
            setError(
                failure instanceof TypeError || !(failure instanceof Error) || failure.message === "error"
                    ? l("Das hat nicht geklappt. Bitte versuche es später erneut.", "That did not work. Please try again later.")
                    : failure.message,
            );
        } finally {
            setBusy(false);
        }
    };

    const outcomeText: Record<string, string> = {
        confirmed: l("Danke, deine E-Mail-Adresse ist bestätigt. Wir schreiben dir einmal, sobald Registrierungen wieder möglich sind.", "Thanks, your e-mail address is confirmed. We will write to you once when sign-ups are open again."),
        removed: l("Deine E-Mail-Adresse wurde von der Liste gelöscht.", "Your e-mail address was removed from the list."),
        invalid: l("Dieser Link ist ungültig oder abgelaufen. Du kannst dich unten erneut eintragen.", "This link is invalid or has expired. You can sign up again below."),
        error: l("Das hat nicht geklappt. Bitte versuche es später erneut.", "That did not work. Please try again later."),
    };

    return (
        <div className="flex flex-col gap-5" data-testid="signup-paused">
            <div className="rounded-md border border-[#dbe3ee] bg-[#f6f8fc] p-4 text-sm text-[#41516b]">
                <p className="m-0 font-semibold text-[#0f1b2d]">{l("Neue Registrierungen sind kurz pausiert", "New sign-ups are paused for a short time")}</p>
                <p className="mb-0 mt-2">
                    {l(
                        "Wir führen gerade Wartungsarbeiten durch und bauen neue Funktionen ein. Deshalb nehmen wir vorübergehend keine neuen Konten an. Wer schon ein Konto hat, meldet sich wie gewohnt an.",
                        "We are doing maintenance and adding new features, so we are not accepting new accounts for now. If you already have an account, sign in as usual.",
                    )}
                </p>
            </div>

            {outcome && outcomeText[outcome] && (
                <p role="status" className="m-0 rounded-md border border-[#dbe3ee] bg-white p-3 text-sm text-[#0f1b2d]">
                    {outcomeText[outcome]}
                </p>
            )}

            {sent ? (
                <p role="status" className="m-0 text-sm text-[#0f1b2d]">
                    {l(
                        "Fast geschafft: Wir haben dir eine E-Mail geschickt. Bitte öffne den Link darin, um deine Adresse zu bestätigen. Vorher speichern wir nichts.",
                        "Almost done: we sent you an e-mail. Please open the link in it to confirm your address. Until then nothing is stored.",
                    )}
                </p>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                    <Label htmlFor="waitlist-email">{l("Sag mir Bescheid, wenn es wieder losgeht", "Tell me when it opens again")}</Label>
                    <Input
                        id="waitlist-email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder={l("E-Mail-Adresse", "E-mail address")}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                    <div className="flex items-start gap-2">
                        <Checkbox id="waitlist-consent" checked={consent} onCheckedChange={(value) => setConsent(value === true)} className="mt-0.5" />
                        <label htmlFor="waitlist-consent" className="text-[13px] leading-[1.55] text-[#41516b]">
                            {l(
                                "Ich möchte einmalig per E-Mail informiert werden, sobald Registrierungen wieder möglich sind. Ich bekomme zuerst eine Bestätigungs-E-Mail und kann meine Adresse jederzeit wieder löschen lassen. Mehr dazu in der ",
                                "I would like to be told once by e-mail when sign-ups are possible again. I will first get a confirmation e-mail and can have my address removed at any time. More in the ",
                            )}
                            <Link href="/datenschutz#warteliste" className="font-semibold">
                                {l("Datenschutzerklärung", "privacy policy")}
                            </Link>
                            .
                        </label>
                    </div>
                    {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
                    <Button type="submit" className="h-[46px] w-full" disabled={busy}>
                        {busy && <Loader2 className="animate-spin" />}
                        {l("Benachrichtigen, wenn es wieder losgeht", "Notify me when it opens again")}
                    </Button>
                </form>
            )}

            <div className="rounded-md border border-[#dbe3ee] p-4 text-sm text-[#41516b]">
                <p className="m-0 font-semibold text-[#0f1b2d]">{l("Du kannst schon jetzt anfangen: Rechly Desktop", "You can start right now: Rechly Desktop")}</p>
                <p className="mb-0 mt-2">
                    {l(
                        "Rechly Desktop läuft kostenlos auf deinem Computer, ohne Konto, und speichert deine Daten dort. Mach regelmäßig eine Sicherung. Sobald Registrierungen wieder offen sind, kannst du Firmendaten, Kunden, Produkte, Rechnungen, Angebote und Ausgaben über die verschlüsselte Sicherung ins Web übernehmen. Einzelne Angaben (zum Beispiel Logo, Zahlungsdatum oder die Zuordnung von Gutschriften) musst du danach prüfen und gegebenenfalls neu eintragen.",
                        "Rechly Desktop runs for free on your computer, without an account, and keeps your data there. Make regular backups. Once sign-ups are open again you can move company details, customers, products, invoices, quotes and expenses to the web using the encrypted backup. Some details (for example the logo, payment date or the link between credit notes and invoices) you will need to check and re-enter afterwards.",
                    )}
                </p>
                <Button asChild variant="outline" className="mt-3 h-11 w-full">
                    <Link href="/desktop">{l("Rechly Desktop ansehen", "Get Rechly Desktop")}</Link>
                </Button>
            </div>
        </div>
    );
}
