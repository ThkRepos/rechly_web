"use client";

import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { isDesktopRuntime } from "@/lib/runtime";
import { authErrorKind, authErrorText, type AuthErrorKind } from "@/lib/authErrors";
import AuthShell from "@/components/auth/AuthShell";
import { FormError, GoogleMark, PasswordInput } from "@/components/auth/AuthFields";
import Link from "next/link";
import SignupPausedNotice, { useSignupStatus } from "@/components/auth/SignupPausedNotice";

type RegisterErrors = {
    name?: string;
    email?: string;
    password?: string;
    acceptPolicy?: string;
};

function RegisterForm() {
    const router = useRouter();
    const paused = useSignupStatus()?.paused ?? null;
    const waitlistOutcome = useSearchParams().get("waitlist");
    const { register } = useAuth();
    const { t, language } = useLanguage();
    const l = (de: string, en: string) => (language === "de" ? de : en);
    const [loading, setLoading] = useState(false);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [acceptPolicy, setAcceptPolicy] = useState(false);
    const [errors, setErrors] = useState<RegisterErrors>({});
    const [formError, setFormError] = useState<AuthErrorKind | null>(null);

    const onFinish = async (values: { name: string; email: string; password: string }) => {
        setLoading(true);
        setFormError(null);
        try {
            await register(values.email, values.password, values.name);
            toast.success(t("auth.registerSuccess"));
            router.push("/onboarding");
        } catch (error: unknown) {
            setFormError(authErrorKind(error, "register"));
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const nextErrors: RegisterErrors = {};
        const trimmedEmail = email.trim();
        if (!name.trim()) {
            nextErrors.name = t("auth.nameRequired");
        }
        if (!trimmedEmail) {
            nextErrors.email = t("auth.emailRequired");
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            nextErrors.email = t("auth.emailInvalid");
        }
        if (!password) {
            nextErrors.password = t("auth.passwordRequired");
        } else if (password.length < 8) {
            nextErrors.password = t("auth.passwordMin");
        }
        if (!acceptPolicy) {
            nextErrors.acceptPolicy = t("auth.acceptPolicyRequired");
        }
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            // Put the cursor where the first problem is, so the user does not have to search for it.
            const first = (["name", "email", "password", "acceptPolicy"] as const).find((key) => nextErrors[key]);
            const ids = { name: "register-name", email: "register-email", password: "register-password", acceptPolicy: "register-accept-policy" };
            if (first) document.getElementById(ids[first])?.focus();
            return;
        }
        void onFinish({ name: name.trim(), email: trimmedEmail, password });
    };

    const passwordHint = password.length > 0 && password.length < 8
        ? l(`Noch ${8 - password.length} Zeichen`, `${8 - password.length} more characters`)
        : l("Mindestens 8 Zeichen", "At least 8 characters");

    if (paused || (paused === null && waitlistOutcome)) {
        return (
            <AuthShell
                mode="register"
                title={l("Konto erstellen", "Create your account")}
                subtitle={l("Neue Registrierungen sind vorübergehend pausiert.", "New sign-ups are temporarily paused.")}
                footer={
                    <p className="mt-[22px] text-center text-sm text-[#5b6b82]">
                        {t("auth.hasAccount")}{" "}
                        <Link href="/login" className="font-semibold">
                            {t("auth.signInNow")}
                        </Link>
                    </p>
                }
            >
                <SignupPausedNotice outcome={waitlistOutcome} />
            </AuthShell>
        );
    }

    return (
        <AuthShell
            mode="register"
            title={l("Konto erstellen", "Create your account")}
            subtitle={l(
                "Kostenlos und Open Source. Keine Kreditkarte, kein Abo. Danach richten Sie in drei kurzen Schritten Ihre Firmendaten ein.",
                "Free and open source. No credit card, no subscription. Afterwards you set up your company details in three short steps.",
            )}
            footer={
                <p className="mt-[22px] text-center text-sm text-[#5b6b82]">
                    {t("auth.hasAccount")}{" "}
                    <Link href="/login" className="font-semibold">
                        {t("auth.signInNow")}
                    </Link>
                </p>
            }
        >
            <form name="register" onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                    <Label htmlFor="register-name">{l("Ihr Name", "Your name")}</Label>
                    <div className="relative">
                        <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <Input
                            id="register-name"
                            className="h-11 pl-10"
                            placeholder={l("Vor- und Nachname", "First and last name")}
                            autoComplete="name"
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            aria-invalid={!!errors.name}
                        />
                    </div>
                    {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
                </div>

                <div className="flex flex-col gap-2">
                    <Label htmlFor="register-email">{l("E-Mail-Adresse", "Email address")}</Label>
                    <div className="relative">
                        <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <Input
                            id="register-email"
                            type="email"
                            inputMode="email"
                            className="h-11 pl-10"
                            placeholder="name@firma.de"
                            autoComplete="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            value={email}
                            onChange={(event) => { setEmail(event.target.value); if (formError === "exists") setFormError(null); }}
                            aria-invalid={!!errors.email || formError === "exists"}
                        />
                    </div>
                    {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                </div>

                <div className="flex flex-col gap-2">
                    <Label htmlFor="register-password">{t("auth.password")}</Label>
                    <PasswordInput
                        id="register-password"
                        value={password}
                        onChange={setPassword}
                        autoComplete="new-password"
                        invalid={!!errors.password}
                        describedBy="register-password-hint"
                        language={language}
                    />
                    {errors.password
                        ? <p className="text-sm text-destructive">{errors.password}</p>
                        : <p id="register-password-hint" className="text-sm text-muted-foreground">{passwordHint}</p>}
                </div>

                <div className="flex flex-col gap-2">
                    <div className="flex items-start gap-2.5">
                        <Checkbox
                            id="register-accept-policy"
                            checked={acceptPolicy}
                            onCheckedChange={(checked) => setAcceptPolicy(checked === true)}
                            aria-invalid={!!errors.acceptPolicy}
                            className="mt-0.5"
                        />
                        <label htmlFor="register-accept-policy" className="text-[13px] leading-[1.55] text-[#41516b]">
                            {t("auth.acceptPolicyPrefix")}{" "}
                            <Link href="/agb" target="_blank" rel="noopener noreferrer">
                                {t("auth.termsLink")}
                            </Link>{" "}
                            {t("auth.acceptPolicyAnd")}{" "}
                            <Link href="/datenschutz" target="_blank" rel="noopener noreferrer">
                                {t("auth.privacyLink")}
                            </Link>
                            {t("auth.acceptPolicyOpenSource")}
                        </label>
                    </div>
                    {errors.acceptPolicy && <p className="text-sm text-destructive">{errors.acceptPolicy}</p>}
                </div>

                {formError && (
                    <FormError>
                        {authErrorText(formError, "register", language)}
                        {formError === "exists" && (
                            <>
                                {" "}
                                <Link href={`/login?email=${encodeURIComponent(email.trim())}`} className="font-semibold underline underline-offset-2">
                                    {l("Jetzt anmelden", "Log in instead")}
                                </Link>
                            </>
                        )}
                    </FormError>
                )}

                <Button type="submit" className="h-[46px] w-full" disabled={loading}>
                    {loading && <Loader2 className="animate-spin" />}
                    {loading ? l("Konto wird erstellt …", "Creating account …") : l("Kostenloses Konto erstellen", "Create free account")}
                </Button>
            </form>

            {!isDesktopRuntime && (
                <>
                    <div className="flex items-center gap-3 py-4">
                        <Separator className="flex-1" />
                        <span className="text-[13px] text-[#8494ab]">{t("auth.or")}</span>
                        <Separator className="flex-1" />
                    </div>
                    <div className="flex w-full flex-col gap-2">
                        <Button variant="outline" size="lg" asChild className="h-11 w-full text-foreground">
                            <a href="/api/auth/google">
                                <GoogleMark />
                                {t("auth.registerWithGoogle")}
                            </a>
                        </Button>
                        <p className="m-0 text-center text-xs text-[#8494ab]">
                            {t("auth.googlePolicyHint")}
                        </p>
                    </div>
                </>
            )}
        </AuthShell>
    );
}

export default function RegisterPage() {
    return (
        <Suspense fallback={null}>
            <RegisterForm />
        </Suspense>
    );
}
