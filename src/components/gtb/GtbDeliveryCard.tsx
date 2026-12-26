"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { gtbErrorText } from "@/components/gtb/messages";
import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError, apiFetch, apiPost, apiPut } from "@/lib/apiClient";

interface Delivery {
    status: string;
    reason: string | null;
    recipientName: string;
    recipientSeal: string;
    person: boolean;
    updatedAt: string;
}

interface State {
    delivery: Delivery | null;
    recipient: { name: string; seal: string } | null;
}

const RUNNING_REFRESH_MS = 4000;

const STATUS: Record<string, [string, string]> = {
    PREPARED: ["Wird übergeben", "Being handed over"],
    RECEIVED: ["Angenommen", "Received"],
    VALIDATING: ["Wird geprüft", "Being checked"],
    QUEUED: ["Geprüft, wartet auf Ausführung", "Checked, waiting"],
    PROCESSING: ["Wird signiert und zugestellt", "Being signed and delivered"],
    RETRY_PENDING: ["GTB versucht es erneut", "GTB is trying again"],
    COMPLETED: ["Signiert zugestellt", "Signed and delivered"],
    REJECTED: ["Abgelehnt", "Rejected"],
    FAILED: ["Fehlgeschlagen", "Failed"],
};

const REASONS: Record<string, [string, string]> = {
    SENDER_NOT_VALID: ["Das eigene GTB-Siegel ist nicht gültig.", "Your own GTB seal is not valid."],
    CONTACT_UNKNOWN: ["Die Zuordnung des Kunden hat sich geändert.", "The assignment of the client has changed."],
    RECIPIENT_NOT_VALID: ["Der Empfänger ist bei GTB nicht mehr gültig.", "The recipient is no longer valid at GTB."],
    PURCHASE_NOT_VALID: [
        "GTB nimmt für diesen Kauf keine Rechnung an. Das geht nur bis sieben Tage nach der Freigabe am Handy.",
        "GTB takes no invoice for this purchase. This is only possible within seven days of the approval on the phone.",
    ],
    ALREADY_INVOICED: ["Zu diesem Kauf gibt es bei GTB schon eine Rechnung.", "This purchase already has an invoice at GTB."],
    QUOTA_EXHAUSTED: ["Das Rechnungskontingent bei GTB ist aufgebraucht.", "The invoice quota at GTB is used up."],
    CONTENT_REFUSED: ["GTB konnte die PDF nicht annehmen.", "GTB could not accept the PDF."],
    UNAVAILABLE: ["GTB war zu lange nicht verfügbar.", "GTB was unavailable for too long."],
};

/** "Über GTB zustellen" on the invoice page. Shows nothing when this instance is not connected to GTB. */
export default function GtbDeliveryCard({ invoiceId }: { invoiceId: string }) {
    const { language } = useLanguage();
    const german = language === "de";
    const text = useCallback(([de, en]: [string, string]) => (german ? de : en), [german]);
    const path = `/api/invoices/${invoiceId}/gtb`;

    const [state, setState] = useState<State | null>(null);
    const [problem, setProblem] = useState<"no_access" | "unavailable" | null>(null);
    const [seal, setSeal] = useState("");
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            setState(await apiFetch<State | null>(path, { allow404: true }));
            setProblem(null);
        } catch (error) {
            setProblem(error instanceof ApiError && error.message === "no_access" ? "no_access" : "unavailable");
        }
    }, [path]);

    useEffect(() => {
        void load();
    }, [load]);

    const delivery = state?.delivery ?? null;
    const ended = !delivery || ["COMPLETED", "REJECTED", "FAILED"].includes(delivery.status);

    useEffect(() => {
        if (ended) return;
        const timer = setInterval(() => void load(), RUNNING_REFRESH_MS);
        return () => clearInterval(timer);
    }, [ended, load]);

    const run = async (action: () => Promise<unknown>) => {
        setBusy(true);
        try {
            await action();
        } catch (error) {
            toast.error(gtbErrorText(error, german));
        } finally {
            await load();
            setBusy(false);
        }
    };

    if (!state && !problem) return null;

    const assign = () => run(async () => {
        await apiPut(`${path}/recipient`, { seal, replace: Boolean(state?.recipient) });
        setEditing(false);
        setSeal("");
    });
    const open = !delivery || delivery.status === "REJECTED" || delivery.status === "FAILED";
    const person = delivery?.person ?? false;
    const asking = open && !person && (!state?.recipient || editing);

    return (
        <Card>
            <CardHeader>
                <CardTitle>{text(["Zustellung über GTB", "Delivery via GTB"])}</CardTitle>
                <CardDescription>
                    {text([
                        "GTB signiert die fertige PDF und legt sie beim Empfänger ab.",
                        "GTB signs the finished PDF and makes it available to the recipient.",
                    ])}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                {problem === "no_access" && (
                    <p className="text-sm">
                        {text(["Der GTB-Zugang ist noch nicht eingerichtet.", "The GTB access is not set up yet."])}{" "}
                        <Link className="underline" href="/dashboard/settings">{text(["Zu den Einstellungen", "Open settings"])}</Link>
                    </p>
                )}
                {problem === "unavailable" && (
                    <p className="text-sm">{text(["GTB ist gerade nicht erreichbar.", "GTB cannot be reached right now."])}</p>
                )}
                {delivery && (
                    <div className="flex flex-col gap-2 text-sm" aria-live="polite">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={delivery.status === "COMPLETED" ? "default" : open ? "destructive" : "secondary"}>
                                {text(STATUS[delivery.status] ?? [delivery.status, delivery.status])}
                            </Badge>
                            <span>{delivery.recipientName}</span>
                            <span className="text-muted-foreground">
                                {new Date(delivery.updatedAt).toLocaleString(german ? "de-DE" : "en-GB")}
                            </span>
                        </div>
                        {delivery.reason && <p>{text(REASONS[delivery.reason] ?? [delivery.reason, delivery.reason])}</p>}
                    </div>
                )}
                {!problem && asking && (
                    <form
                        className="flex flex-col gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void assign();
                        }}
                    >
                        <Label htmlFor="gtb-recipient">{text(["Siegel-ID des Empfängers", "Seal ID of the recipient"])}</Label>
                        <div className="flex flex-wrap gap-2">
                            <Input
                                id="gtb-recipient" className="max-w-sm" placeholder="GS-…" autoComplete="off"
                                value={seal} onChange={(event) => setSeal(event.target.value)}
                            />
                            <Button type="submit" variant="outline" disabled={busy || !seal.trim()}>
                                {busy && <Loader2 className="animate-spin" />}{text(["Zuordnen", "Assign"])}
                            </Button>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {text(["Gilt danach für alle Rechnungen an diesen Kunden.", "Applies to all invoices for this client from then on."])}
                        </p>
                    </form>
                )}
                {!problem && open && person && (
                    <Button type="button" className="self-start" disabled={busy} onClick={() => void run(() => apiPost(path))}>
                        {busy ? <Loader2 className="animate-spin" /> : <Send />}
                        {text(["Erneut zustellen", "Deliver again"])}
                    </Button>
                )}
                {!problem && open && state?.recipient && !editing && (
                    <div className="flex flex-col gap-3">
                        <p className="text-sm">
                            {text(["Empfänger in GTB:", "Recipient in GTB:"])} <strong>{state.recipient.name}</strong>
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" disabled={busy} onClick={() => void run(() => apiPost(path))}>
                                {busy ? <Loader2 className="animate-spin" /> : <Send />}
                                {text(["Über GTB zustellen", "Deliver via GTB"])}
                            </Button>
                            <Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(true)}>
                                {text(["Empfänger ändern", "Change recipient"])}
                            </Button>
                        </div>
                    </div>
                )}
                {delivery?.status === "COMPLETED" && person && (
                    <p className="text-sm text-muted-foreground">
                        {text([
                            "Die signierte PDF liegt im GTB-Konto der Person. Der Shop kann sie ebenfalls abrufen.",
                            "The signed PDF is in the GTB account of the person. The shop can fetch it as well.",
                        ])}
                    </p>
                )}
                {delivery?.status === "COMPLETED" && !person && (
                    <Button asChild variant="outline" className="self-start">
                        <a href={`${path}/document`}><Download />{text(["Signierte PDF laden", "Download signed PDF"])}</a>
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
