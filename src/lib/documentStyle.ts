/**
 * Company-wide document options: accent colour, default intro and closing
 * texts for invoices and offers, and the default payment term in days.
 * Pure helpers, shared by the settings screen, both PDF renderers and the
 * server routes.
 */
import { paymentDaysFromTerms, DEFAULT_PAYMENT_DAYS } from "@/lib/localDate";

export const DEFAULT_ACCENT_COLOR = "#2855d9";

/** Longest intro or closing text we accept (characters). */
export const DOCUMENT_TEXT_MAX = 2000;

/** Longest payment term we accept (days). */
export const PAYMENT_DAYS_MAX = 365;

/**
 * Preset accent colours. Each one has a contrast of at least 4.5:1 on white,
 * so the title and the grand total stay readable in print.
 */
export const ACCENT_PRESETS = [
    { hex: "#2855d9", de: "Blau", en: "Blue" },
    { hex: "#0e7490", de: "Petrol", en: "Teal" },
    { hex: "#15803d", de: "Grün", en: "Green" },
    { hex: "#9f1239", de: "Bordeaux", en: "Burgundy" },
    { hex: "#c2410c", de: "Orange", en: "Orange" },
    { hex: "#6d28d9", de: "Violett", en: "Violet" },
    { hex: "#374151", de: "Anthrazit", en: "Charcoal" },
] as const;

/** `#RRGGBB` in lower case, or null for anything else. */
export function normalizeHexColor(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const text = value.trim().toLowerCase();
    return /^#[0-9a-f]{6}$/.test(text) ? text : null;
}

function relativeLuminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of a colour against white paper. */
export function contrastOnWhite(hex: string): number {
    return 1.05 / (relativeLuminance(hex) + 0.05);
}

/** True when the colour is a valid hex colour that is readable as text on white (≥ 4.5:1). */
export function isReadableAccent(value: unknown): boolean {
    const hex = normalizeHexColor(value);
    return hex !== null && contrastOnWhite(hex) >= 4.5;
}

/** The accent colour to print with: the company's own if valid and readable, else the default blue. */
export function resolveAccentColor(company?: { accent_color?: string | null } | null): string {
    const hex = normalizeHexColor(company?.accent_color);
    return hex && contrastOnWhite(hex) >= 4.5 ? hex : DEFAULT_ACCENT_COLOR;
}

export type DocumentKind = "invoice" | "offer" | "correction";

interface DocumentTextSource {
    invoice_intro_text?: string | null;
    invoice_closing_text?: string | null;
    offer_intro_text?: string | null;
    offer_closing_text?: string | null;
}

/**
 * Intro and closing text for a document. Credit notes and corrections get
 * none, because an invoice greeting ("we charge you for…") would be wrong there.
 */
export function resolveDocumentTexts(
    company: DocumentTextSource | null | undefined,
    kind: DocumentKind,
): { intro: string; closing: string } {
    if (!company || kind === "correction") return { intro: "", closing: "" };
    const clean = (value: unknown) => (typeof value === "string" ? value.trim() : "");
    return kind === "offer"
        ? { intro: clean(company.offer_intro_text), closing: clean(company.offer_closing_text) }
        : { intro: clean(company.invoice_intro_text), closing: clean(company.invoice_closing_text) };
}

/** A whole number of days from 0 to 365, or null. */
export function normalizePaymentDays(value: unknown): number | null {
    if (value === null || value === undefined || value === "") return null;
    const days = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : NaN;
    return Number.isSafeInteger(days) && days >= 0 && days <= PAYMENT_DAYS_MAX ? days : null;
}

/**
 * The company's payment term in days: the explicit setting, else the number
 * in its payment terms text, else 14 days.
 */
export function companyPaymentDays(
    company?: { payment_days?: number | null; payment_terms_default?: unknown } | null,
): number {
    return (
        normalizePaymentDays(company?.payment_days) ??
        paymentDaysFromTerms(company?.payment_terms_default) ??
        DEFAULT_PAYMENT_DAYS
    );
}

/** The standard payment terms sentence for a number of days. */
export function standardPaymentTerms(days: number, language: "de" | "en" = "de"): string {
    if (language === "en") {
        return days === 0 ? "Payable immediately without deduction." : `Payable within ${days} days without deduction.`;
    }
    return days === 0 ? "Sofort zahlbar ohne Abzug." : `Zahlbar innerhalb von ${days} Tagen ohne Abzug.`;
}

/** True when the text is one of our standard sentences (any days, either language), so it can be rewritten safely. */
export function isStandardPaymentTerms(text: unknown): boolean {
    if (typeof text !== "string") return false;
    const value = text.trim();
    return (
        value === "" ||
        /^Zahlbar innerhalb von \d{1,3} Tagen ohne Abzug\.?$/.test(value) ||
        /^Payable within \d{1,3} days without deduction\.?$/.test(value) ||
        value === "Sofort zahlbar ohne Abzug." ||
        value === "Payable immediately without deduction."
    );
}

/**
 * The small "made with Rechly" line at the bottom of invoice and offer PDFs.
 * PDF only: it never goes into the XRechnung/ZUGFeRD XML.
 */
export const RECHLY_CREDIT_TEXT = {
    de: "Erstellt mit Rechly · rechly.de",
    en: "Created with Rechly · rechly.de",
} as const;

/** The credit line is on unless the company switched it off. */
export function showRechlyCredit(company?: { show_rechly_credit?: boolean | null } | null): boolean {
    return company?.show_rechly_credit !== false;
}

/** Credit line text for a PDF, or null when the company switched it off. */
export function rechlyCreditText(
    company: { show_rechly_credit?: boolean | null } | null | undefined,
    language: string = "de",
): string | null {
    if (!showRechlyCredit(company)) return null;
    return language === "en" ? RECHLY_CREDIT_TEXT.en : RECHLY_CREDIT_TEXT.de;
}

/** Reads the document options from an Appwrite company document (camelCase attributes). */
export function documentSettingsFromDoc(doc: Record<string, unknown> | null | undefined) {
    const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);
    return {
        accent_color: normalizeHexColor(doc?.accentColor) ?? undefined,
        invoice_intro_text: text(doc?.invoiceIntroText),
        invoice_closing_text: text(doc?.invoiceClosingText),
        offer_intro_text: text(doc?.offerIntroText),
        offer_closing_text: text(doc?.offerClosingText),
        payment_days: normalizePaymentDays(doc?.paymentDays) ?? undefined,
        // Stored inverted, so a missing attribute (older servers, existing users) means "show".
        show_rechly_credit: doc?.hideRechlyCredit !== true,
    };
}
