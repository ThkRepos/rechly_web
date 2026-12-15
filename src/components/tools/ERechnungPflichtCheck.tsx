"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Inbox, Info, ShieldCheck } from "lucide-react";
import DecimalInput from "@/components/DecimalInput";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import {
    E_INVOICE_TURNOVER_LIMIT_EUR,
    LEGACY_SUPPLY_GRACE_UNTIL,
    SMALL_AMOUNT_INVOICE_LIMIT_EUR,
    evaluateEInvoiceDuty,
    type CustomerMix,
} from "@/lib/tools/eRechnungPflicht";

const formatDate = (iso: string) => iso.split("-").reverse().join(".");
const formatEUR = (value: number) =>
    value.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

const CUSTOMER_OPTIONS: Array<{ value: CustomerMix; label: string; hint: string }> = [
    { value: "b2b", label: "Nur Geschäftskunden (B2B)", hint: "Unternehmen, Selbstständige, Vereine als Unternehmer" },
    { value: "both", label: "Geschäfts- und Privatkunden", hint: "Für B2B-Rechnungen gilt die Pflicht, für Privatkunden nicht" },
    { value: "b2c", label: "Nur Privatkunden (B2C)", hint: "Endverbraucher ohne Unternehmen" },
];

/**
 * E-Rechnungspflicht check. Everything is computed in the browser from the
 * three inputs; nothing is sent or stored.
 */
export default function ERechnungPflichtCheck() {
    const [turnover, setTurnover] = useState<number>(120_000);
    const [isSmallBusiness, setIsSmallBusiness] = useState(false);
    const [customers, setCustomers] = useState<CustomerMix>("b2b");

    const result = useMemo(
        () => evaluateEInvoiceDuty({ turnover2026: turnover, isSmallBusiness, customers }),
        [turnover, isSmallBusiness, customers],
    );

    const issue = (() => {
        if (result.issueDuty === "exempt_small_business") {
            return {
                tone: "green" as const,
                badge: "Keine Ausstellungspflicht",
                title: "Als Kleinunternehmer müssen Sie keine E-Rechnungen ausstellen",
                text: "Rechnungen von Kleinunternehmern dürfen immer als sonstige Rechnung (Papier oder PDF) übermittelt werden (§ 34a Satz 4 UStDV). Sie dürfen freiwillig E-Rechnungen ausstellen.",
            };
        }
        if (result.issueDuty === "not_applicable_b2c") {
            return {
                tone: "green" as const,
                badge: "Keine Ausstellungspflicht",
                title: "Für Rechnungen an Privatkunden gilt die Pflicht nicht",
                text: "Die E-Rechnungspflicht betrifft nur Leistungen zwischen Unternehmern, die beide im Inland ansässig sind (§ 14 Abs. 2 Satz 2 Nr. 1 UStG). Sobald Sie auch Geschäftskunden beliefern, gilt sie für diese Rechnungen.",
            };
        }
        return {
            tone: "blue" as const,
            badge: `Pflicht ab ${formatDate(result.issueFrom!)}`,
            title: `Sie müssen ab dem ${formatDate(result.issueFrom!)} E-Rechnungen ausstellen`,
            text: result.aboveTurnoverLimit
                ? `Ihr Gesamtumsatz 2026 liegt über ${formatEUR(E_INVOICE_TURNOVER_LIMIT_EUR)}. Die Übergangsregel endet für Sie am 31.12.2026 (§ 27 Abs. 38 Satz 1 Nr. 1 UStG).`
                : `Ihr Gesamtumsatz 2026 liegt nicht über ${formatEUR(E_INVOICE_TURNOVER_LIMIT_EUR)}. Sie dürfen 2027 noch Papier- oder PDF-Rechnungen ausstellen, PDF nur mit Zustimmung des Empfängers (§ 27 Abs. 38 Satz 1 Nr. 2 UStG).`,
        };
    })();

    const palette =
        issue.tone === "green"
            ? { border: "#86efac", background: "#f0fdf4", badge: "bg-green-600 text-white hover:bg-green-600" }
            : { border: "#bfdbfe", background: "#eff6ff", badge: "bg-blue-600 text-white hover:bg-blue-600" };

    return (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 24 }}>
            <div
                style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    padding: "14px 18px",
                    borderRadius: 10,
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    fontSize: 14,
                    color: "#334155",
                }}
            >
                <ShieldCheck style={{ width: 20, height: 20, color: "#2855d9", flexShrink: 0 }} />
                <span>
                    Die Prüfung läuft nur in Ihrem Browser. Ihre Angaben werden nicht übertragen und nicht gespeichert.
                </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: 20 }}>
                <div>
                    <Label htmlFor="erp-turnover" style={{ fontWeight: 700, marginBottom: 6, display: "block" }}>
                        Gesamtumsatz 2026 (netto)
                    </Label>
                    <DecimalInput
                        id="erp-turnover"
                        min={0}
                        max={1_000_000_000}
                        step={1000}
                        value={turnover}
                        onChange={(value) => setTurnover(value || 0)}
                        style={{ width: "100%" }}
                        addonAfter="€"
                    />
                    <p style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                        Maßgeblich ist der Gesamtumsatz nach § 19 Abs. 2 UStG. Grenze: {formatEUR(E_INVOICE_TURNOVER_LIMIT_EUR)}.
                    </p>
                </div>

                <div>
                    <span style={{ fontWeight: 700, fontSize: 14, marginBottom: 6, display: "block" }} id="erp-ku-label">
                        Kleinunternehmer nach § 19 UStG?
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 36 }}>
                        <Switch
                            id="erp-ku"
                            aria-labelledby="erp-ku-label"
                            checked={isSmallBusiness}
                            onCheckedChange={setIsSmallBusiness}
                        />
                        <Label htmlFor="erp-ku">{isSmallBusiness ? "Ja, ich nutze die Kleinunternehmerregelung" : "Nein, ich weise Umsatzsteuer aus"}</Label>
                    </div>
                </div>
            </div>

            <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                <legend style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>An wen stellen Sie Rechnungen?</legend>
                <RadioGroup
                    value={customers}
                    onValueChange={(value) => setCustomers(value as CustomerMix)}
                    style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 10 }}
                >
                    {CUSTOMER_OPTIONS.map((option) => (
                        <label
                            key={option.value}
                            htmlFor={`erp-customers-${option.value}`}
                            style={{
                                display: "flex",
                                gap: 10,
                                padding: "12px 14px",
                                borderRadius: 10,
                                cursor: "pointer",
                                border: customers === option.value ? "1px solid #2855d9" : "1px solid #e2e8f0",
                                background: customers === option.value ? "#eef3fd" : "#fff",
                            }}
                        >
                            <RadioGroupItem id={`erp-customers-${option.value}`} value={option.value} style={{ marginTop: 2 }} />
                            <span>
                                <span style={{ display: "block", fontWeight: 600, fontSize: 14 }}>{option.label}</span>
                                <span style={{ display: "block", fontSize: 12, color: "#64748b" }}>{option.hint}</span>
                            </span>
                        </label>
                    ))}
                </RadioGroup>
            </fieldset>

            <div aria-live="polite" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
                <Card style={{ borderRadius: 12, border: `1px solid ${palette.border}`, background: palette.background }}>
                    <CardContent>
                        <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                            <CalendarCheck style={{ width: 22, height: 22, flexShrink: 0, marginTop: 2 }} />
                            <div>
                                <Badge className={`${palette.badge} max-w-full whitespace-normal text-left`} style={{ fontSize: 13, padding: "4px 10px", fontWeight: 700 }}>
                                    E-Rechnungen ausstellen: {issue.badge}
                                </Badge>
                                <h2 style={{ fontSize: 20, fontWeight: 700, color: "#0f172a", margin: "12px 0 6px" }}>{issue.title}</h2>
                                <p style={{ fontSize: 14, color: "#334155", lineHeight: 1.6, margin: 0 }}>{issue.text}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card style={{ borderRadius: 12, border: "1px solid #e2e8f0" }}>
                    <CardContent>
                        <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                            <Inbox style={{ width: 22, height: 22, flexShrink: 0, marginTop: 2, color: "#2855d9" }} />
                            <div>
                                <Badge className="max-w-full whitespace-normal bg-slate-800 text-left text-white hover:bg-slate-800" style={{ fontSize: 13, padding: "4px 10px", fontWeight: 700 }}>
                                    E-Rechnungen empfangen: Pflicht seit {formatDate(result.receiveSince)}
                                </Badge>
                                <p style={{ fontSize: 14, color: "#334155", lineHeight: 1.6, margin: "10px 0 0" }}>
                                    Jedes inländische Unternehmen muss seit dem {formatDate(result.receiveSince)} E-Rechnungen
                                    empfangen können. Das gilt auch für Kleinunternehmer, Nebenerwerb und Vereine, soweit sie
                                    Unternehmer sind. Ein E-Mail-Postfach genügt für den Empfang.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card style={{ borderRadius: 12, border: "1px solid #e2e8f0" }}>
                    <CardHeader>
                        <CardTitle style={{ fontSize: 16 }}>Ausnahmen von der Ausstellungspflicht</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul style={{ display: "grid", gap: 8, margin: 0, padding: 0, listStyle: "none", fontSize: 14, color: "#334155" }}>
                            {[
                                `Kleinbetragsrechnungen bis ${SMALL_AMOUNT_INVOICE_LIMIT_EUR} € brutto (§ 33 UStDV)`,
                                "Rechnungen an Privatkunden (B2C) und an Empfänger im Ausland",
                                "Rechnungen von Kleinunternehmern (§ 34a UStDV)",
                                "Fahrausweise (§ 34 UStDV)",
                                "Umsätze, die nach § 4 Nr. 8 bis 29 UStG steuerfrei sind",
                            ].map((item) => (
                                <li key={item} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                                    <CheckCircle2 style={{ width: 16, height: 16, color: "#16a34a", flexShrink: 0, marginTop: 3 }} />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <p style={{ display: "flex", gap: 8, fontSize: 13, color: "#475569", lineHeight: 1.6, margin: "14px 0 0" }}>
                            <Info style={{ width: 16, height: 16, flexShrink: 0, marginTop: 3 }} />
                            <span>
                                Hinweis (Stand Dezember 2026): Für Leistungen aus 2025 und 2026 soll eine sonstige Rechnung
                                nach einer Mitteilung der Finanzverwaltung vom 03.12.2026 noch bis zum{" "}
                                {formatDate(LEGACY_SUPPLY_GRACE_UNTIL)} zulässig sein. Bitte prüfen Sie das in den FAQ des
                                Bundesfinanzministeriums, bevor Sie sich darauf verlassen.
                            </span>
                        </p>
                    </CardContent>
                </Card>
            </div>

            <p style={{ fontSize: 12, color: "#64748b", lineHeight: 1.6, margin: 0 }}>
                Allgemeine Information nach dem Gesetzesstand vom 12.12.2026, keine Steuer- oder Rechtsberatung. Die
                Quellen stehen im Abschnitt unter dem Rechner. Eine E-Rechnung prüfen Sie mit dem{" "}
                <Link href="/tools/e-rechnung-validator" style={{ color: "#2855d9", fontWeight: 600 }}>
                    E-Rechnung Validator
                </Link>
                , ansehen können Sie sie im{" "}
                <Link href="/tools/e-rechnung-viewer" style={{ color: "#2855d9", fontWeight: 600 }}>
                    E-Rechnung Viewer
                </Link>
                .
            </p>
        </div>
    );
}
