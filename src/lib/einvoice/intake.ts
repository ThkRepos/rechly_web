/**
 * Safe intake of uploaded e-invoice files, shared by the public validator
 * and the inbox. The file type is decided from the bytes (never from the
 * file name or the browser's MIME type), XML with a DTD is refused before
 * any parser sees it, and sizes are capped.
 */

/** Largest accepted upload (same cap as other uploads in Rechly). */
export const EINVOICE_MAX_BYTES = 10 * 1024 * 1024;

export type SniffedKind = "pdf" | "xml" | "unknown";

/** Root elements of the invoice syntaxes Rechly understands. */
const INVOICE_ROOTS = ["CrossIndustryInvoice", "CrossIndustryDocument", "Invoice", "CreditNote"] as const;
export type InvoiceRoot = (typeof INVOICE_ROOTS)[number];

export class EInvoiceIntakeError extends Error {
    constructor(
        readonly code: "empty" | "too_large" | "unsupported_type" | "dtd_not_allowed" | "not_an_invoice" | "bad_encoding",
        message: string,
        readonly status: number,
    ) {
        super(message);
        this.name = "EInvoiceIntakeError";
    }
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);

/** Decode XML bytes: UTF-8 (with or without BOM) or UTF-16 with BOM. */
export function decodeXmlBytes(bytes: Uint8Array): string {
    try {
        if (startsWith(bytes, [0xff, 0xfe])) return new TextDecoder("utf-16le", { fatal: true }).decode(bytes.subarray(2));
        if (startsWith(bytes, [0xfe, 0xff])) return new TextDecoder("utf-16be", { fatal: true }).decode(bytes.subarray(2));
        const body = startsWith(bytes, [0xef, 0xbb, 0xbf]) ? bytes.subarray(3) : bytes;
        return new TextDecoder("utf-8", { fatal: true }).decode(body);
    } catch {
        throw new EInvoiceIntakeError("bad_encoding", "Die XML-Datei ist nicht gültig kodiert (erwartet: UTF-8).", 422);
    }
}

/** Decide the file type from its first bytes. */
export function sniffKind(bytes: Uint8Array): SniffedKind {
    if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
    // XML: optional BOM and whitespace, then "<".
    let text: string;
    try {
        text = decodeXmlBytes(bytes.subarray(0, 512));
    } catch {
        // A multi-byte character may be cut at byte 512; retry on a shorter prefix.
        try {
            text = decodeXmlBytes(bytes.subarray(0, 64));
        } catch {
            return "unknown";
        }
    }
    return /^\s*<(\?xml|[A-Za-z_])/.test(text) ? "xml" : "unknown";
}

/**
 * True when the XML declares a DTD or entity. Such files are refused:
 * e-invoices never need a DTD, and DTDs are the vehicle for XXE and
 * entity-expansion attacks.
 */
export function hasDtd(xml: string): boolean {
    return /<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml);
}

/** Local name of the root element, or null. Comments and PIs are skipped. */
export function rootElementName(xml: string): string | null {
    const withoutProlog = xml.replace(/^﻿?\s*(<\?[\s\S]*?\?>\s*|<!--[\s\S]*?-->\s*)*/, "");
    const match = /^<(?:[A-Za-z_][\w.-]*:)?([A-Za-z_][\w.-]*)/.exec(withoutProlog);
    return match ? match[1] : null;
}

export interface CheckedXml {
    xml: string;
    root: InvoiceRoot;
}

/** Decode, refuse DTDs and require an invoice root element. */
export function checkInvoiceXml(bytes: Uint8Array): CheckedXml {
    const xml = decodeXmlBytes(bytes);
    if (hasDtd(xml)) {
        throw new EInvoiceIntakeError("dtd_not_allowed", "XML-Dateien mit DOCTYPE oder ENTITY-Deklaration werden aus Sicherheitsgründen nicht verarbeitet.", 422);
    }
    const root = rootElementName(xml);
    if (!root || !(INVOICE_ROOTS as readonly string[]).includes(root)) {
        throw new EInvoiceIntakeError("not_an_invoice", "Die XML-Datei ist keine E-Rechnung (erwartet: CrossIndustryInvoice, Invoice oder CreditNote).", 422);
    }
    return { xml, root: root as InvoiceRoot };
}

/** Size and type gate for an upload. Returns the sniffed kind. */
export function checkUpload(bytes: Uint8Array, maxBytes: number = EINVOICE_MAX_BYTES): "pdf" | "xml" {
    if (bytes.length === 0) throw new EInvoiceIntakeError("empty", "Die Datei ist leer.", 400);
    if (bytes.length > maxBytes) {
        throw new EInvoiceIntakeError("too_large", `Die Datei ist zu groß (maximal ${Math.round(maxBytes / (1024 * 1024))} MB).`, 413);
    }
    const kind = sniffKind(bytes);
    if (kind === "unknown") {
        throw new EInvoiceIntakeError("unsupported_type", "Dieser Dateityp wird nicht unterstützt. Bitte eine XML- oder PDF-Datei hochladen.", 415);
    }
    return kind;
}

// ---------------------------------------------------------------------------
// Format and profile detection
// ---------------------------------------------------------------------------

export type EInvoiceSyntax = "CII" | "UBL";

export interface EInvoiceFormat {
    syntax: EInvoiceSyntax;
    /** "Invoice" or "CreditNote" for UBL; CII has one document type element. */
    documentType: "Invoice" | "CreditNote";
    /** Specification identifier (BT-24) as written in the file. */
    specificationId: string | null;
    /** Human-readable name, e.g. "XRechnung 3.0 (CII)". */
    label: string;
    profile: "xrechnung" | "en16931" | "extended" | "basic" | "basic_wl" | "minimum" | "peppol" | "zugferd1" | "unknown";
    /**
     * False for profiles that are not e-invoices under § 14 UStG: ZUGFeRD
     * MINIMUM and BASIC WL carry no line items, ZUGFeRD 1.0 predates
     * EN 16931 (accepted are ZUGFeRD from 2.0.1 without these profiles).
     */
    isEInvoice: boolean;
}

const tagText = (xml: string, localName: string, within?: string): string | null => {
    const scope = within
        ? new RegExp(`<(?:[\\w.-]+:)?${within}[\\s>][\\s\\S]*?</(?:[\\w.-]+:)?${within}>`).exec(xml)?.[0] ?? ""
        : xml;
    const match = new RegExp(`<(?:[\\w.-]+:)?${localName}(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</(?:[\\w.-]+:)?${localName}>`).exec(scope);
    return match ? match[1] : null;
};

/**
 * The EN 16931 (COMFORT) profile written with the profile name at the end,
 * as early Factur-X 1.0 and ZUGFeRD 2.0 files do, for example
 * "urn:cen.eu:en16931:2017:compliant:factur-x.eu:1p0:en16931".
 */
const EN16931_PROFILE_VARIANT = /^urn:cen\.eu:en16931:2017[#:]compliant[#:](?:urn:)?(?:factur-x\.eu|zugferd\.de):\d+p\d+:(?:en16931|comfort)$/;

/** Detect syntax and profile of a checked invoice XML. */
export function detectFormat({ xml, root }: CheckedXml): EInvoiceFormat {
    const syntax: EInvoiceSyntax = root === "Invoice" || root === "CreditNote" ? "UBL" : "CII";
    const documentType = root === "CreditNote" ? "CreditNote" : "Invoice";
    const specificationId =
        syntax === "UBL" ? tagText(xml, "CustomizationID") : tagText(xml, "ID", "GuidelineSpecifiedDocumentContextParameter");
    const id = (specificationId ?? "").toLowerCase();
    const suffix = ` (${syntax}${syntax === "UBL" && documentType === "CreditNote" ? " CreditNote" : ""})`;

    let profile: EInvoiceFormat["profile"] = "unknown";
    let label = "Unbekanntes Profil";
    let isEInvoice = false;
    if (root === "CrossIndustryDocument" || id.includes("urn:ferd:crossindustrydocument")) {
        profile = "zugferd1";
        label = "ZUGFeRD 1.0";
    } else if (id.includes("xrechnung")) {
        profile = "xrechnung";
        const version = /xrechnung_(\d+\.\d+)/.exec(id)?.[1];
        label = `XRechnung${version ? ` ${version}` : ""}`;
        isEInvoice = true;
    } else if (id.includes("peppol.eu") && id.includes("billing")) {
        profile = "peppol";
        label = "Peppol BIS Billing 3.0";
        isEInvoice = true;
    } else if (id.includes(":extended")) {
        profile = "extended";
        label = "ZUGFeRD / Factur-X EXTENDED";
        isEInvoice = true;
    } else if (id.includes(":basicwl")) {
        profile = "basic_wl";
        label = "ZUGFeRD / Factur-X BASIC WL";
    } else if (id.includes(":minimum")) {
        profile = "minimum";
        label = "ZUGFeRD / Factur-X MINIMUM";
    } else if (id.includes(":basic")) {
        profile = "basic";
        label = "ZUGFeRD / Factur-X BASIC";
        isEInvoice = true;
    } else if (id === "urn:cen.eu:en16931:2017" || EN16931_PROFILE_VARIANT.test(id)) {
        profile = "en16931";
        label = "EN 16931 (ZUGFeRD / Factur-X COMFORT)";
        isEInvoice = true;
    }
    return { syntax, documentType, specificationId, label: label + suffix, profile, isEInvoice };
}
