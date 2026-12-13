"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
import type { InvitationInfo } from "@/lib/server/advisorAccess";

type Problem = "invalid" | "expired" | "failed";

/** Error codes of POST /api/advisor/accept, shown in the page language. */
const ACCEPT_ERRORS: Record<string, string> = {
    terms_required: "advisor.accept.errTerms",
    invalid_password: "advisor.accept.errPassword",
    invalid_firm: "advisor.accept.errFirm",
    sign_in_required: "advisor.accept.errSignIn",
    wrong_account: "advisor.accept.errWrongAccount",
    rate_limited: "advisor.accept.errRate",
};

const day = (value: string, locale: string) =>
    new Date(value.length === 10 ? `${value}T12:00:00Z` : value).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });

function Invitation() {
    const { t, language } = useLanguage();
    const locale = language === "de" ? "de-DE" : "en-GB";
    const params = useSearchParams();
    const token = params.get("token") ?? "";
    const [info, setInfo] = useState<InvitationInfo | null>(null);
    const [problem, setProblem] = useState<Problem | null>(token ? null : "invalid");
    const [acceptTerms, setAcceptTerms] = useState(false);
    const [password, setPassword] = useState("");
    const [firmName, setFirmName] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [done, setDone] = useState<{ signedIn: boolean; oneVisit: boolean } | null>(null);

    useEffect(() => {
        if (!token) return;
        let active = true;
        fetch(`/api/advisor/invitation?token=${encodeURIComponent(token)}`, { cache: "no-store" })
            .then(async (response) => {
                if (!active) return;
                if (response.ok) setInfo((await response.json()) as InvitationInfo);
                else setProblem(response.status === 410 ? "expired" : response.status === 400 ? "invalid" : "failed");
            })
            .catch(() => active && setProblem("failed"));
        return () => {
            active = false;
        };
    }, [token]);

    // Only on a click: mail scanners that open the link must not accept the invitation.
    const accept = async () => {
        setBusy(true);
        setError("");
        try {
            const response = await fetch("/api/advisor/accept", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(info?.next === "accept" ? { token, firmName } : { token, acceptTerms, password: password || undefined, firmName }),
            });
            const body = (await response.json().catch(() => null)) as { signedIn?: boolean; oneVisit?: boolean; error?: string } | null;
            if (response.ok) setDone({ signedIn: body?.signedIn === true, oneVisit: body?.oneVisit === true });
            else if (response.status === 410) setProblem("expired");
            else if (body?.error === "invalid") setProblem("invalid");
            else setError(t(ACCEPT_ERRORS[body?.error ?? ""] ?? "advisor.accept.failed"));
        } catch {
            setError(t("advisor.accept.failed"));
        } finally {
            setBusy(false);
        }
    };

    const here = `/steuerberater/einladung?token=${encodeURIComponent(token)}`;
    const subtitle = info ? t("advisor.accept.textFor").replace("{0}", info.owner) : t("advisor.accept.text");

    let body: React.ReactNode;
    if (problem) {
        body = (
            <>
                <XCircle className="size-11 text-red-600" aria-hidden />
                <p role="alert">{t(problem === "expired" ? "advisor.accept.expired" : problem === "invalid" ? "advisor.accept.invalid" : "advisor.accept.failed")}</p>
                {problem === "invalid" && (
                    <Button asChild className="w-full"><Link href="/login?next=/dashboard/mandanten">{t("advisor.accept.login")}</Link></Button>
                )}
            </>
        );
    } else if (done) {
        body = (
            <>
                <CheckCircle2 className="size-11 text-[#2e8c6e]" aria-hidden />
                <p role="status">{t(done.oneVisit ? "advisor.accept.doneOneVisit" : "advisor.accept.done")}</p>
                {done.signedIn ? (
                    // Full page load, so the app picks up the new session.
                    <Button type="button" className="w-full" onClick={() => window.location.assign("/dashboard/mandanten")}>
                        {t("advisor.accept.toClients")}
                    </Button>
                ) : (
                    <Button asChild className="w-full"><Link href="/login?next=/dashboard/mandanten">{t("advisor.accept.login")}</Link></Button>
                )}
            </>
        );
    } else if (!info) {
        body = <p className="text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />…</p>;
    } else {
        const facts = (
            <ul className="w-full list-disc space-y-1 pl-5 text-left text-sm text-muted-foreground">
                <li>{t("advisor.accept.factRead")}</li>
                <li>{t("advisor.accept.factNoChange")}</li>
                <li>
                    {info.accessUntil ? t("advisor.accept.factUntil").replace("{0}", day(info.accessUntil, locale)) : t("advisor.accept.factNoEnd")}
                </li>
                <li>{t("advisor.accept.factValid").replace("{0}", day(info.pendingUntil, locale))}</li>
            </ul>
        );
        if (info.next === "sign_in") {
            body = (
                <>
                    {facts}
                    <p className="text-sm">{t("advisor.accept.signInFirst").replace("{0}", info.email)}</p>
                    <Button asChild className="w-full"><Link href={`/login?next=${encodeURIComponent(here)}`}>{t("advisor.accept.login")}</Link></Button>
                </>
            );
        } else if (info.next === "wrong_account") {
            body = (
                <>
                    {facts}
                    <p className="text-sm" role="alert">
                        {t("advisor.accept.wrongAccount").replaceAll("{0}", info.signedInEmail ?? "–").replaceAll("{1}", info.email)}
                    </p>
                </>
            );
        } else {
            const creating = info.next === "create_account";
            body = (
                <div className="flex w-full flex-col gap-4 text-left">
                    {facts}
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="invite-firm">{t("advisor.accept.firm")}</Label>
                        <Input id="invite-firm" value={firmName} maxLength={120} autoComplete="organization" onChange={(event) => setFirmName(event.target.value)} />
                    </div>
                    {creating && (
                        <>
                            <p className="text-sm text-muted-foreground">{t("advisor.accept.accountNote").replace("{0}", info.email)}</p>
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor="invite-password">{t("advisor.accept.password")}</Label>
                                <Input id="invite-password" type="password" autoComplete="new-password" value={password} minLength={8} onChange={(event) => setPassword(event.target.value)} />
                                <p className="text-xs text-muted-foreground">{t("advisor.accept.passwordHint")}</p>
                            </div>
                            <div className="flex items-start gap-2">
                                <Checkbox id="invite-terms" checked={acceptTerms} onCheckedChange={(checked) => setAcceptTerms(checked === true)} className="mt-0.5" />
                                <label htmlFor="invite-terms" className="text-[13px] leading-[1.55]">
                                    {t("auth.acceptPolicyPrefix")}{" "}
                                    <Link href="/agb" target="_blank" rel="noopener noreferrer">{t("auth.termsLink")}</Link>{" "}
                                    {t("auth.acceptPolicyAnd")}{" "}
                                    <Link href="/datenschutz" target="_blank" rel="noopener noreferrer">{t("auth.privacyLink")}</Link>.
                                </label>
                            </div>
                        </>
                    )}
                    {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
                    <Button
                        type="button"
                        onClick={accept}
                        disabled={busy || (creating && (!acceptTerms || (password.length > 0 && password.length < 8)))}
                        className="w-full"
                    >
                        {busy && <Loader2 className="animate-spin" />}
                        {t(creating ? "advisor.accept.createAndAccept" : "advisor.accept.button")}
                    </Button>
                    <p className="text-center text-xs text-muted-foreground">{t("advisor.accept.ignore")}</p>
                </div>
            );
        }
    }

    return (
        <AuthShell mode="reset" title={t("advisor.accept.title")} subtitle={subtitle}>
            <div className="flex flex-col items-center gap-4 py-2 text-center">{body}</div>
        </AuthShell>
    );
}

export default function AdvisorInvitationPage() {
    return (
        <Suspense fallback={null}>
            <Invitation />
        </Suspense>
    );
}
