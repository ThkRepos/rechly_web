"use client";

import { useEffect, useState } from "react";
import { Loader2, Send, ShieldCheck, UserMinus } from "lucide-react";
import { toast } from "sonner";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDay, inboxRequest } from "@/components/inbox/inboxUi";
import { useLanguage } from "@/contexts/LanguageContext";
import type { AdvisorStatus, AdvisorView } from "@/lib/server/advisorAccess";

interface AdvisorList {
    advisers: AdvisorView[];
    inviteTtlDays: number;
    max: number;
}

const STATUS_BADGE: Record<AdvisorStatus, string> = {
    pending: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    expired: "bg-secondary text-secondary-foreground",
};

/** Invite a tax adviser, see who has access, and take it away again. */
export default function AccessCard() {
    const { t, language } = useLanguage();
    const locale = language === "de" ? "de-DE" : "en-GB";
    const [list, setList] = useState<AdvisorList | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [email, setEmail] = useState("");
    const [inviting, setInviting] = useState(false);
    const [toRemove, setToRemove] = useState<AdvisorView | null>(null);
    const [removing, setRemoving] = useState(false);

    const reload = () =>
        inboxRequest<AdvisorList>("/api/advisors").then(
            (data) => {
                setList(data);
                setLoadError(false);
            },
            () => setLoadError(true),
        );

    useEffect(() => {
        let active = true;
        inboxRequest<AdvisorList>("/api/advisors").then(
            (data) => active && setList(data),
            () => active && setLoadError(true),
        );
        return () => {
            active = false;
        };
    }, []);

    const invite = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!email.trim()) return;
        setInviting(true);
        try {
            await inboxRequest("/api/advisors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
            setEmail("");
            toast.success(t("advisor.access.invited"));
            await reload();
        } catch (error) {
            toast.error(error instanceof Error && error.message ? error.message : t("advisor.access.failed"));
        } finally {
            setInviting(false);
        }
    };

    const remove = async () => {
        if (!toRemove) return;
        setRemoving(true);
        try {
            await inboxRequest(`/api/advisors/${encodeURIComponent(toRemove.membershipId)}`, { method: "DELETE" });
            toast.success(t("advisor.access.removed"));
            setToRemove(null);
            await reload();
        } catch (error) {
            toast.error(error instanceof Error && error.message ? error.message : t("advisor.access.failed"));
        } finally {
            setRemoving(false);
        }
    };

    const detail = (adviser: AdvisorView) =>
        adviser.status === "active" && adviser.joinedAt
            ? t("advisor.access.since").replace("{0}", formatDay(adviser.joinedAt, locale))
            : adviser.status === "pending" && adviser.expiresAt
              ? `${t("advisor.access.invitedOn").replace("{0}", formatDay(adviser.invitedAt, locale))}, ${t("advisor.access.validUntil").replace("{0}", formatDay(adviser.expiresAt, locale))}`
              : t("advisor.access.invitedOn").replace("{0}", formatDay(adviser.invitedAt, locale));

    return (
        <Card>
            <CardContent className="flex flex-col gap-4">
                <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <ShieldCheck className="size-5 text-muted-foreground" aria-hidden />
                    </div>
                    <div className="min-w-0">
                        <h2 className="font-semibold">{t("advisor.access.title")}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{t("advisor.access.text")}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{t("advisor.access.limits")}</p>
                    </div>
                </div>

                <form onSubmit={invite} className="flex flex-wrap items-end gap-3" noValidate>
                    <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
                        <Label htmlFor="adviser-email">{t("advisor.access.email")}</Label>
                        <Input id="adviser-email" type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("advisor.access.emailPlaceholder")} maxLength={254} />
                    </div>
                    <Button type="submit" disabled={inviting || !email.trim()}>
                        {inviting ? <Loader2 className="animate-spin" /> : <Send />}
                        {t("advisor.access.invite")}
                    </Button>
                </form>
                {list && (
                    <p className="text-xs text-muted-foreground">
                        {t("advisor.access.ttl").replace("{0}", String(list.inviteTtlDays)).replace("{1}", String(list.max))}
                    </p>
                )}

                {loadError ? (
                    <p className="text-sm text-red-600" role="alert">{t("advisor.access.loadError")}</p>
                ) : list === null ? (
                    <p className="py-4 text-center text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />…</p>
                ) : list.advisers.length === 0 ? (
                    <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">{t("advisor.access.empty")}</p>
                ) : (
                    <ul className="flex flex-col divide-y rounded-md border">
                        {list.advisers.map((adviser) => (
                            <li key={adviser.membershipId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{adviser.email || adviser.name || "–"}</p>
                                    <p className="text-xs text-muted-foreground">{detail(adviser)}</p>
                                </div>
                                <Badge className={STATUS_BADGE[adviser.status]}>{t(`advisor.access.status.${adviser.status}`)}</Badge>
                                <Button type="button" variant="outline" size="sm" onClick={() => setToRemove(adviser)}>
                                    <UserMinus />
                                    {adviser.status === "active" ? t("advisor.access.revoke") : adviser.status === "pending" ? t("advisor.access.withdraw") : t("advisor.access.remove")}
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>

            <AlertDialog open={toRemove !== null} onOpenChange={(open) => !open && !removing && setToRemove(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t("advisor.access.confirmTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("advisor.access.confirmText").replace("{0}", toRemove?.email || "–")}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={removing}>{t("advisor.access.cancel")}</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={removing}
                            onClick={(event) => {
                                event.preventDefault();
                                void remove();
                            }}
                        >
                            {removing && <Loader2 className="animate-spin" />}
                            {t("advisor.access.remove")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
