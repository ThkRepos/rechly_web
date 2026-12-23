/**
 * Skonto (early payment discount) of an invoice: a percentage and the number
 * of days, counted from the invoice date, in which the customer may deduct it.
 *
 * Pure helpers, shared by the invoice form, both PDF renderers, the e-invoice
 * export, bank matching and the server routes.
 */
import { roundCurrency } from "@/lib/currencyUtils";
import { formatDateGerman } from "@/lib/dateUtils";
import { addIsoDays } from "@/lib/localDate";

export const SKONTO_DAYS_MAX = 365;

export interface SkontoTerms {
    percent: number;
    /** Days from the invoice date. */
    days: number;
}

export type SkontoProblem = "incomplete" | "percent" | "days" | "afterDueDate";

export const SKONTO_PROBLEM_MESSAGES: Record<SkontoProblem, string> = {
    incomplete: "Skonto: Bitte Prozentsatz und Tage angeben oder beide Felder leer lassen.",
    percent: "Skonto: Der Prozentsatz muss größer als 0 und kleiner als 100 sein, mit höchstens zwei Nachkommastellen.",
    days: `Skonto: Bitte eine ganze Zahl von 1 bis ${SKONTO_DAYS_MAX} Tagen angeben.`,
    afterDueDate: "Skonto: Die Skontofrist darf nicht nach dem Fälligkeitsdatum enden.",
};

const isBlank = (value: unknown) => value === undefined || value === null || value === "";

export function isValidSkontoPercent(value: unknown): value is number {
    return (
        typeof value === "number" && Number.isFinite(value) && value > 0 && value < 100 &&
        // At most two decimals: the e-invoice format has no room for more.
        Math.abs(value * 100 - Math.round(value * 100)) < 1e-6
    );
}

export function isValidSkontoDays(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= SKONTO_DAYS_MAX;
}

/** Checks what was entered. Both fields empty means: no Skonto (`terms` is null). */
export function checkSkonto(input: {
    percent: unknown;
    days: unknown;
    issueDate?: string | null;
    dueDate?: string | null;
}): { terms: SkontoTerms | null; problem?: SkontoProblem } {
    const { percent, days } = input;
    if (isBlank(percent) && isBlank(days)) return { terms: null };
    if (isBlank(percent) || isBlank(days)) return { terms: null, problem: "incomplete" };
    if (!isValidSkontoPercent(percent)) return { terms: null, problem: "percent" };
    if (!isValidSkontoDays(days)) return { terms: null, problem: "days" };
    if (input.issueDate && input.dueDate && addIsoDays(input.issueDate, days) > input.dueDate.slice(0, 10)) {
        return { terms: null, problem: "afterDueDate" };
    }
    return { terms: { percent, days } };
}

interface SkontoInvoice {
    issue_date?: string | null;
    total_gross?: number | null;
    skonto_percent?: number | null;
    skonto_days?: number | null;
    correction_type?: string | null;
}

export interface SkontoOffer extends SkontoTerms {
    /** Last day for the deduction, YYYY-MM-DD. */
    until: string;
    /** Gross amount that may be deducted. */
    amount: number;
    /** What the customer pays with the deduction. */
    payable: number;
}

/**
 * The Skonto an invoice grants, with its last day and amounts, or null when it
 * grants none. Credit notes and amounts of zero or less never grant one.
 */
export function invoiceSkonto(invoice: SkontoInvoice): SkontoOffer | null {
    const { skonto_percent: percent, skonto_days: days } = invoice;
    const gross = Number(invoice.total_gross ?? 0);
    if (!isValidSkontoPercent(percent) || !isValidSkontoDays(days)) return null;
    if (invoice.correction_type === "credit_note" || !(gross > 0) || !/^\d{4}-\d{2}-\d{2}/.test(invoice.issue_date ?? "")) return null;
    const amount = roundCurrency((gross * percent) / 100);
    return { percent, days, until: addIsoDays(invoice.issue_date!, days), amount, payable: roundCurrency(gross - amount) };
}

const number = (value: number, language: string, minimumFractionDigits: number) =>
    new Intl.NumberFormat(language === "en" ? "en-GB" : "de-DE", { minimumFractionDigits, maximumFractionDigits: 2 }).format(value);

/** "2", "2,5" */
export const formatSkontoPercent = (percent: number, language: string = "de") => number(percent, language, 0);

/** The sentence printed on the invoice. */
export function skontoSentence(invoice: SkontoInvoice, language: string = "de"): string | null {
    const skonto = invoiceSkonto(invoice);
    if (!skonto) return null;
    const percent = formatSkontoPercent(skonto.percent, language);
    const until = formatDateGerman(skonto.until);
    const amount = number(skonto.amount, language, 2);
    const payable = number(skonto.payable, language, 2);
    if (language === "en") {
        const days = skonto.days === 1 ? "1 day" : `${skonto.days} days`;
        return `${percent}% early payment discount if paid by ${until} (within ${days}): €${amount} deduction, amount payable €${payable}.`;
    }
    const days = skonto.days === 1 ? "1 Tag" : `${skonto.days} Tagen`;
    return `${percent} % Skonto bei Zahlung bis ${until} (innerhalb von ${days}): ${amount} € Abzug, Zahlbetrag ${payable} €.`;
}

/**
 * Payment terms (BT-20) of an e-invoice. XRechnung has no own field for Skonto;
 * rule BR-DE-18 prescribes one line per Skonto inside the payment terms:
 *
 *     #SKONTO#TAGE=14#PROZENT=2.00#
 *
 * in capitals, the percentage with a point and two decimals, and a line break
 * after the closing #. BASISBETRAG is only allowed when the discount does not
 * apply to the full amount due (BT-115), so it is left out here.
 */
export function eInvoicePaymentTerms(invoice: SkontoInvoice & { payment_terms?: string | null }): string {
    const text = invoice.payment_terms || "";
    const skonto = invoiceSkonto(invoice);
    if (!skonto) return text;
    // A line typed by hand in the same notation would state the Skonto twice.
    const free = text.split(/\r?\n/).filter((line) => !/^\s*#SKONTO#/i.test(line)).join("\n").trim();
    return `${free ? `${free}\n` : ""}#SKONTO#TAGE=${skonto.days}#PROZENT=${skonto.percent.toFixed(2)}#\n`;
}

/** Skonto fields from an Appwrite invoice document. Missing attributes (migration not run yet) mean none. */
export function skontoFromDoc(doc: Record<string, unknown>): {
    skonto_percent?: number;
    skonto_days?: number;
    skonto_taken?: number;
} {
    const { skontoPercent: percent, skontoDays: days, skontoTaken: taken } = doc;
    return {
        ...(isValidSkontoPercent(percent) && isValidSkontoDays(days) ? { skonto_percent: percent, skonto_days: days } : {}),
        ...(doc.status === "paid" && typeof taken === "number" && taken > 0 ? { skonto_taken: taken } : {}),
    };
}

/** Money that really arrived for a paid invoice: its total less a Skonto the customer deducted. */
export function receivedAmount(invoice: { total_gross: number; skonto_taken?: number | null }): number {
    return invoice.skonto_taken ? roundCurrency(invoice.total_gross - invoice.skonto_taken) : invoice.total_gross;
}

/**
 * Splits a deducted Skonto over the VAT rates of the invoice, in proportion to
 * the gross amount per rate. Revenue and VAT both go down (§ 17 Abs. 1 UStG).
 * The parts add up to the deducted amount to the cent.
 */
export function splitSkonto(
    lines: ReadonlyArray<{ tax_rate_percent: number; net: number; tax: number }>,
    taken: number,
): Array<{ tax_rate_percent: number; net: number; tax: number }> {
    const byRate = new Map<number, { net: number; tax: number }>();
    for (const line of lines) {
        const sum = byRate.get(line.tax_rate_percent) ?? { net: 0, tax: 0 };
        byRate.set(line.tax_rate_percent, { net: sum.net + line.net, tax: sum.tax + line.tax });
    }
    const rates = [...byRate.entries()]
        .map(([rate, sum]) => ({ rate, gross: sum.net + sum.tax, tax: sum.tax }))
        .sort((a, b) => a.gross - b.gross);
    const total = rates.reduce((sum, entry) => sum + entry.gross, 0);
    if (!(total > 0) || !(taken > 0)) return [];
    let left = taken;
    return rates.map((entry, index) => {
        // The largest rate comes last and takes the rounding difference.
        const gross = index === rates.length - 1 ? roundCurrency(left) : roundCurrency((taken * entry.gross) / total);
        left -= gross;
        const tax = entry.gross ? roundCurrency((gross * entry.tax) / entry.gross) : 0;
        return { tax_rate_percent: entry.rate, net: roundCurrency(gross - tax), tax };
    });
}

/**
 * Reads a Skonto from the user's own words ("14 Tage 2 % Skonto, 30 Tage
 * netto"). `days` is null when the text names a percentage but no days that
 * belong to it: they are asked for, never made up. The span of the matched
 * text is returned so its days are not read as the payment term as well.
 */
export function parseSkonto(text: string): { percent: number; days: number | null; start: number; end: number } | null {
    const PERCENT = "(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*(?:%|prozent)";
    // "Skonto 14 Tage 2 %"
    const daysFirst = new RegExp(`skonto\\D{0,12}?(\\d{1,3})\\s*(?:kalender)?tage?n?[^\\d\\n]{0,12}?${PERCENT}`, "i").exec(text);
    const match =
        new RegExp(`(?<![\\d.,])${PERCENT}\\s*skonto`, "i").exec(text) ??
        new RegExp(`skonto\\s*(?:von|in\\s+höhe\\s+von|:)?\\s*${PERCENT}`, "i").exec(text);
    if (!match && daysFirst) {
        const [span, days, percent] = daysFirst;
        const value = Number(percent.replace(",", "."));
        if (!isValidSkontoPercent(value)) return null;
        return { percent: value, days: isValidSkontoDays(Number(days)) ? Number(days) : null, start: daysFirst.index, end: daysFirst.index + span.length };
    }
    if (!match) return null;
    const percent = Number(match[1].replace(",", "."));
    if (!isValidSkontoPercent(percent)) return null;
    let start = match.index;
    let end = match.index + match[0].length;
    let days: number | null = null;

    // "2 % Skonto bei Zahlung innerhalb von 10 Tagen", but not "2 % Skonto 30 Tage netto"
    const after = /^([^,.;\n\d]{0,60}?)(\d{1,3})\s*(?:kalender)?tage?n?\b(\s*(?:rein\s+)?netto|\s*ohne\s+abzug)?/i.exec(text.slice(end));
    if (after && !after[3] && !/zahlbar|zahlungsziel|netto|fällig/i.test(after[1])) {
        days = Number(after[2]);
        end += after[0].length;
    } else {
        // "10 Tage 2 % Skonto", "zahlbar in 14 Tagen mit 2 % Skonto"
        const before = /(\d{1,3})\s*(?:kalender)?tage?n?\s*(?:mit|abzüglich|:|=|-|–|\/)?\s*$/i.exec(text.slice(0, start));
        if (before) {
            days = Number(before[1]);
            start = before.index;
        }
    }
    return { percent, days: isValidSkontoDays(days) ? days : null, start, end };
}

/**
 * Payment term and Skonto from the user's own words. The days of a Skonto
 * ("2 % Skonto innerhalb von 10 Tagen") are not the payment term, unless the
 * text names no other ("zahlbar in 14 Tagen mit 2 % Skonto").
 */
export function parsePaymentAgreement(text: string): { dueDays: number | null; skonto: { percent: number; days: number | null } | null } {
    const skonto = parseSkonto(text);
    const findDueDays = (source: string): number | null => {
        const match =
            source.match(/(?:zahlbar\s+in|zahlungsziel|innerhalb\s+von|fällig\s+in)\s+(\d{1,3})\s*tagen?/i) ??
            source.match(/(\d{1,3})\s*tagen?\s+(?:rein\s+)?(?:netto|ohne\s+abzug|zahlungsziel)/i);
        return match?.[1] ? Number.parseInt(match[1], 10) : null;
    };
    const outsideSkonto = skonto ? `${text.slice(0, skonto.start)}\n${text.slice(skonto.end)}` : text;
    return {
        dueDays: findDueDays(outsideSkonto) ?? findDueDays(text),
        skonto: skonto && { percent: skonto.percent, days: skonto.days },
    };
}

/** What the user recorded when marking an invoice as paid. */
export interface PaymentInput {
    /** YYYY-MM-DD */
    paid_at?: string;
    with_skonto?: boolean;
}

/** The payment fields of an invoice after a status change, as the server stores them. */
export function paymentFields(
    invoice: SkontoInvoice,
    status: string,
    payment: PaymentInput = {},
): { paid_at?: string; skonto_taken?: number } {
    return {
        paid_at: status === "paid" ? payment.paid_at : undefined,
        skonto_taken: (status === "paid" && payment.with_skonto && invoiceSkonto(invoice)?.amount) || undefined,
    };
}
