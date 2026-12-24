"use client";

import { useEffect, useState } from "react";
import { Copy, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { gtbErrorText } from "@/components/gtb/messages";
import { useLanguage } from "@/contexts/LanguageContext";
import { apiFetch, apiPost, apiPut } from "@/lib/apiClient";

interface Access {
    sealId: string | null;
    publicKey: string | null;
}

/** GTB access of the own company. Shows nothing when this instance is not connected to GTB. */
export default function GtbAccessCard() {
    const { language } = useLanguage();
    const german = language === "de";
    const text = (de: string, en: string) => (german ? de : en);
    const [access, setAccess] = useState<Access | null>(null);
    const [seal, setSeal] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        apiFetch<Access | null>("/api/gtb/access", { allow404: true })
            .then((loaded) => {
                setAccess(loaded);
                setSeal(loaded?.sealId ?? "");
            })
            .catch(() => undefined);
    }, []);

    if (!access) return null;

    const change = async (action: () => Promise<Access>, done?: string) => {
        setBusy(true);
        try {
            setAccess(await action());
            if (done) toast.success(done);
        } catch (error) {
            toast.error(gtbErrorText(error, german));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{text("GTB-Zugang", "GTB access")}</CardTitle>
                <CardDescription>
                    {text(
                        "Damit GTB Rechnungen dieses Unternehmens annimmt. Der private Schlüssel bleibt verschlüsselt in Rechly.",
                        "Lets GTB accept invoices of this company. The private key stays encrypted in Rechly.",
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                {!access.publicKey ? (
                    <Button type="button" className="self-start" disabled={busy}
                        onClick={() => void change(() => apiPost<Access>("/api/gtb/access"))}>
                        {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}{text("Schlüssel erzeugen", "Create key")}
                    </Button>
                ) : (
                    <>
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="gtb-public-key">
                                {text("Öffentlicher Schlüssel für die Siegel-Anmeldung bei GTB", "Public key for the seal registration with GTB")}
                            </Label>
                            <textarea id="gtb-public-key" readOnly rows={4} value={access.publicKey}
                                className="w-full rounded-md border bg-transparent p-3 font-mono text-xs" />
                            <Button type="button" variant="outline" className="self-start"
                                onClick={() => navigator.clipboard.writeText(access.publicKey!).then(
                                    () => toast.success(text("Kopiert", "Copied")),
                                    () => toast.error(text("Kopieren nicht möglich", "Could not copy")),
                                )}>
                                <Copy />{text("Kopieren", "Copy")}
                            </Button>
                        </div>
                        <form className="flex flex-col gap-2" onSubmit={(event) => {
                            event.preventDefault();
                            void change(() => apiPut<Access>("/api/gtb/access", { sealId: seal }), text("Gespeichert", "Saved"));
                        }}>
                            <Label htmlFor="gtb-seal">{text("Siegel-ID des eigenen Unternehmens", "Seal ID of your company")}</Label>
                            <div className="flex flex-wrap gap-2">
                                <Input id="gtb-seal" className="max-w-sm" placeholder="GS-…" autoComplete="off"
                                    value={seal} onChange={(event) => setSeal(event.target.value)} />
                                <Button type="submit" disabled={busy || !seal.trim()}>{text("Speichern", "Save")}</Button>
                            </div>
                        </form>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
