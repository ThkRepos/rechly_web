"use client";

import React, { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, FileCheck2, Info, Loader2, ShieldCheck, Upload, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EINVOICE_MAX_BYTES, type EInvoiceFormat } from "@/lib/einvoice/intake";
import type { Finding, ValidationStatus, ValidatorResult } from "@/lib/einvoice/validationReport";

interface Result {
    status: ValidationStatus;
    file: { kind: "pdf" | "xml"; sizeBytes: number; sha256: string };
    format: EInvoiceFormat | null;
    hasInvoiceData: boolean;
    kosit: ValidatorResult;
    mustang: ValidatorResult & { pdf?: { status: ValidationStatus; findings: Finding[] } };
    checkedAt: string;
}

const STATUS: Record<ValidationStatus, { label: string; text: string; border: string; background: string; color: string }> = {
    valid: { label: "Gültig", text: "Die Prüfung hat keine Fehler gefunden.", border: "#86efac", background: "#f0fdf4", color: "#15803d" },
    warnings: { label: "Gültig mit Warnungen", text: "Es gibt keine Fehler, aber Hinweise, die Sie prüfen sollten.", border: "#fcd34d", background: "#fffbeb", color: "#b45309" },
    invalid: { label: "Ungültig", text: "Die Prüfung hat Fehler gefunden. Die Liste unten erklärt jeden Fehler.", border: "#fca5a5", background: "#fef2f2", color: "#b91c1c" },
    unchecked: { label: "Nicht geprüft", text: "Für diese Datei konnte keine Prüfung ausgeführt werden.", border: "#cbd5e1", background: "#f8fafc", color: "#475569" },
};

const SEVERITY: Record<Finding["severity"], { label: string; className: string }> = {
    error: { label: "Fehler", className: "bg-red-600 text-white hover:bg-red-600" },
    warning: { label: "Warnung", className: "bg-amber-500 text-white hover:bg-amber-500" },
    info: { label: "Hinweis", className: "bg-slate-500 text-white hover:bg-slate-500" },
};

const formatSize = (bytes: number) =>
    bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;

function StatusIcon({ status }: { status: ValidationStatus }) {
    const style = { width: 26, height: 26, flexShrink: 0, color: STATUS[status].color };
    if (status === "valid") return <CheckCircle2 style={style} />;
    if (status === "invalid") return <XCircle style={style} />;
    if (status === "warnings") return <AlertTriangle style={style} />;
    return <Info style={style} />;
}

function Findings({ findings }: { findings: Finding[] }) {
    if (findings.length === 0) return <p style={{ fontSize: 14, color: "#475569", margin: 0 }}>Keine Meldungen.</p>;
    return (
        <ul style={{ display: "grid", gap: 12, margin: 0, padding: 0, listStyle: "none" }}>
            {findings.map((item, index) => (
                <li key={index} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: "12px 14px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 6 }}>
                        <Badge className={SEVERITY[item.severity].className}>{SEVERITY[item.severity].label}</Badge>
                        {item.code && <code style={{ fontSize: 13, fontWeight: 700 }}>{item.code}</code>}
                    </div>
                    {item.explanation && <p style={{ fontSize: 14, color: "#0f172a", margin: "0 0 6px", lineHeight: 1.55 }}>{item.explanation}</p>}
                    <p style={{ fontSize: 13, color: "#475569", margin: 0, lineHeight: 1.5 }}>
                        <span style={{ fontWeight: 600 }}>Meldung des Prüfwerkzeugs: </span>
                        {item.message}
                    </p>
                    {item.location && (
                        <p style={{ fontSize: 12, color: "#64748b", margin: "6px 0 0", wordBreak: "break-all" }}>
                            <span style={{ fontWeight: 600 }}>Stelle: </span>
                            <code>{item.location}</code>
                        </p>
                    )}
                </li>
            ))}
        </ul>
    );
}

function ValidatorCard({ title, description, result }: { title: string; description: string; result: ValidatorResult }) {
    const state = !result.available
        ? { label: "Nicht erreichbar", className: "bg-slate-500 text-white hover:bg-slate-500" }
        : !result.applicable
          ? { label: "Nicht anwendbar", className: "bg-slate-500 text-white hover:bg-slate-500" }
          : result.status === "invalid"
            ? { label: "Fehler gefunden", className: "bg-red-600 text-white hover:bg-red-600" }
            : result.status === "warnings"
              ? { label: "Warnungen", className: "bg-amber-500 text-white hover:bg-amber-500" }
              : { label: "Bestanden", className: "bg-green-600 text-white hover:bg-green-600" };
    return (
        <Card style={{ borderRadius: 12, border: "1px solid #e2e8f0" }}>
            <CardHeader>
                <CardTitle style={{ fontSize: 16, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                    {title}
                    <Badge className={state.className}>{state.label}</Badge>
                </CardTitle>
                <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>{description}</p>
            </CardHeader>
            <CardContent style={{ display: "grid", gap: 12 }}>
                {result.detail && <p style={{ fontSize: 13, color: "#475569", margin: 0 }}>{result.detail}</p>}
                {!result.available ? (
                    <p style={{ fontSize: 14, color: "#475569", margin: 0 }}>Dieses Prüfwerkzeug war gerade nicht erreichbar. Bitte später erneut versuchen.</p>
                ) : result.applicable ? (
                    <Findings findings={result.findings} />
                ) : null}
            </CardContent>
        </Card>
    );
}

/**
 * Public XRechnung / ZUGFeRD validator. The file is sent to the Rechly
 * server, checked in memory with the KoSIT validator and Mustang, and not
 * stored.
 */
export default function ERechnungValidator() {
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [fileName, setFileName] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<Result | null>(null);

    const validate = useCallback(async (file: File) => {
        setError(null);
        setResult(null);
        setFileName(file.name);
        if (file.size > EINVOICE_MAX_BYTES) {
            setError("Die Datei ist zu groß (maximal 10 MB).");
            return;
        }
        setBusy(true);
        try {
            const body = new FormData();
            body.append("file", file);
            const response = await fetch("/api/public/validate-einvoice", { method: "POST", body });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setError(typeof data.message === "string" ? data.message : "Die Prüfung ist fehlgeschlagen. Bitte später erneut versuchen.");
                return;
            }
            setResult(data as Result);
        } catch {
            setError("Der Prüfdienst ist nicht erreichbar. Bitte prüfen Sie Ihre Verbindung und versuchen Sie es erneut.");
        } finally {
            setBusy(false);
        }
    }, []);

    const status = result ? STATUS[result.status] : null;
    const pdfCheck = result?.mustang.pdf;

    return (
        <div style={{ display: "grid", gap: 20 }}>
            <div
                style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "flex-start",
                    padding: "14px 18px",
                    borderRadius: 10,
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    fontSize: 14,
                    color: "#334155",
                    lineHeight: 1.55,
                }}
            >
                <ShieldCheck style={{ width: 20, height: 20, color: "#2855d9", flexShrink: 0, marginTop: 2 }} />
                <span>
                    Ihre Datei wird zur Prüfung an den Rechly-Server übertragen, dort nur im Arbeitsspeicher geprüft und
                    <strong> nicht gespeichert</strong>. Ein Konto brauchen Sie nicht.
                </span>
            </div>

            <div
                role="button"
                tabIndex={0}
                aria-label="E-Rechnung zur Prüfung auswählen: XML- oder PDF-Datei"
                onClick={() => input.current?.click()}
                onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        input.current?.click();
                    }
                }}
                onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    const file = event.dataTransfer.files?.[0];
                    if (file) void validate(file);
                }}
                style={{
                    border: `2px dashed ${dragging ? "#2855d9" : "#cbd5e1"}`,
                    background: dragging ? "#eef3fd" : "#fff",
                    borderRadius: 14,
                    padding: "36px 20px",
                    textAlign: "center",
                    cursor: "pointer",
                }}
            >
                <Upload style={{ width: 30, height: 30, color: "#2855d9", margin: "0 auto 10px" }} />
                <p style={{ fontSize: 16, fontWeight: 700, margin: "0 0 4px", color: "#0f172a" }}>
                    XRechnung (XML) oder ZUGFeRD-PDF hierher ziehen
                </p>
                <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 14px" }}>oder Datei auswählen · XML oder PDF · maximal 10 MB</p>
                <Button type="button" disabled={busy} style={{ background: "#2855d9" }}>
                    {busy ? <Loader2 className="animate-spin" /> : <FileCheck2 />}
                    {busy ? "Wird geprüft …" : "Datei auswählen"}
                </Button>
                <input
                    ref={input}
                    type="file"
                    accept=".xml,.pdf,application/xml,text/xml,application/pdf"
                    hidden
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void validate(file);
                    }}
                />
            </div>

            <div aria-live="polite" style={{ display: "grid", gap: 16 }}>
                {busy && (
                    <p style={{ fontSize: 14, color: "#475569", margin: 0 }}>
                        {fileName ? `„${fileName}“ wird geprüft.` : "Die Datei wird geprüft."} Das dauert meist wenige Sekunden.
                    </p>
                )}

                {error && (
                    <Alert variant="destructive">
                        <AlertTriangle />
                        <AlertTitle>Prüfung nicht möglich</AlertTitle>
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}

                {result && status && (
                    <>
                        <Card style={{ borderRadius: 12, border: `1px solid ${status.border}`, background: status.background }}>
                            <CardContent>
                                <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
                                    <StatusIcon status={result.status} />
                                    <div style={{ minWidth: 0 }}>
                                        <h2 style={{ fontSize: 22, fontWeight: 800, margin: "0 0 4px", color: status.color }}>{status.label}</h2>
                                        <p style={{ fontSize: 14, color: "#334155", margin: "0 0 12px" }}>{status.text}</p>
                                        <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", fontSize: 13, color: "#334155", margin: 0 }}>
                                            <dt style={{ fontWeight: 600 }}>Datei</dt>
                                            <dd style={{ margin: 0, wordBreak: "break-all" }}>
                                                {fileName} ({result.file.kind === "pdf" ? "PDF" : "XML"}, {formatSize(result.file.sizeBytes)})
                                            </dd>
                                            <dt style={{ fontWeight: 600 }}>Format</dt>
                                            <dd style={{ margin: 0 }}>{result.format ? result.format.label : "Keine Rechnungsdaten erkannt"}</dd>
                                            <dt style={{ fontWeight: 600 }}>SHA-256</dt>
                                            <dd style={{ margin: 0, wordBreak: "break-all" }}>
                                                <code>{result.file.sha256}</code>
                                            </dd>
                                        </dl>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {!result.hasInvoiceData && (
                            <Alert>
                                <Info />
                                <AlertTitle>Keine E-Rechnung</AlertTitle>
                                <AlertDescription>
                                    In dieser PDF-Datei wurde keine eingebettete Rechnungs-XML gefunden. Eine einfache PDF-Datei ist
                                    keine E-Rechnung im Sinne des § 14 UStG.
                                </AlertDescription>
                            </Alert>
                        )}
                        {result.format && !result.format.isEInvoice && (
                            <Alert>
                                <Info />
                                <AlertTitle>Dieses Profil gilt nicht als E-Rechnung</AlertTitle>
                                <AlertDescription>
                                    Die Profile MINIMUM und BASIC WL sowie ZUGFeRD 1.0 enthalten nicht alle Pflichtangaben der Norm EN 16931.
                                    Als E-Rechnung zählen ZUGFeRD ab Version 2.0.1 in den Profilen BASIC, EN 16931 (COMFORT), EXTENDED und XRECHNUNG.
                                </AlertDescription>
                            </Alert>
                        )}

                        <ValidatorCard
                            title="KoSIT-Validator (XRechnung)"
                            description="Prüft XRechnung gegen XML-Schema, EN 16931 und die deutschen XRechnung-Regeln."
                            result={result.kosit}
                        />
                        <ValidatorCard
                            title="Mustang (ZUGFeRD / EN 16931)"
                            description="Prüft die Rechnungsdaten gegen EN 16931 und bei PDF-Dateien die eingebettete XML."
                            result={result.mustang}
                        />
                        {pdfCheck && (
                            <ValidatorCard
                                title="PDF/A-3-Prüfung"
                                description="Eine ZUGFeRD-Rechnung muss ein PDF/A-3 mit den passenden Metadaten sein."
                                result={{ available: true, applicable: true, status: pdfCheck.status, findings: pdfCheck.findings }}
                            />
                        )}
                    </>
                )}
            </div>

            <p style={{ fontSize: 12, color: "#64748b", lineHeight: 1.6, margin: 0 }}>
                Technische Prüfung mit dem KoSIT-Validator und Mustang. Sie sagt nichts über die inhaltliche Richtigkeit, die
                steuerliche Behandlung oder besondere Anforderungen des Empfängers. Keine Steuer- oder Rechtsberatung. Zum
                Ansehen einer E-Rechnung nutzen Sie den{" "}
                <Link href="/tools/e-rechnung-viewer" style={{ color: "#2855d9", fontWeight: 600 }}>
                    E-Rechnung Viewer
                </Link>
                ; ob Sie E-Rechnungen ausstellen müssen, zeigt der{" "}
                <Link href="/tools/e-rechnungspflicht-check" style={{ color: "#2855d9", fontWeight: 600 }}>
                    E-Rechnungspflicht-Check
                </Link>
                .
            </p>
        </div>
    );
}
