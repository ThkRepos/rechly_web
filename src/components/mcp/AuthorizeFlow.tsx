"use client";

import { useState, type FormEvent } from "react";
import { Check, FlaskConical, Loader2, Lock, LogIn, Mail, User, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { GoogleMark } from "@/components/auth/AuthFields";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import SignupPausedNotice, { useSignupStatus } from "@/components/auth/SignupPausedNotice";

export interface AuthorizeRequestView {
    clientId: string;
    clientName: string;
    redirectUri: string;
    codeChallenge: string;
    scope: string | null;
    state: string | null;
    resource: string | null;
    scopes: string[];
}

/**
 * Sign in, register, Google or guest trial (when signed out) + consent
 * for an MCP OAuth connection. The
 * signed-in state is decided by the server page; after login we refresh
 * so the server re-renders with the session, then ask for consent.
 */
export default function AuthorizeFlow({
    request,
    account,
}: {
    request: AuthorizeRequestView;
    /** null when signed out; isGuest for an anonymous trial session. */
    account: { email: string | null; isGuest: boolean } | null;
}) {
    const { login } = useAuth();
    const { t } = useLanguage();
    const signupStatus = useSignupStatus();
    const paused = signupStatus?.paused ?? false;
    const [mode, setMode] = useState<"login" | "register">("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [showRegister, setShowRegister] = useState(false);

    const googleHref = () => {
        const next = typeof window === "undefined" ? "" : window.location.pathname + window.location.search;
        return `/api/auth/google?next=${encodeURIComponent(next)}`;
    };

    const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBusy(true);
        try {
            await login(email, password);
            // Full reload: the server page re-renders signed in, and the
            // consent buttons start fresh instead of keeping this form's
            // busy state (router.refresh() kept them disabled).
            window.location.reload();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t("auth.loginFailed"));
            setBusy(false);
        }
    };

    /** New account; a guest session in this browser is converted in place so its data stays. */
    const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBusy(true);
        try {
            const res = await fetch(account?.isGuest ? "/api/auth/convert-guest" : "/api/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, email, password }),
            });
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) throw new Error(data.error || t("auth.registerFailed"));
            // Full reload so the auth context picks up the new session cookie.
            window.location.reload();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t("auth.registerFailed"));
            setBusy(false);
        }
    };

    const tryAsGuest = async () => {
        setBusy(true);
        try {
            const res = await fetch("/api/auth/anonymous", { method: "POST" });
            if (!res.ok) throw new Error(t("mcp.guestFailed"));
            window.location.reload();
        } catch {
            toast.error(t("mcp.guestFailed"));
            setBusy(false);
        }
    };

    /**
     * Sign out of the session in this browser (a guest trial or another
     * account) and show the sign-in choices again. A guest's test data is
     * not carried over; it is deleted with the trial.
     */
    const switchAccount = async () => {
        setBusy(true);
        try {
            const res = await fetch("/api/auth/logout", { method: "POST" });
            if (!res.ok) throw new Error("logout");
            window.location.reload();
        } catch {
            toast.error(t("mcp.switchFailed"));
            setBusy(false);
        }
    };

    const decide = async (decision: "allow" | "deny") => {
        setBusy(true);
        try {
            const res = await fetch("/api/oauth/authorize", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    client_id: request.clientId,
                    redirect_uri: request.redirectUri,
                    code_challenge: request.codeChallenge,
                    scope: request.scope,
                    state: request.state,
                    resource: request.resource,
                    decision,
                }),
            });
            const data = (await res.json()) as { redirectTo?: string; error?: string };
            if (!res.ok || !data.redirectTo) throw new Error(data.error || "error");
            window.location.assign(data.redirectTo);
        } catch {
            toast.error(t("mcp.invalidRequest"));
            setBusy(false);
        }
    };

    const registerForm = paused ? (
        <SignupPausedNotice />
    ) : (
        <form onSubmit={handleRegister} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
                <Label htmlFor="mcp-name">{t("mcp.name")}</Label>
                <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="mcp-name" autoComplete="name" required maxLength={128} className="pl-9" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
            </div>
            <div className="flex flex-col gap-2">
                <Label htmlFor="mcp-reg-email">{t("auth.email")}</Label>
                <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="mcp-reg-email" type="email" autoComplete="email" required className="pl-9" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
            </div>
            <div className="flex flex-col gap-2">
                <Label htmlFor="mcp-reg-password">{t("auth.password")}</Label>
                <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="mcp-reg-password" type="password" autoComplete="new-password" required minLength={8} className="pl-9" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <p className="text-xs text-muted-foreground">{t("mcp.passwordHint")}</p>
            </div>
            <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                {account?.isGuest ? t("mcp.saveSubmit") : t("mcp.registerSubmit")}
            </Button>
        </form>
    );

    if (!account) {
        return (
            <div className="flex flex-col gap-4">
                <p className="text-sm text-muted-foreground">
                    <strong>{request.clientName}</strong> {t("mcp.consentDescription")} {t("mcp.loginFirst")}
                </p>
                <Button variant="outline" asChild className="h-11 w-full !text-[#0f1b2d] no-underline">
                    <a href="/api/auth/google" onClick={(e) => { e.currentTarget.href = googleHref(); }}>
                        <GoogleMark />
                        {t("mcp.continueWithGoogle")}
                    </a>
                </Button>
                <div className="flex items-center gap-3">
                    <Separator className="flex-1" />
                    <span className="text-xs text-muted-foreground">{t("auth.or")}</span>
                    <Separator className="flex-1" />
                </div>
                <div role="tablist" className="grid grid-cols-2 gap-1 rounded-md border border-[#dbe3ee] bg-[#f1f4f9] p-1 text-sm">
                    {(["login", "register"] as const).map((value) => (
                        <button
                            key={value}
                            type="button"
                            role="tab"
                            aria-selected={mode === value}
                            onClick={() => setMode(value)}
                            className={`rounded px-3 py-1.5 font-medium ${mode === value ? "bg-white text-[#0f1b2d] shadow-sm" : "text-[#5b6b82] hover:text-[#0f1b2d]"}`}
                        >
                            {value === "login" ? t("mcp.modeLogin") : t("mcp.modeRegister")}
                        </button>
                    ))}
                </div>
                {mode === "login" ? (
                    <form onSubmit={handleLogin} className="flex flex-col gap-4">
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="mcp-email">{t("auth.email")}</Label>
                            <div className="relative">
                                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input id="mcp-email" type="email" autoComplete="email" required className="pl-9" value={email} onChange={(e) => setEmail(e.target.value)} />
                            </div>
                        </div>
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="mcp-password">{t("auth.password")}</Label>
                            <div className="relative">
                                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input id="mcp-password" type="password" autoComplete="current-password" required className="pl-9" value={password} onChange={(e) => setPassword(e.target.value)} />
                            </div>
                        </div>
                        <Button type="submit" disabled={busy}>
                            {busy && <Loader2 className="animate-spin" />}
                            {t("auth.login")}
                        </Button>
                    </form>
                ) : (
                    <>
                        <p className="text-sm text-muted-foreground">{t("mcp.registerIntro")}</p>
                        {registerForm}
                    </>
                )}
                {!signupStatus?.guestsPaused && (
                    <>
                        <Separator />
                        <div className="flex flex-col gap-2">
                            <Button type="button" variant="ghost" disabled={busy} onClick={() => void tryAsGuest()}>
                                <FlaskConical />
                                {t("mcp.tryGuest")}
                            </Button>
                            <p className="text-center text-xs text-muted-foreground">{t("mcp.tryGuestHint")}</p>
                        </div>
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-5">
            {account.isGuest ? (
                <div className="flex flex-col gap-1 rounded-md border border-dashed p-3 text-sm">
                    <p className="font-medium">{t("mcp.guestSignedIn")}</p>
                    <p className="text-xs text-muted-foreground">{t("mcp.guestKeepHint")}</p>
                    {!showRegister && (
                        <button type="button" className="self-start text-xs font-medium underline underline-offset-2" onClick={() => setShowRegister(true)}>
                            {t("mcp.guestRegisterInstead")}
                        </button>
                    )}
                    {showRegister && <div className="pt-2">{registerForm}</div>}
                    <div className="mt-2 border-t pt-2">
                        <button
                            type="button"
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-2"
                            onClick={() => void switchAccount()}
                        >
                            <LogIn className="size-3.5" />
                            {t("mcp.guestLoginExisting")}
                        </button>
                        <p className="text-xs text-muted-foreground">{t("mcp.guestLoginExistingHint")}</p>
                    </div>
                </div>
            ) : (
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <p>
                        {t("mcp.signedInAs")} <strong className="text-foreground">{account.email}</strong>
                    </p>
                    <button
                        type="button"
                        disabled={busy}
                        className="text-xs font-medium underline underline-offset-2 hover:text-foreground"
                        onClick={() => void switchAccount()}
                    >
                        {t("mcp.useOtherAccount")}
                    </button>
                </div>
            )}
            <p className="text-sm">
                <strong>{request.clientName}</strong> {t("mcp.consentDescription")}
            </p>
            <ul className="flex flex-col gap-2 text-sm">
                <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0" />
                    <span>{t("mcp.consentRead")}</span>
                </li>
                {request.scopes.includes("write") && (
                    <li className="flex items-start gap-2">
                        <Check className="mt-0.5 size-4 shrink-0" />
                        <span>{t("mcp.consentWrite")}</span>
                    </li>
                )}
            </ul>
            <p className="text-xs text-muted-foreground">{t("mcp.consentNote")}</p>
            <div className="flex gap-2">
                <Button type="button" disabled={busy} onClick={() => void decide("allow")}>
                    {busy && <Loader2 className="animate-spin" />}
                    {t("mcp.allow")}
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => void decide("deny")}>
                    <X />
                    {t("mcp.deny")}
                </Button>
            </div>
        </div>
    );
}
