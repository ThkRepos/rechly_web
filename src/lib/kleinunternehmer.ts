/**
 * Kleinunternehmer monitor (§ 19 UStG, in force since 1 January 2025).
 *
 * § 19 Abs. 1 Satz 1 UStG (checked on gesetze-im-internet.de, 2026-12-12):
 * turnover is tax-free "wenn der Gesamtumsatz … im vorangegangenen
 * Kalenderjahr 25 000 Euro nicht überschritten hat und im laufenden
 * Kalenderjahr 100 000 Euro nicht überschreitet". Both limits are net
 * amounts; exactly 25.000 € / 100.000 € is still within the limit.
 *
 * General information only: keine Steuer- oder Rechtsberatung.
 */

/** § 19 Abs. 1 Satz 1 UStG: Gesamtumsatz of the previous calendar year. */
export const SMALL_BUSINESS_PRIOR_YEAR_LIMIT_EUR = 25_000;

/**
 * § 19 Abs. 1 Satz 1 UStG: hard cap for the current calendar year. The
 * turnover that crosses it is already taxable (BMF-Schreiben of 18.03.2025
 * on the Kleinunternehmer rules).
 */
export const SMALL_BUSINESS_CURRENT_YEAR_LIMIT_EUR = 100_000;

/** Warning levels as a share of a limit. */
export const SMALL_BUSINESS_WARN_LEVELS = [0.8, 0.9] as const;

export type LimitLevel = "ok" | "warn80" | "warn90" | "exceeded";

export interface LimitStatus {
    amount: number;
    limit: number;
    /** amount / limit, e.g. 0.82. */
    ratio: number;
    /** limit − amount, never below 0. */
    remaining: number;
    level: LimitLevel;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** "exceeded" only above the limit; reaching it exactly is still allowed. */
export function limitStatus(amount: number, limit: number): LimitStatus {
    const safe = Number.isFinite(amount) ? amount : 0;
    const ratio = limit > 0 ? safe / limit : 0;
    let level: LimitLevel = "ok";
    if (safe > limit) level = "exceeded";
    else if (ratio >= SMALL_BUSINESS_WARN_LEVELS[1]) level = "warn90";
    else if (ratio >= SMALL_BUSINESS_WARN_LEVELS[0]) level = "warn80";
    return { amount: round2(safe), limit, ratio, remaining: round2(Math.max(0, limit - safe)), level };
}

export interface SmallBusinessMonitor {
    year: number;
    priorYear: LimitStatus;
    currentYear: LimitStatus;
    /** Linear year-end projection of the current-year turnover. */
    projection: { yearEnd: number; exceeds: boolean };
    /** § 19 applies this year only while neither limit is exceeded. */
    eligible: boolean;
}

/** Day of the year (1–366) and days in that year, in UTC. */
function yearProgress(today: string): { day: number; days: number } {
    const year = Number(today.slice(0, 4));
    const start = Date.UTC(year, 0, 1);
    const day = Math.floor((Date.parse(`${today.slice(0, 10)}T00:00:00Z`) - start) / 86_400_000) + 1;
    const days = Math.round((Date.UTC(year + 1, 0, 1) - start) / 86_400_000);
    return { day: Math.min(Math.max(day, 1), days), days };
}

/**
 * @param priorYearNet   net turnover of the previous calendar year
 * @param currentYearNet net turnover of the current calendar year so far
 * @param today          ISO date (YYYY-MM-DD) used for the projection
 */
export function evaluateSmallBusiness(priorYearNet: number, currentYearNet: number, today: string): SmallBusinessMonitor {
    const priorYear = limitStatus(priorYearNet, SMALL_BUSINESS_PRIOR_YEAR_LIMIT_EUR);
    const currentYear = limitStatus(currentYearNet, SMALL_BUSINESS_CURRENT_YEAR_LIMIT_EUR);
    const { day, days } = yearProgress(today);
    const yearEnd = round2((currentYear.amount / day) * days);
    return {
        year: Number(today.slice(0, 4)),
        priorYear,
        currentYear,
        projection: { yearEnd, exceeds: yearEnd > SMALL_BUSINESS_CURRENT_YEAR_LIMIT_EUR },
        eligible: priorYear.level !== "exceeded" && currentYear.level !== "exceeded",
    };
}

export interface CrossingCheck {
    /** Turnover of the current year including this invoice. */
    after: number;
    /** True when this invoice takes the turnover above the hard cap. */
    crosses: boolean;
    /** True when the cap was already exceeded before this invoice. */
    alreadyExceeded: boolean;
}

/**
 * Would finalising an invoice of `invoiceNet` cross the 100.000 € cap?
 * The crossing invoice itself is already taxable, so the user must be
 * warned before it is issued without VAT.
 */
export function checkCrossing(currentYearNet: number, invoiceNet: number): CrossingCheck {
    const before = Number.isFinite(currentYearNet) ? currentYearNet : 0;
    const after = round2(before + (Number.isFinite(invoiceNet) ? invoiceNet : 0));
    const alreadyExceeded = before > SMALL_BUSINESS_CURRENT_YEAR_LIMIT_EUR;
    return { after, alreadyExceeded, crosses: !alreadyExceeded && after > SMALL_BUSINESS_CURRENT_YEAR_LIMIT_EUR };
}

export interface TurnoverInvoice {
    status?: string;
    issue_date: string;
    /** Net amount; credit notes carry negative amounts. */
    net: number;
}

/**
 * Net turnover per calendar year from issued invoices. Drafts and cancelled
 * invoices do not count. This uses the invoice date; legally the
 * Gesamtumsatz is measured by received payments (§ 19 Abs. 2 UStG), and
 * turnover outside Rechly is not included — the UI says so.
 */
export function turnoverByYear(invoices: TurnoverInvoice[], year: number): { prior: number; current: number } {
    let prior = 0;
    let current = 0;
    for (const invoice of invoices) {
        if (invoice.status === "draft" || invoice.status === "cancelled") continue;
        const invoiceYear = Number(String(invoice.issue_date).slice(0, 4));
        const net = Number.isFinite(invoice.net) ? invoice.net : 0;
        if (invoiceYear === year) current += net;
        else if (invoiceYear === year - 1) prior += net;
    }
    return { prior: round2(prior), current: round2(current) };
}
