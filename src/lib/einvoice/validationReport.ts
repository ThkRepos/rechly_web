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

/** The same explanations in English, for the English dashboard. */
const RULES_EN: Record<string, string> = {
    "BR-01": "The specification identifier (BT-24) is missing. It states which standard the invoice follows.",
    "BR-02": "The invoice number (BT-1) is missing.",
    "BR-03": "The invoice date (BT-2) is missing.",
    "BR-04": "The invoice type code (BT-3) is missing, for example 380 for an invoice.",
    "BR-05": "The invoice currency (BT-5) is missing, for example EUR.",
    "BR-06": "The seller name (BT-27) is missing.",
    "BR-07": "The buyer name (BT-44) is missing.",
    "BR-08": "The seller postal address (BG-5) is missing.",
    "BR-09": "The country in the seller address (BT-40) is missing.",
    "BR-10": "The buyer postal address (BG-8) is missing.",
    "BR-11": "The country in the buyer address (BT-55) is missing.",
    "BR-12": "The sum of the invoice line net amounts (BT-106) is missing.",
    "BR-13": "The invoice total without VAT (BT-109) is missing.",
    "BR-14": "The invoice total with VAT (BT-112) is missing.",
    "BR-15": "The amount due for payment (BT-115) is missing.",
    "BR-16": "The invoice has no invoice line. At least one line (BG-25) is required.",
    "BR-CO-10": "The sum of the lines (BT-106) does not match the net amounts of the individual lines.",
    "BR-CO-13": "The invoice total without VAT (BT-109) must equal the sum of the lines minus allowances plus charges.",
    "BR-CO-14": "The total VAT amount (BT-110) must equal the sum of the VAT amounts of all VAT rates.",
    "BR-CO-15": "The invoice total with VAT (BT-112) must be the net total (BT-109) plus VAT (BT-110).",
    "BR-CO-16": "The amount due (BT-115) must be the gross total minus prepaid amounts plus the rounding amount.",
    "BR-CO-25": "With a positive amount due, a due date (BT-9) or payment terms (BT-20) must be given.",
    "BR-CO-26": "The seller needs at least one identifier: seller identifier (BT-29), registration number (BT-30) or VAT ID (BT-31).",
    "BR-S-08": "For the standard VAT rate, the taxable amount per rate must match the sum of the lines with that rate.",
    "BR-E-10": "For VAT-exempt supplies (category E), an exemption reason must be given.",
    "BR-DE-1": "Payment instructions (BG-16) are missing. An XRechnung needs payment details, for example the IBAN.",
    "BR-DE-2": "The seller contact (BG-6) is missing. An XRechnung needs a contact person, phone and e-mail.",
    "BR-DE-3": "The city in the seller address (BT-37) is missing.",
    "BR-DE-4": "The postcode in the seller address (BT-38) is missing.",
    "BR-DE-5": "The name of the seller contact (BT-41) is missing.",
    "BR-DE-6": "The seller phone number (BT-42) is missing.",
    "BR-DE-7": "The seller e-mail address (BT-43) is missing.",
    "BR-DE-8": "The city in the buyer address (BT-52) is missing.",
    "BR-DE-9": "The postcode in the buyer address (BT-53) is missing.",
    "BR-DE-15": "The buyer reference (BT-10) is missing. For invoices to public authorities it holds the Leitweg-ID.",
    "BR-DE-16": "The seller needs a VAT ID (BT-31), a tax number (BT-32) or a tax representative (BG-11).",
    "BR-DE-17": "The invoice type code (BT-3) is not allowed for XRechnung. Allowed are for example 380 (invoice), 381 (credit note) and 384 (corrected invoice).",
    "BR-DE-18": "The cash discount details in the payment terms (BT-20) do not have the required format.",
    "BR-DE-21": "The specification identifier (BT-24) is not the XRechnung one. This only matters if the recipient requires an XRechnung.",
    "BR-DE-23-a": "For payment by credit transfer, the credit transfer details (BG-17) must be given.",
    "BR-DE-26": "A corrected invoice (code 384) should refer to the original invoice (BG-3).",
};

/** Fallback explanation by rule family. */
function familyExplanation(code: string, language: "de" | "en"): string | undefined {
    const pick = (de: string, en: string) => (language === "en" ? en : de);
    if (code.startsWith("BR-DE-")) return pick("Regel der deutschen XRechnung (CIUS). Sie gilt zusätzlich zur europäischen Norm EN 16931.", "Rule of the German XRechnung (CIUS). It applies in addition to the European standard EN 16931.");
    if (code.startsWith("BR-DEX-")) return pick("Regel der XRechnung-Extension.", "Rule of the XRechnung extension.");
    if (code.startsWith("BR-CO-")) return pick("Rechenregel oder Abhängigkeit der Norm EN 16931: Beträge oder Pflichtangaben passen nicht zueinander.", "Calculation or dependency rule of EN 16931: amounts or required fields do not fit together.");
    if (code.startsWith("BR-CL-")) return pick("Ein Code stammt nicht aus der vorgeschriebenen Codeliste, zum Beispiel für Einheit, Währung oder Land.", "A code is not from the prescribed code list, for example for unit, currency or country.");
    if (code.startsWith("BR-DEC-")) return pick("Ein Betrag hat mehr Nachkommastellen als erlaubt (meist höchstens 2).", "An amount has more decimal places than allowed (usually at most 2).");
    if (/^BR-(S|Z|E|AE|IC|G|O|IG|IP|AF|AG|B)-/.test(code)) return pick("Regel zur Umsatzsteuer-Kategorie: Steuersatz, Steuerkennung oder Befreiungsgrund passen nicht zur gewählten Kategorie.", "VAT category rule: VAT rate, VAT identifier or exemption reason do not fit the chosen category.");
    if (code.startsWith("PEPPOL-")) return pick("Regel aus dem Peppol-Netzwerk. Sie gilt zusätzlich zur Norm EN 16931.", "Rule of the Peppol network. It applies in addition to EN 16931.");
    if (code.startsWith("BR-")) return pick("Pflichtangabe oder Geschäftsregel der europäischen Norm EN 16931.", "Required field or business rule of the European standard EN 16931.");
    return undefined;
}

export function explainRule(code: string | undefined, language: "de" | "en" = "de"): string | undefined {
    if (!code) return undefined;
    return (language === "en" ? RULES_EN : RULES)[code] ?? familyExplanation(code, language);
}

/**
 * Texts Rechly itself puts into a stored result. The German one is stored;
 * the English dashboard shows the English one (see localiseValidationText).
 */
export const VALIDATION_TEXT = {
    noScenario: { de: "Kein XRechnung-Prüfszenario passt zu diesem Dokument.", en: "No XRechnung test scenario matches this document." },
    notXRechnung: { de: "Das Dokument ist keine XRechnung. Die KoSIT-Prüfung gilt nur für XRechnung.", en: "The document is not an XRechnung. The KoSIT check applies to XRechnung only." },
    noEmbeddedXml: { de: "Keine eingebettete Rechnungs-XML gefunden.", en: "No embedded invoice XML found." },
    notPdfA: { de: "Die Datei ist kein gültiges PDF/A-3.", en: "The file is not a valid PDF/A-3." },
    notPdfAExplanation: { de: "Eine ZUGFeRD-Rechnung muss ein PDF/A-3 mit eingebetteter XML-Datei sein.", en: "A ZUGFeRD invoice must be a PDF/A-3 with an embedded XML file." },
} as const;

/** The English version of a text from VALIDATION_TEXT; any other text is returned as it is. */
export function localiseValidationText(value: string | undefined, language: "de" | "en"): string | undefined {
    if (!value || language === "de") return value;
    return Object.values(VALIDATION_TEXT).find((entry) => entry.de === value)?.en ?? value;
}

/** A finding as the dashboard shows it: our own explanation in the UI language, the tool's message as it came. */
export function localiseFinding(finding: Finding, language: "de" | "en"): Finding {
    if (language === "de") return finding;
    return {
        ...finding,
        message: localiseValidationText(finding.message, language) ?? finding.message,
        explanation: explainRule(finding.code, language) ?? localiseValidationText(finding.explanation, language),
    };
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
        pdfFindings.push({ severity: "error", message: VALIDATION_TEXT.notPdfA.de, explanation: VALIDATION_TEXT.notPdfAExplanation.de });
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
            detail: VALIDATION_TEXT.noScenario.de,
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
