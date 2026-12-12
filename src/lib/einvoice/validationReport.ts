import { XMLParser } from "fast-xml-parser";

/**
 * Turns the XML reports of the KoSIT validator and of Mustang into one
 * readable result with German explanations. The reports come from our own
 * sidecar; they are parsed without entity processing all the same.
 */

export type Severity = "error" | "warning" | "info";

export interface Finding {
    severity: Severity;
    /** Rule id such as "BR-DE-15" when the message names one. */
    code?: string;
    /** Original validator message, without technical suffixes. */
    message: string;
    /** Short German explanation of the rule and how to fix it. */
    explanation?: string;
    /** Simplified location in the document. */
    location?: string;
}

/** gültig / mit Warnungen / ungültig / nicht geprüft */
export type ValidationStatus = "valid" | "warnings" | "invalid" | "unchecked";

export interface ValidatorResult {
    /** False when the validator could not be reached or failed. */
    available: boolean;
    /** False when the validator does not apply to this document. */
    applicable: boolean;
    status: ValidationStatus;
    /** e.g. the matched KoSIT scenario or the profile Mustang found. */
    detail?: string;
    findings: Finding[];
}

const parser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
    processEntities: false,
    isArray: (name) => ["error", "warning", "notice", "message", "validationStepResult"].includes(name),
});

const text = (value: unknown): string => {
    if (value === undefined || value === null) return "";
    if (typeof value === "object") return String((value as Record<string, unknown>)["#text"] ?? "");
    return String(value);
};

const decodeEntities = (value: string) =>
    value
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");

/** "[BR-DE-15] …" or "… [ID BR-DE-15] from /xslt/…)" → "BR-DE-15" */
export function ruleCode(message: string): string | undefined {
    const match = /\[(?:ID\s+)?((?:BR|PEPPOL|FX|XR|DE-R)[A-Z0-9-]*-[A-Za-z0-9-]+)\]/.exec(message);
    return match?.[1];
}

/** Remove Mustang's "[ID BR-…] from /xslt/….xslt)" suffix and tidy spaces. */
export function cleanMessage(message: string): string {
    return decodeEntities(message)
        .replace(/\s*\[ID [^\]]+\]\s*from\s+\S+\)?\s*$/i, "")
        .replace(/\s+/g, " ")
        .trim();
}

/** "/Q{urn:…}CrossIndustryInvoice[1]/*:Seller[namespace-uri()='…'][1]" → "/CrossIndustryInvoice/Seller" */
export function simplifyLocation(location: string | undefined): string | undefined {
    if (!location) return undefined;
    const simple = location
        .replace(/Q\{[^}]*\}/g, "")
        .replace(/\[namespace-uri\(\)='[^']*'\]/g, "")
        .replace(/\*:/g, "")
        .replace(/\b[a-z]{2,5}:(?=[A-Z])/g, "")
        .replace(/\[1\]/g, "");
    return simple.length > 200 ? `…${simple.slice(-200)}` : simple;
}

// ---------------------------------------------------------------------------
// German explanations
// ---------------------------------------------------------------------------

/** Explanations for rules that fail most often. Keys are rule ids. */
const RULES: Record<string, string> = {
    "BR-01": "Die Kennung der Spezifikation (BT-24) fehlt. Sie sagt, nach welchem Standard die Rechnung aufgebaut ist.",
    "BR-02": "Die Rechnungsnummer (BT-1) fehlt.",
    "BR-03": "Das Rechnungsdatum (BT-2) fehlt.",
    "BR-04": "Der Code für die Rechnungsart (BT-3) fehlt, zum Beispiel 380 für eine Rechnung.",
    "BR-05": "Die Währung der Rechnung (BT-5) fehlt, zum Beispiel EUR.",
    "BR-06": "Der Name des Verkäufers (BT-27) fehlt.",
    "BR-07": "Der Name des Käufers (BT-44) fehlt.",
    "BR-08": "Die Anschrift des Verkäufers (BG-5) fehlt.",
    "BR-09": "Das Land in der Anschrift des Verkäufers (BT-40) fehlt.",
    "BR-10": "Die Anschrift des Käufers (BG-8) fehlt.",
    "BR-11": "Das Land in der Anschrift des Käufers (BT-55) fehlt.",
    "BR-12": "Die Summe der Rechnungspositionen netto (BT-106) fehlt.",
    "BR-13": "Der Gesamtbetrag ohne Umsatzsteuer (BT-109) fehlt.",
    "BR-14": "Der Gesamtbetrag mit Umsatzsteuer (BT-112) fehlt.",
    "BR-15": "Der fällige Zahlbetrag (BT-115) fehlt.",
    "BR-16": "Die Rechnung enthält keine Rechnungsposition. Mindestens eine Position (BG-25) ist Pflicht.",
    "BR-CO-10": "Die Summe der Positionen (BT-106) stimmt nicht mit den Nettobeträgen der einzelnen Positionen überein.",
    "BR-CO-13": "Der Gesamtbetrag ohne Umsatzsteuer (BT-109) muss der Summe der Positionen minus Abschläge plus Zuschläge entsprechen.",
    "BR-CO-14": "Der Umsatzsteuer-Gesamtbetrag (BT-110) muss der Summe der Steuerbeträge aller Steuersätze entsprechen.",
    "BR-CO-15": "Der Gesamtbetrag mit Umsatzsteuer (BT-112) muss Nettobetrag (BT-109) plus Umsatzsteuer (BT-110) sein.",
    "BR-CO-16": "Der fällige Betrag (BT-115) muss Bruttobetrag minus Vorauszahlungen plus Rundungsbetrag sein.",
    "BR-CO-25": "Bei einem positiven Zahlbetrag muss ein Fälligkeitsdatum (BT-9) oder eine Zahlungsbedingung (BT-20) angegeben sein.",
    "BR-CO-26": "Der Verkäufer braucht mindestens eine Kennung: Verkäuferkennung (BT-29), Registernummer (BT-30) oder USt-IdNr. (BT-31).",
    "BR-S-08": "Für den Regelsteuersatz muss die Bemessungsgrundlage je Steuersatz zur Summe der Positionen mit diesem Steuersatz passen.",
    "BR-E-10": "Bei steuerbefreiten Umsätzen (Kategorie E) muss ein Befreiungsgrund angegeben sein.",
    "BR-DE-1": "Zahlungsanweisungen (BG-16) fehlen. Eine XRechnung braucht Angaben zur Zahlung, zum Beispiel die IBAN.",
    "BR-DE-2": "Die Kontaktdaten des Verkäufers (BG-6) fehlen. Eine XRechnung braucht Ansprechpartner, Telefon und E-Mail.",
    "BR-DE-3": "Der Ort in der Anschrift des Verkäufers (BT-37) fehlt.",
    "BR-DE-4": "Die Postleitzahl in der Anschrift des Verkäufers (BT-38) fehlt.",
    "BR-DE-5": "Der Name des Ansprechpartners beim Verkäufer (BT-41) fehlt.",
    "BR-DE-6": "Die Telefonnummer des Verkäufers (BT-42) fehlt.",
    "BR-DE-7": "Die E-Mail-Adresse des Verkäufers (BT-43) fehlt.",
    "BR-DE-8": "Der Ort in der Anschrift des Käufers (BT-52) fehlt.",
    "BR-DE-9": "Die Postleitzahl in der Anschrift des Käufers (BT-53) fehlt.",
    "BR-DE-15": "Die Käuferreferenz (BT-10) fehlt. Bei Rechnungen an Behörden steht hier die Leitweg-ID.",
    "BR-DE-16": "Der Verkäufer braucht eine USt-IdNr. (BT-31), eine Steuernummer (BT-32) oder einen Steuervertreter (BG-11).",
    "BR-DE-17": "Der Code für die Rechnungsart (BT-3) ist für XRechnung nicht zulässig. Erlaubt sind zum Beispiel 380 (Rechnung), 381 (Gutschrift) und 384 (Korrektur).",
    "BR-DE-18": "Die Skonto-Angaben in den Zahlungsbedingungen (BT-20) haben nicht das vorgeschriebene Format.",
    "BR-DE-21": "Die Kennung der Spezifikation (BT-24) entspricht nicht der XRechnung. Das ist nur dann ein Problem, wenn der Empfänger eine XRechnung verlangt.",
    "BR-DE-23-a": "Bei Zahlung per Überweisung müssen die Bankdaten für die Überweisung (BG-17) angegeben sein.",
    "BR-DE-26": "Eine Korrekturrechnung (Code 384) soll auf die ursprüngliche Rechnung verweisen (BG-3).",
};

/** Fallback explanation by rule family. */
function familyExplanation(code: string): string | undefined {
    if (code.startsWith("BR-DE-")) return "Regel der deutschen XRechnung (CIUS). Sie gilt zusätzlich zur europäischen Norm EN 16931.";
    if (code.startsWith("BR-DEX-")) return "Regel der XRechnung-Extension.";
    if (code.startsWith("BR-CO-")) return "Rechenregel oder Abhängigkeit der Norm EN 16931: Beträge oder Pflichtangaben passen nicht zueinander.";
    if (code.startsWith("BR-CL-")) return "Ein Code stammt nicht aus der vorgeschriebenen Codeliste, zum Beispiel für Einheit, Währung oder Land.";
    if (code.startsWith("BR-DEC-")) return "Ein Betrag hat mehr Nachkommastellen als erlaubt (meist höchstens 2).";
    if (/^BR-(S|Z|E|AE|IC|G|O|IG|IP|AF|AG|B)-/.test(code)) return "Regel zur Umsatzsteuer-Kategorie: Steuersatz, Steuerkennung oder Befreiungsgrund passen nicht zur gewählten Kategorie.";
    if (code.startsWith("PEPPOL-")) return "Regel aus dem Peppol-Netzwerk. Sie gilt zusätzlich zur Norm EN 16931.";
    if (code.startsWith("BR-")) return "Pflichtangabe oder Geschäftsregel der europäischen Norm EN 16931.";
    return undefined;
}

export function explainRule(code: string | undefined): string | undefined {
    if (!code) return undefined;
    return RULES[code] ?? familyExplanation(code);
}

const finding = (severity: Severity, rawMessage: string, location?: string, knownCode?: string): Finding => {
    const message = cleanMessage(rawMessage);
    const code = knownCode && knownCode !== "generic-error" ? knownCode : ruleCode(rawMessage);
    return { severity, code, message, explanation: explainRule(code), location: simplifyLocation(location) };
};

const statusFrom = (findings: Finding[], invalid: boolean): ValidationStatus => {
    if (invalid || findings.some((f) => f.severity === "error")) return "invalid";
    return findings.some((f) => f.severity === "warning") ? "warnings" : "valid";
};

// ---------------------------------------------------------------------------
// Mustang
// ---------------------------------------------------------------------------

type Node = Record<string, unknown>;
const asNode = (value: unknown): Node => (value && typeof value === "object" && !Array.isArray(value) ? (value as Node) : {});
const asList = (value: unknown): Node[] => (Array.isArray(value) ? (value as Node[]) : value ? [value as Node] : []);

function mustangMessages(container: Node): Finding[] {
    const sources = [container, asNode(container.messages)];
    const out: Finding[] = [];
    for (const source of sources) {
        for (const [tag, severity] of [["error", "error"], ["warning", "warning"], ["notice", "info"]] as const) {
            for (const entry of asList(source[tag])) {
                const body = typeof entry === "string" ? entry : text(entry);
                if (!body.trim()) continue;
                out.push(finding(severity, body, typeof entry === "object" ? (entry["@_location"] as string | undefined) : undefined));
            }
        }
    }
    return out;
}

export interface MustangReport extends ValidatorResult {
    /** PDF/A check result; undefined for plain XML uploads. */
    pdf?: { status: ValidationStatus; findings: Finding[] };
    /** Profile id Mustang read from the XML. */
    profile?: string;
}

export function parseMustangReport(xml: string): MustangReport {
    const root = asNode(asNode(parser.parse(xml)).validation);
    if (!Object.keys(root).length) throw new Error("not a Mustang report");
    const xmlPart = asNode(root.xml);
    const pdfPart = root.pdf === undefined ? undefined : asNode(root.pdf);
    const summary = (node: Node | undefined) => String(asNode(node?.summary)["@_status"] ?? "");

    const findings = [...mustangMessages(xmlPart), ...mustangMessages(root)];
    const pdfFindings = pdfPart ? mustangMessages(pdfPart) : [];
    const pdfInvalid = pdfPart ? summary(pdfPart) === "invalid" : false;
    if (pdfPart && pdfInvalid && pdfFindings.length === 0) {
        pdfFindings.push({ severity: "error", message: "Die Datei ist kein gültiges PDF/A-3.", explanation: "Eine ZUGFeRD-Rechnung muss ein PDF/A-3 mit eingebetteter XML-Datei sein." });
    }
    const invalid = summary(root) === "invalid" || summary(xmlPart) === "invalid" || pdfInvalid;
    const profile = text(asNode(xmlPart.info).profile) || undefined;
    return {
        available: true,
        applicable: true,
        status: statusFrom([...findings, ...pdfFindings], invalid),
        detail: profile,
        profile,
        findings,
        pdf: pdfPart ? { status: statusFrom(pdfFindings, pdfInvalid), findings: pdfFindings } : undefined,
    };
}

// ---------------------------------------------------------------------------
// KoSIT
// ---------------------------------------------------------------------------

export function parseKositReport(xml: string): ValidatorResult {
    const report = asNode(asNode(parser.parse(xml)).report);
    if (!Object.keys(report).length) throw new Error("not a KoSIT report");
    const scenario = text(asNode(asNode(report.scenarioMatched).scenario).name);
    const findings: Finding[] = [];
    // Step results sit inside scenarioMatched (or noScenarioMatched for unreadable files).
    const steps = [
        ...asList(report.validationStepResult),
        ...asList(asNode(report.scenarioMatched).validationStepResult),
        ...asList(asNode(report.noScenarioMatched).validationStepResult),
    ];
    for (const step of steps) {
        for (const message of asList(step.message)) {
            const level = String(message["@_level"] ?? "error");
            const severity: Severity = level === "warning" ? "warning" : level === "information" ? "info" : "error";
            findings.push(finding(severity, text(message), message["@_xpathLocation"] as string | undefined, message["@_code"] as string | undefined));
        }
    }
    if (!scenario) {
        // No scenario: the document is not an XRechnung this configuration knows.
        const unreadable = findings.some((f) => f.severity === "error");
        return {
            available: true,
            applicable: unreadable,
            status: unreadable ? "invalid" : "unchecked",
            detail: "Kein XRechnung-Prüfszenario passt zu diesem Dokument.",
            findings,
        };
    }
    const assessment = asNode(report.assessment);
    const rejected = "reject" in assessment || String(report["@_valid"]) === "false";
    return { available: true, applicable: true, status: statusFrom(findings, rejected), detail: scenario, findings };
}

/** Worst status of the validators that ran and apply. */
export function overallStatus(results: ValidatorResult[]): ValidationStatus {
    const relevant = results.filter((r) => r.available && r.applicable);
    if (relevant.length === 0) return "unchecked";
    if (relevant.some((r) => r.status === "invalid")) return "invalid";
    if (relevant.some((r) => r.status === "warnings")) return "warnings";
    return relevant.every((r) => r.status === "unchecked") ? "unchecked" : "valid";
}

export const STATUS_LABEL_DE: Record<ValidationStatus, string> = {
    valid: "gültig",
    warnings: "mit Warnungen",
    invalid: "ungültig",
    unchecked: "nicht geprüft",
};
