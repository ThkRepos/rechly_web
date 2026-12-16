"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2, Lock, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";

/** Name, email and password turn a guest trial into a normal account (same data). */
export default function SaveGuestAccountForm({ token, state }: { token: string; state: "ok" | "invalid" | "done" }) {
    const { t } = useLanguage();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);

    if (state !== "ok") {
        return (
            <div className="flex flex-col gap-4 text-sm">
                <p>{state === "done" ? t("mcp.saveAlreadyDone") : t("mcp.saveInvalidLink")}</p>
                <Button asChild variant="outline"><Link href="/login">{t("auth.login")}</Link></Button>
            </div>
        );
    }

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBusy(true);
        try {
            const res = await fetch("/api/auth/convert-guest", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, name, email, password }),
            });
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) throw new Error(data.error || t("auth.registerFailed"));
            toast.success(t("mcp.saveDone"));
            window.location.assign("/dashboard");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t("auth.registerFailed"));
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <h1 className="text-lg font-semibold">{t("mcp.saveTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("mcp.saveIntro")}</p>
            <div className="flex flex-col gap-2">
                <Label htmlFor="save-name">{t("mcp.name")}</Label>
                <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="save-name" autoComplete="name" required maxLength={128} className="pl-9" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
            </div>
            <div className="flex flex-col gap-2">
                <Label htmlFor="save-email">{t("auth.email")}</Label>
                <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="save-email" type="email" autoComplete="email" required className="pl-9" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
            </div>
            <div className="flex flex-col gap-2">
                <Label htmlFor="save-password">{t("auth.password")}</Label>
                <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="save-password" type="password" autoComplete="new-password" required minLength={8} className="pl-9" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <p className="text-xs text-muted-foreground">{t("mcp.passwordHint")}</p>
            </div>
            <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                {t("mcp.saveSubmit")}
            </Button>
        </form>
    );
}
