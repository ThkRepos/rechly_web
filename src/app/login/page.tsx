"use client";

import { useState, useEffect, Suspense } from "react";
import type { FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Info, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { isDesktopRuntime } from "@/lib/runtime";
import AuthShell from "@/components/auth/AuthShell";
import GtbSignIn from "@/components/gtb/GtbSignIn";
import { FormError, GoogleMark, PasswordInput } from "@/components/auth/AuthFields";
import { authErrorKind, authErrorText, type AuthErrorKind } from "@/lib/authErrors";
import Link from "next/link";
import { logger } from "@/lib/logger";
import { clearAllCaches } from "@/store";

function LoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { login, loginAnonymously } = useAuth();
    const { t, language } = useLanguage();
    const l = (de: string, en: string) => (language === "de" ? de : en);
    const [loading, setLoading] = useState(false);
    const [guestLoading, setGuestLoading] = useState(false);
    const [guestModalVisible, setGuestModalVisible] = useState(false);
    // "Already registered? Log in" from the sign-up page carries the address over.
    const [email, setEmail] = useState(() => searchParams.get("email") ?? "");
    const [password, setPassword] = useState("");
    const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
    const [formError, setFormError] = useState<AuthErrorKind | null>(null);

    // At the address of a company only its account opens, with the GTB phone or its password.
    const [company, setCompany] = useState<{ company: string | null } | null>(null);

    useEffect(() => {
        if (isDesktopRuntime) return;
        fetch("/api/auth/gtb")
            .then((response) => (response.ok ? response.json() : null))
            .then(setCompany)
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        const allParams = Object.fromEntries(searchParams.entries());
        if (Object.keys(allParams).length > 0) {
            logger.debug("Login page URL params:", allParams);
        }
        const errorParam = searchParams.get("error");
        // Raw provider errors are English and technical; say what happened in the user's language.
        const googleFailed = language === "de"
            ? "Die Anmeldung mit Google hat nicht geklappt. Bitte versuchen Sie es erneut oder melden Sie sich mit E-Mail und Passwort an."
            : "Signing in with Google did not work. Please try again or log in with email and password.";
        if (errorParam) {
            logger.debug("OAuth error param:", errorParam);
            if (errorParam === "signups_paused") {
                toast.info(language === "de"
                    ? "Neue Registrierungen sind vorübergehend pausiert. Mit einem bestehenden Konto kannst du dich anmelden."
                    : "New sign-ups are temporarily paused. You can still sign in with an existing account.");
                router.replace("/login");
                return;
            }
            try {
                const decodedError = decodeURIComponent(errorParam);
                try {
                    const error = JSON.parse(decodedError);
                    if (error.type === "user_already_exists") {
                        toast.info(t("auth.accountExists"));
                    } else {
                        toast.error(googleFailed);
                    }
                } catch {
                    const lowerError = decodedError.toLowerCase();
                    if (
                        lowerError.includes("user_already_exists") ||
                        lowerError.includes("already exists") ||
                        lowerError.includes("existiert bereits")
                    ) {
                        toast.info(t("auth.accountExists"));
                    } else {
                        toast.error(googleFailed);
                    }
                }
            } catch {
                toast.error(googleFailed);
            }
            router.replace("/login");
        }
    }, [searchParams, router, t, language]);

    const onFinish = async (values: { email: string; password: string }) => {
        setLoading(true);
        setFormError(null);
        try {
            await login(values.email, values.password);
            router.push(safeNext(searchParams.get("next")));
        } catch (error: unknown) {
            setFormError(authErrorKind(error, "login"));
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const nextErrors: { email?: string; password?: string } = {};
        const trimmedEmail = email.trim();
        if (!trimmedEmail) {
            nextErrors.email = t("auth.emailRequired");
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            nextErrors.email = t("auth.emailInvalid");
        }
        if (!password) {
            nextErrors.password = t("auth.passwordRequired");
        }
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            document.getElementById(nextErrors.email ? "login-email" : "login-password")?.focus();
            return;
        }
        void onFinish({ email: trimmedEmail, password });
    };

    const handleGuestLogin = async () => {
        setGuestLoading(true);
        try {
            await loginAnonymously();
            toast.success(t("auth.guestSuccess"));
            router.push(safeNext(searchParams.get("next")));
        } catch (error: unknown) {
            toast.error(authErrorText(authErrorKind(error, "guest"), "guest", language));
        } finally {
            setGuestLoading(false);
            setGuestModalVisible(false);
        }
    };

    return (
        <AuthShell
            mode="login"
            registration={!company}
            title={l("Anmelden", "Log in")}
            subtitle={company?.company ? l(`Konto von ${company.company}`, `Account of ${company.company}`) : l(
                "Willkommen zurück. Melden Sie sich an, um mit Ihren Rechnungen und Kunden weiterzuarbeiten.",
                "Welcome back. Log in to continue with your invoices and clients.",
            )}
            footer={!company &&
                <p className="mt-[22px] text-center text-sm text-[#5b6b82]">
                    {t("auth.noAccount")}{" "}
                    <Link href="/register" className="font-semibold">
                        {t("auth.signUpNow")}
                    </Link>
                </p>
            }
        >
            {company && (
                <>
                    {/* A full page load, so nothing of an earlier account stays in memory. */}
                    <GtbSignIn language={language} onSignedIn={() => {
                        clearAllCaches();
                        window.location.assign(safeNext(searchParams.get("next")));
                    }} />
                    <div className="flex items-center gap-3 py-4">
                        <Separator className="flex-1" />
                        <span className="text-[13px] text-[#8494ab]">{l("oder mit Passwort", "or with password")}</span>
                        <Separator className="flex-1" />
                    </div>
                </>
            )}
            <form name="login" onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                    <Label htmlFor="login-email">{l("E-Mail-Adresse", "Email address")}</Label>
                    <div className="relative">
                        <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <Input
                            id="login-email"
                            type="email"
                            inputMode="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            className="h-11 pl-10"
                            placeholder="name@firma.de"
                            autoComplete="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            aria-invalid={!!errors.email}
                        />
                    </div>
                    {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                </div>

                <div className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                        <Label htmlFor="login-password">{t("auth.password")}</Label>
                        {!isDesktopRuntime && (
                            <Link href={email.trim() ? `/forgot-password?email=${encodeURIComponent(email.trim())}` : "/forgot-password"} className="text-[13px] font-semibold">
                                {l("Passwort vergessen?", "Forgot your password?")}
                            </Link>
                        )}
                    </div>
                    <PasswordInput
                        id="login-password"
                        value={password}
                        onChange={(value) => { setPassword(value); if (formError === "credentials") setFormError(null); }}
                        autoComplete="current-password"
                        invalid={!!errors.password || formError === "credentials"}
                        language={language}
                    />
                    {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
                </div>

                {formError && <FormError>{authErrorText(formError, "login", language)}</FormError>}

                <Button type="submit" className="h-[46px] w-full" disabled={loading}>
                    {loading && <Loader2 className="animate-spin" />}
                    {loading ? l("Anmeldung läuft …", "Logging in …") : t("auth.login")}
                </Button>
            </form>

            {!isDesktopRuntime && !company && (
                <>
                    <div className="flex items-center gap-3 py-4">
                        <Separator className="flex-1" />
                        <span className="text-[13px] text-[#8494ab]">{t("auth.or")}</span>
                        <Separator className="flex-1" />
                    </div>
                    <div className="flex w-full flex-col gap-3">
                        <Button variant="outline" size="lg" asChild className="h-11 w-full text-foreground">
                            <a href="/api/auth/google">
                                <GoogleMark />
                                {t("auth.withGoogle")}
                            </a>
                        </Button>
                        {/* Trying it out without an account stays possible, but is no longer a second big button next to sign-in */}
                        <button
                            type="button"
                            className="mx-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium text-[#5b6b82] underline-offset-4 hover:text-foreground hover:underline disabled:opacity-60"
                            onClick={() => setGuestModalVisible(true)}
                            disabled={guestLoading}
                        >
                            {guestLoading && <Loader2 className="size-3.5 animate-spin" />}
                            {t("auth.asGuest")}
                        </button>
                    </div>
                </>
            )}

            <Dialog open={guestModalVisible} onOpenChange={setGuestModalVisible}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Info className="text-primary" />
                            {t("guest.warningTitle")}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="py-4">
                        <p className="mb-3 text-[15px] font-semibold">{t("guest.warningMain")}</p>
                        <p className="text-muted-foreground">{t("guest.warningIntro")}</p>
                        <ul className="mt-2 list-disc pl-5 text-muted-foreground">
                            <li>{t("guest.warningPoint1")}</li>
                            <li>{t("guest.warningPoint2")}</li>
                            <li>{t("guest.warningPoint3")}</li>
                        </ul>
                        <p className="mt-3 text-muted-foreground">{t("guest.warningNote")}</p>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setGuestModalVisible(false)}>
                            {t("guest.cancel")}
                        </Button>
                        <Button onClick={handleGuestLogin} disabled={guestLoading}>
                            {guestLoading && <Loader2 className="animate-spin" />}
                            {t("guest.continue")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AuthShell>
    );
}

/** Only paths inside this app (no other host, no protocol-relative URL) are followed after signing in. */
function safeNext(value: string | null): string {
    return value && /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(value) && !value.includes("\\") ? value : "/dashboard";
}

export default function LoginPage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-screen items-center justify-center">
                    <Loader2 className="size-8 animate-spin" />
                </div>
            }
        >
            <LoginForm />
        </Suspense>
    );
}
