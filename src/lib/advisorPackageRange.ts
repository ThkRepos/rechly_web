/**
 * Period rules of the Steuerberater-Paket, shared by the server and the
 * dashboard so both give the same answer. No server imports here.
 */

/** Longest period for one package, in calendar days (inclusive). */
export const PACKAGE_MAX_DAYS = 366;

/** "YYYY-MM" of today. */
export function currentMonth(today = new Date()): string {
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

/** "YYYY-MM" of the month before today: the usual month to hand over. */
export function previousMonth(today = new Date()): string {
    const date = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function monthBounds(month: string): { from: string; to: string } | null {
    const match = /^(\d{4})-(\d{2})$/.exec(month);
    if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) return null;
    const last = new Date(Number(match[1]), Number(match[2]), 0).getDate();
    return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function isDay(value: unknown): value is string {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type RangeProblem = "invalid" | "end_before_start" | "too_long";

/** Why a period cannot be used, or null when it can. */
export function rangeProblem(from: unknown, to: unknown): RangeProblem | null {
    if (!isDay(from) || !isDay(to)) return "invalid";
    if (from > to) return "end_before_start";
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
    return days > PACKAGE_MAX_DAYS ? "too_long" : null;
}

const PROBLEM_KEYS: Record<RangeProblem, string> = {
    invalid: "advisor.package.invalidRange",
    end_before_start: "advisor.package.endBeforeStart",
    too_long: "advisor.package.rangeTooLong",
};

/** Translation key for a period that cannot be used. */
export const rangeProblemKey = (problem: RangeProblem): string => PROBLEM_KEYS[problem];

const ERROR_KEYS: Record<string, string> = {
    invalid_range: "advisor.package.invalidRange",
    end_before_start: "advisor.package.endBeforeStart",
    range_too_long: "advisor.package.rangeTooLong",
    too_large: "advisor.package.tooLarge",
    too_many: "advisor.package.tooMany",
    rate_limited: "advisor.package.rateLimited",
};

/** Translation key for an error code of the package routes; a general one for unknown codes. */
export const packageErrorKey = (code: string | undefined): string => (code && ERROR_KEYS[code]) || "advisor.package.error";
