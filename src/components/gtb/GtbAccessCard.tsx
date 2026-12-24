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
    const [challenge, setChallenge] = useState("");
    const [proof, setProof] = useState("");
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

    const copy = (value: string) => void navigator.clipboard.writeText(value).then(
        () => toast.success(text("Kopiert", "Copied")),
        () => toast.error(text("Kopieren nicht möglich", "Could not copy")),
    );

    const prove = async () => {
        const result = await apiPost<Access & { proof: string }>("/api/gtb/access/proof", { text: challenge });
        setProof(result.proof);
        setSeal(result.sealId ?? "");
        return { sealId: result.sealId, publicKey: result.publicKey };
    };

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
                            <Button type="button" variant="outline" className="self-start" onClick={() => copy(access.publicKey!)}>
                                <Copy />{text("Kopieren", "Copy")}
                            </Button>
                        </div>
                        <form className="flex flex-col gap-2" onSubmit={(event) => {
                            event.preventDefault();
                            void change(prove);
                        }}>
                            <Label htmlFor="gtb-challenge">
                                {text("Prüftext aus der Siegel-Anmeldung", "Check text from the seal registration")}
                            </Label>
                            <div className="flex flex-wrap gap-2">
                                <Input id="gtb-challenge" className="max-w-sm" placeholder="gtb-siegel-shop-key-v1:…" autoComplete="off"
                                    value={challenge} onChange={(event) => setChallenge(event.target.value)} />
                                <Button type="submit" variant="outline" disabled={busy || !challenge.trim()}>
                                    {text("Schlüsselnachweis erzeugen", "Create key proof")}
                                </Button>
                            </div>
                            {proof && (
                                <div className="flex flex-col gap-2" aria-live="polite">
                                    <code className="rounded-md border p-3 text-xs break-all">{proof}</code>
                                    <Button type="button" variant="outline" className="self-start" onClick={() => copy(proof)}>
                                        <Copy />{text("Nachweis kopieren", "Copy proof")}
                                    </Button>
                                </div>
                            )}
                        </form>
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
