"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

type Outcome = "accepted" | "acceptedLogin" | "already" | "expired" | "invalid" | "failed";

function Invitation() {
    const { t } = useLanguage();
    const params = useSearchParams();
    const [busy, setBusy] = useState(false);
    const [outcome, setOutcome] = useState<Outcome | null>(null);

    const input = {
        teamId: params.get("teamId") ?? "",
        membershipId: params.get("membershipId") ?? "",
        userId: params.get("userId") ?? "",
        secret: params.get("secret") ?? "",
    };
    const complete = Object.values(input).every(Boolean);

    // Only on a click: mail scanners that open the link must not accept the invitation.
    const accept = async () => {
        setBusy(true);
        try {
            const response = await fetch("/api/advisor/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
            const body = (await response.json().catch(() => null)) as { status?: string; signedIn?: boolean; error?: string } | null;
            if (response.ok && body?.status === "accepted") setOutcome(body.signedIn ? "accepted" : "acceptedLogin");
            else if (response.ok && body?.status === "already_accepted") setOutcome("already");
            else if (response.status === 410) setOutcome("expired");
            else if (response.status === 400 || response.status === 404) setOutcome("invalid");
            else setOutcome("failed");
        } catch {
            setOutcome("failed");
        } finally {
            setBusy(false);
        }
    };

    const good = outcome === "accepted" || outcome === "acceptedLogin" || outcome === "already";
    const message: Record<Outcome, string> = {
        accepted: t("advisor.accept.done"),
        acceptedLogin: t("advisor.accept.doneLogin"),
        already: t("advisor.accept.already"),
        expired: t("advisor.accept.expired"),
        invalid: t("advisor.accept.invalid"),
        failed: t("advisor.accept.failed"),
    };

    return (
        <AuthShell mode="reset" title={t("advisor.accept.title")} subtitle={t("advisor.accept.text")}>
            <div className="flex flex-col items-center gap-4 py-2 text-center">
                {!complete ? (
                    <p className="text-sm text-red-600" role="alert">{t("advisor.accept.incomplete")}</p>
                ) : outcome === null ? (
                    <Button type="button" onClick={accept} disabled={busy} className="w-full">
                        {busy && <Loader2 className="animate-spin" />}
                        {t("advisor.accept.button")}
                    </Button>
                ) : (
                    <>
                        {good ? <CheckCircle2 className="size-11 text-[#2e8c6e]" aria-hidden /> : <XCircle className="size-11 text-red-600" aria-hidden />}
                        <p role="status">{message[outcome]}</p>
                        {outcome === "accepted" && (
                            // Full page load, so the app picks up the new session.
                            <Button type="button" className="w-full" onClick={() => window.location.assign("/dashboard/mandanten")}>
                                {t("advisor.accept.toClients")}
                            </Button>
                        )}
                        {(outcome === "acceptedLogin" || outcome === "already") && (
                            <div className="flex w-full flex-col gap-2">
                                <Button asChild className="w-full"><Link href="/login">{t("advisor.accept.login")}</Link></Button>
                                {outcome === "acceptedLogin" && (
                                    <Button asChild variant="outline" className="w-full"><Link href="/forgot-password">{t("advisor.accept.setPassword")}</Link></Button>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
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
