"use client";

import { useState } from "react";
import { KeyRound, Loader2, Send, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inboxRequest } from "@/components/inbox/inboxUi";
import { useLanguage } from "@/contexts/LanguageContext";

export interface AdviserMe {
    advisorOnly: boolean;
    hasPassword: boolean;
}

const post = (path: string, body: unknown) =>
    inboxRequest<{ message?: string }>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Ask a Rechly user for read access. The answer is the same whether the address has an account or not. */
export function RequestAccessCard() {
    const { t } = useLanguage();
    const [email, setEmail] = useState("");
    const [firmName, setFirmName] = useState("");
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!email.trim()) return;
        setBusy(true);
        try {
            await post("/api/advisor/requests", { email, firmName });
            setEmail("");
            setSent(true);
        } catch (error) {
            toast.error(error instanceof Error && error.message ? error.message : t("advisor.request.failed"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card>
            <CardContent className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <UserPlus className="size-5 text-muted-foreground" aria-hidden />
                    </div>
                    <div className="min-w-0">
                        <h2 className="font-semibold">{t("advisor.request.title")}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{t("advisor.request.text")}</p>
                    </div>
                </div>
                <form onSubmit={submit} className="flex flex-wrap items-end gap-3" noValidate>
                    <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
                        <Label htmlFor="request-email">{t("advisor.request.email")}</Label>
                        <Input id="request-email" type="email" autoComplete="off" maxLength={254} value={email} onChange={(event) => { setEmail(event.target.value); setSent(false); }} />
                    </div>
                    <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
                        <Label htmlFor="request-firm">{t("advisor.request.firm")}</Label>
                        <Input id="request-firm" maxLength={120} autoComplete="organization" value={firmName} onChange={(event) => setFirmName(event.target.value)} />
                    </div>
                    <Button type="submit" disabled={busy || !email.trim()}>
                        {busy ? <Loader2 className="animate-spin" /> : <Send />}
                        {t("advisor.request.send")}
                    </Button>
                </form>
                {sent && <p className="text-sm text-muted-foreground" role="status">{t("advisor.request.sent")}</p>}
            </CardContent>
        </Card>
    );
}

/** For an account created by an invitation without a password: keep the access beyond this visit. */
export function KeepAccessBanner({ onDone }: { onDone: () => void }) {
    const { t } = useLanguage();
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (password.length < 8) return;
        setBusy(true);
        try {
            await post("/api/advisor/account", { password });
            toast.success(t("advisor.keep.done"));
            setPassword("");
            onDone();
        } catch (error) {
            toast.error(error instanceof Error && error.message ? error.message : t("advisor.request.failed"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex flex-col gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-3 dark:border-sky-900 dark:bg-sky-950">
            <p className="flex items-center gap-2 text-sm font-medium"><KeyRound className="size-4" aria-hidden />{t("advisor.keep.title")}</p>
            <p className="text-sm text-muted-foreground">{t("advisor.keep.text")}</p>
            <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
                <div className="flex min-w-[220px] flex-col gap-1.5">
                    <Label htmlFor="keep-password">{t("advisor.keep.password")}</Label>
                    <Input id="keep-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
                </div>
                <Button type="submit" disabled={busy || password.length < 8}>
                    {busy && <Loader2 className="animate-spin" />}
                    {t("advisor.keep.save")}
                </Button>
            </form>
        </div>
    );
}

/** Adviser-only accounts get a small menu; this switches the full app on for the own bookkeeping. */
export function UseOwnBookkeeping() {
    const { t } = useLanguage();
    const [busy, setBusy] = useState(false);
    const enable = async () => {
        setBusy(true);
        try {
            await post("/api/advisor/account", { advisorOnly: false });
            window.location.assign("/dashboard");
        } catch (error) {
            toast.error(error instanceof Error && error.message ? error.message : t("advisor.request.failed"));
            setBusy(false);
        }
    };
    return (
        <p className="text-sm text-muted-foreground">
            {t("advisor.own.text")}{" "}
            <Button type="button" variant="link" className="h-auto p-0" disabled={busy} onClick={enable}>
                {t("advisor.own.button")}
            </Button>
        </p>
    );
}
