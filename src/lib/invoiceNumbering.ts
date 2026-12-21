import { berlinIsoDate } from "./localDate";

/**
 * Sequential invoice numbering with a configurable pattern.
 *
 * Supported tokens (case-sensitive):
 *   {PREFIX}  company prefix, e.g. "RE"
 *   {YYYY}    4-digit year, e.g. 2026
 *   {YY}      2-digit year, e.g. 26
 *   {MM}      2-digit month, e.g. 03
 *   {NUM}     running sequence number, unpadded
 *   {NUM:n}   running sequence number, zero-padded to n digits (n = 1..8)
 *
 * Everything else in the pattern must be plain text from a safe alphabet
 * (letters, digits, space and - _ . / ( ) ). Unknown tokens and unsafe
 * characters are rejected so generated numbers can never break invoices,
 * file names, DATEV exports or the XRechnung XML.
 */

export const DEFAULT_NUMBER_PREFIX = "RE";
export const DEFAULT_NUMBER_PATTERN = "{PREFIX}-{YYYY}-{NUM:4}";

const ALLOWED_LITERAL = /^[A-Za-z0-9 \-_.\/()]+$/;
const TOKEN_SOURCE = "\\{([A-Z]+)(?::(\\d+))?\\}";
const KNOWN_TOKENS = new Set(["PREFIX", "YYYY", "YY", "MM", "NUM"]);

export interface NumberFormatOptions {
    pattern: string;
    prefix: string;
    /** ISO date used for YYYY/YY/MM tokens. Defaults to today. */
    dateISO?: string;
    seq: number;
}

/** Returns an error message key (translation key suffix) or null when valid. */
export function validateNumberPattern(pattern: unknown): string | null {
    if (typeof pattern !== "string" || !pattern.trim()) {
        return "empty";
    }
    if (pattern.length > 64) {
        return "tooLong";
    }
    // Reset scanner per token occurrence
    const re = new RegExp(TOKEN_SOURCE, "g");
    let match: RegExpExecArray | null;
    let hasNumber = false;
    let lastIndex = 0;
    re.lastIndex = 0;
    while ((match = re.exec(pattern)) !== null) {
        const literal = pattern.slice(lastIndex, match.index);
        if (literal && !ALLOWED_LITERAL.test(literal)) {
            return "invalidChars";
        }
        lastIndex = match.index + match[0].length;
        const [, token, width] = match;
        if (!KNOWN_TOKENS.has(token)) {
            return "unknownToken";
        }
        if (token === "NUM") {
            hasNumber = true;
            if (width !== undefined) {
                const n = Number(width);
                if (!Number.isInteger(n) || n < 1 || n > 8) {
                    return "invalidWidth";
                }
            }
        } else if (width !== undefined) {
            return "widthOnlyOnNum";
        }
    }
    const tail = pattern.slice(lastIndex);
    if (tail && !ALLOWED_LITERAL.test(tail)) {
        return "invalidChars";
    }
    if (!hasNumber) {
        return "missingNumber";
    }
    return null;
}

export function formatInvoiceNumber(options: NumberFormatOptions): string {
    const { pattern, prefix } = options;
    const seq = Math.max(0, Math.floor(options.seq));
    // Without a date: today in Germany. The UTC date is still the old day (and year) until 1 or 2 a.m.
    const date = (options.dateISO ?? berlinIsoDate()).slice(0, 10);
    const [yyyy, mm] = date.split("-");
    const out = pattern.replace(new RegExp(TOKEN_SOURCE, "g"), (_full, token: string, width?: string) => {
        switch (token) {
            case "PREFIX":
                return prefix;
            case "YYYY":
                return yyyy;
            case "YY":
                return yyyy.slice(2);
            case "MM":
                return mm;
            case "NUM":
                return width ? String(seq).padStart(Number(width), "0") : String(seq);
            default:
                return _full;
        }
    });
    return out;
}

/**
 * Running number of an invoice number written in the given pattern, or null
 * when it belongs to another series or format. With `dateISO` only numbers of
 * that period (the year/month shown in the pattern) count. A pattern that
 * repeats {NUM} is ambiguous to read back and gives null.
 */
export function readSequence(
    invoiceNumber: string,
    options: { pattern: string; prefix: string; dateISO?: string },
): number | null {
    if (options.pattern.split("{NUM").length !== 2) return null;
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const [yyyy, mm] = (options.dateISO ?? "").split("-");
    let source = "";
    let lastIndex = 0;
    for (const match of options.pattern.matchAll(new RegExp(TOKEN_SOURCE, "g"))) {
        source += escape(options.pattern.slice(lastIndex, match.index));
        lastIndex = match.index + match[0].length;
        switch (match[1]) {
            case "PREFIX":
                source += escape(options.prefix);
                break;
            case "YYYY":
                source += yyyy || "\\d{4}";
                break;
            case "YY":
                source += yyyy ? yyyy.slice(2) : "\\d{2}";
                break;
            case "MM":
                source += mm || "\\d{2}";
                break;
            case "NUM":
                source += "(\\d+)";
                break;
        }
    }
    source += escape(options.pattern.slice(lastIndex));
    const found = new RegExp(`^${source}$`).exec(invoiceNumber.trim());
    const seq = found ? Number(found[1]) : NaN;
    return Number.isSafeInteger(seq) ? seq : null;
}

/**
 * Numbers of Rechly's other series: credit notes (GS), corrections (KR), time
 * invoices (ZEIT), and the random RE-YYYYMM-NNN numbers that invoices made
 * from quotes or recurring templates got before December 2026.
 */
const OTHER_SERIES = /^(?:(?:GS|KR|ZEIT)-\d{4}(?:\d{2})?-\d+|RE-\d{6}-\d{3})$/;

/**
 * Suggest the next sequence number from existing invoice numbers, when a
 * business configures numbering and wants to continue its history. Numbers in
 * the owner's format win, whatever their year. Only without any of them, the
 * history came from another program and its last digits count ("R-1042" -> 1043).
 */
export function suggestNextSequence(existingNumbers: string[], format: { pattern: string; prefix: string }): number {
    const own = existingNumbers.map((number) => readSequence(number, format)).filter((seq) => seq !== null);
    const history = own.length > 0
        ? own
        : existingNumbers
            .map((number) => number.trim())
            .filter((number) => !OTHER_SERIES.test(number))
            .map((number) => Number(/(\d+)$/.exec(number)?.[1] ?? 0))
            .filter(Number.isSafeInteger);
    return history.reduce((max, seq) => Math.max(max, seq), 0) + 1;
}
