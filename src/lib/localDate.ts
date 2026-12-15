/**
 * Calendar dates as "YYYY-MM-DD".
 *
 * `new Date().toISOString().slice(0, 10)` gives the UTC date, which in Germany is still
 * "yesterday" between midnight and 1 a.m. (2 a.m. in summer). Documents must carry the
 * local date, so use these helpers instead.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** The date in the browser's (or server process's) own time zone. */
export function localIsoDate(date: Date = new Date()): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The date in Germany, independent of the server's time zone. */
export function berlinIsoDate(date: Date = new Date()): string {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Berlin",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Default payment term in days, same as the invoice wizard. */
export const DEFAULT_PAYMENT_DAYS = 14;

/** Adds whole days to a YYYY-MM-DD date (calendar arithmetic, no time zone shift). */
export function addIsoDays(isoDate: string, days: number): string {
    const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d + days));
    return date.toISOString().slice(0, 10);
}

/**
 * Reads the payment days from a payment terms text such as
 * "Zahlbar innerhalb von 30 Tagen ohne Abzug." or "Payable within 7 days".
 * A bare number ("14") counts too. Returns null when no sensible number is found.
 */
export function paymentDaysFromTerms(terms: unknown): number | null {
    if (typeof terms !== "string") return null;
    const text = terms.trim();
    const match = /^(\d{1,3})$/.exec(text) ?? /(\d{1,3})\s*(?:Kalender)?(?:tage?n?|days?)\b/i.exec(text);
    if (!match) return /\b(sofort|immediately|upon receipt)\b/i.test(text) ? 0 : null;
    const days = Number(match[1]);
    return days >= 0 && days <= 365 ? days : null;
}
