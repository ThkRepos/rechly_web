"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Check, Loader2, Send, ShieldCheck, UserMinus, X } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDay, inboxRequest } from "@/components/inbox/inboxUi";
import { useLanguage } from "@/contexts/LanguageContext";
import type { AdvisorGrantState, AdvisorView } from "@/lib/server/advisorAccess";

interface AdvisorList {
    advisers: AdvisorView[];
    inviteTtlDays: number;
    requestTtlDays: number;
    max: number;
}

const STATE_BADGE: Record<AdvisorGrantState, string> = {
    pending: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    requested: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
    active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    expired: "bg-secondary text-secondary-foreground",
};

type UntilChoice = "none" | "7" | "30" | "date";

/** Today in Germany, YYYY-MM-DD, as the server counts end dates. */
const germanToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const addDays = (day: string, days: number) => {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
};

/** The end date the server gets: null for "until removed". The access ends after the last day. */
export function untilValue(choice: UntilChoice, date: string): string | null | undefined {
    if (choice === "none") return null;
    if (choice === "date") return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
    // "7 Tage" from today: the access ends after the seventh day from now.
    return addDays(germanToday(), Number(choice));
}

function UntilPicker({ id, choice, date, onChoice, onDate }: { id: string; choice: UntilChoice; date: string; onChoice: (value: UntilChoice) => void; onDate: (value: string) => void }) {
    const { t } = useLanguage();
    return (
        <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
                <Label htmlFor={id}>{t("advisor.access.until.label")}</Label>
                <Select value={choice} onValueChange={(value) => onChoice(value as UntilChoice)}>
                    <SelectTrigger id={id} className="w-[230px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="none">{t("advisor.access.until.none")}</SelectItem>
                        <SelectItem value="7">{t("advisor.access.until.days7")}</SelectItem>
                        <SelectItem value="30">{t("advisor.access.until.days30")}</SelectItem>
                        <SelectItem value="date">{t("advisor.access.until.date")}</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            {choice === "date" && (
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${id}-date`}>{t("advisor.access.until.dateLabel")}</Label>
                    <Input id={`${id}-date`} type="date" min={germanToday()} value={date} onChange={(event) => onDate(event.target.value)} className="w-[170px]" />
                </div>
            )}
        </div>
    );
}

/** Invite a tax adviser, answer requests, see who has access, and end it again. */
export default function AccessCard() {
    const { t, language } = useLanguage();
    const locale = language === "de" ? "de-DE" : "en-GB";
    const [list, setList] = useState<AdvisorList | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [email, setEmail] = useState("");
    const [choice, setChoice] = useState<UntilChoice>("none");
    const [date, setDate] = useState("");
    const [inviting, setInviting] = useState(false);
    const [toRemove, setToRemove] = useState<AdvisorView | null>(null);
    const [removing, setRemoving] = useState(false);
    // Approving a request and changing an end date share one dialog.
    const [toEdit, setToEdit] = useState<{ adviser: AdvisorView; approve: boolean } | null>(null);
    const [editChoice, setEditChoice] = useState<UntilChoice>("none");
    const [editDate, setEditDate] = useState("");
    const [saving, setSaving] = useState(false);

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

    const failed = (error: unknown) => toast.error(error instanceof Error && error.message ? error.message : t("advisor.access.failed"));
    const send = (path: string, method: string, body?: unknown) =>
        inboxRequest(path, { method, headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

    const accessUntil = untilValue(choice, date);
    const invite = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!email.trim() || accessUntil === undefined) return;
        setInviting(true);
        try {
            await send("/api/advisors", "POST", { email, accessUntil });
            setEmail("");
            toast.success(t("advisor.access.invited"));
            await reload();
        } catch (error) {
            failed(error);
        } finally {
            setInviting(false);
        }
    };

    const remove = async () => {
        if (!toRemove) return;
        setRemoving(true);
        try {
            await send(`/api/advisors/${encodeURIComponent(toRemove.id)}`, "DELETE");
            toast.success(t(toRemove.kind === "request" ? "advisor.access.declined" : "advisor.access.removed"));
            setToRemove(null);
            await reload();
        } catch (error) {
            failed(error);
        } finally {
            setRemoving(false);
        }
    };

    const openEdit = (adviser: AdvisorView, approve: boolean) => {
        // A request comes from the adviser: time-limited unless the owner decides otherwise.
        setEditChoice(approve ? "30" : adviser.accessUntil ? "date" : "none");
        setEditDate(approve ? "" : (adviser.accessUntil ?? ""));
        setToEdit({ adviser, approve });
    };
    const editUntil = untilValue(editChoice, editDate);
    const save = async () => {
        if (!toEdit || editUntil === undefined) return;
        setSaving(true);
        try {
            await send(`/api/advisors/${encodeURIComponent(toEdit.adviser.id)}`, "PATCH", toEdit.approve ? { approve: true, accessUntil: editUntil } : { accessUntil: editUntil });
            toast.success(t(toEdit.approve ? "advisor.access.approved" : "advisor.access.saved"));
            setToEdit(null);
            await reload();
        } catch (error) {
            failed(error);
        } finally {
            setSaving(false);
        }
    };

    const day = (value: string | null) => (value ? formatDay(value, locale) : "–");
    const periodLabel = (choice: UntilChoice, until: string | null | undefined) =>
        choice === "none"
            ? t("advisor.access.untilNone")
            : choice === "date"
              ? until ? t("advisor.access.untilShort").replace("{0}", day(until)) : "…"
              : t(choice === "7" ? "advisor.access.until.days7" : "advisor.access.until.days30");
    const untilText = (adviser: AdvisorView) =>
        adviser.accessUntil ? t("advisor.access.untilShort").replace("{0}", day(adviser.accessUntil)) : t("advisor.access.untilNone");
    const detail = (adviser: AdvisorView) => {
        if (adviser.kind === "request") return t("advisor.access.requestedOn").replace("{0}", day(adviser.createdAt)).replace("{1}", day(adviser.pendingUntil));
        if (adviser.kind === "access") {
            return adviser.state === "expired"
                ? t("advisor.access.endedOn").replace("{0}", day(adviser.accessUntil))
                : `${t("advisor.access.since").replace("{0}", day(adviser.acceptedAt))} · ${untilText(adviser)}`;
        }
        return adviser.state === "pending"
            ? `${t("advisor.access.invitedOn").replace("{0}", day(adviser.createdAt))}, ${t("advisor.access.validUntil").replace("{0}", day(adviser.pendingUntil))} · ${untilText(adviser)}`
            : t("advisor.access.invitedOn").replace("{0}", day(adviser.createdAt));
    };
    const removeLabel = (adviser: AdvisorView) =>
        adviser.state === "active" ? t("advisor.access.revoke") : adviser.state === "pending" ? t("advisor.access.withdraw") : t("advisor.access.remove");

    const requests = list?.advisers.filter((adviser) => adviser.kind === "request" && adviser.state === "requested") ?? [];
    const others = list?.advisers.filter((adviser) => !(adviser.kind === "request" && adviser.state === "requested")) ?? [];
    const who = (adviser: AdvisorView) => (adviser.firmName ? `${adviser.firmName} · ${adviser.email}` : adviser.email || "–");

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

                {requests.length > 0 && (
                    <div className="flex flex-col gap-2 rounded-md border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/40">
                        <p className="text-sm font-medium">{t("advisor.access.requestsTitle")}</p>
                        <ul className="flex flex-col gap-2">
                            {requests.map((adviser) => (
                                <li key={adviser.id} className="flex flex-wrap items-center gap-3 rounded-md border bg-background px-3 py-2.5">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-medium">{who(adviser)}</p>
                                        <p className="text-xs text-muted-foreground">{detail(adviser)}</p>
                                    </div>
                                    <Button type="button" size="sm" onClick={() => openEdit(adviser, true)}>
                                        <Check />
                                        {t("advisor.access.approve")}
                                    </Button>
                                    <Button type="button" variant="outline" size="sm" onClick={() => setToRemove(adviser)}>
                                        <X />
                                        {t("advisor.access.decline")}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                        <p className="text-xs text-muted-foreground">{t("advisor.access.requestsHint")}</p>
                    </div>
                )}

                <form onSubmit={invite} className="flex flex-col gap-3" noValidate>
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
                            <Label htmlFor="adviser-email">{t("advisor.access.email")}</Label>
                            <Input id="adviser-email" type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("advisor.access.emailPlaceholder")} maxLength={254} />
                        </div>
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                        <UntilPicker id="adviser-until" choice={choice} date={date} onChoice={setChoice} onDate={setDate} />
                        <Button type="submit" disabled={inviting || !email.trim() || accessUntil === undefined}>
                            {inviting ? <Loader2 className="animate-spin" /> : <Send />}
                            {t("advisor.access.invite")}
                        </Button>
                    </div>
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
                ) : others.length === 0 ? (
                    <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">{t("advisor.access.empty")}</p>
                ) : (
                    <ul className="flex flex-col divide-y rounded-md border">
                        {others.map((adviser) => (
                            <li key={adviser.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{who(adviser)}</p>
                                    <p className="text-xs text-muted-foreground">{detail(adviser)}</p>
                                </div>
                                <Badge className={STATE_BADGE[adviser.state]}>{t(`advisor.access.status.${adviser.state}`)}</Badge>
                                {adviser.state !== "expired" && (
                                    <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(adviser, false)}>
                                        <CalendarClock />
                                        {t("advisor.access.changeUntil")}
                                    </Button>
                                )}
                                <Button type="button" variant="outline" size="sm" onClick={() => setToRemove(adviser)}>
                                    <UserMinus />
                                    {removeLabel(adviser)}
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>

            <AlertDialog open={toRemove !== null} onOpenChange={(open) => !open && !removing && setToRemove(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t(toRemove?.kind === "request" ? "advisor.access.declineTitle" : "advisor.access.confirmTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {t(toRemove?.kind === "request" ? "advisor.access.declineText" : "advisor.access.confirmText").replace("{0}", toRemove?.email || "–")}
                        </AlertDialogDescription>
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
                            {t(toRemove?.kind === "request" ? "advisor.access.decline" : "advisor.access.remove")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={toEdit !== null} onOpenChange={(open) => !open && !saving && setToEdit(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t(toEdit?.approve ? "advisor.access.approveTitle" : "advisor.access.changeUntil")}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {toEdit?.approve
                                ? t("advisor.access.approveText").replace("{0}", toEdit ? who(toEdit.adviser) : "–")
                                : t("advisor.access.changeText").replace("{0}", toEdit?.adviser.email || "–")}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <UntilPicker id="adviser-edit-until" choice={editChoice} date={editDate} onChoice={setEditChoice} onDate={setEditDate} />
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={saving}>{t("advisor.access.cancel")}</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={saving || editUntil === undefined}
                            onClick={(event) => {
                                event.preventDefault();
                                void save();
                            }}
                        >
                            {saving && <Loader2 className="animate-spin" />}
                            {toEdit?.approve ? `${t("advisor.access.approve")} (${periodLabel(editChoice, editUntil)})` : t("advisor.access.save")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
