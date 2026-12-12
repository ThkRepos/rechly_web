import type { InboxItem, InboxItemDetail, InboxStatus } from "@/lib/server/inbox";
import type { ValidationStatus } from "@/lib/einvoice/validationReport";

/** Shared pieces of the two inbox pages. Types only come from the server module. */
export type { InboxItem, InboxItemDetail, InboxStatus };

export const INBOX_STATUS_ORDER: InboxStatus[] = ["neu", "geprueft", "gebucht", "bezahlt", "abgelehnt"];

export const STATUS_BADGE: Record<InboxStatus, string> = {
    neu: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    geprueft: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
    gebucht: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
    bezahlt: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    abgelehnt: "bg-secondary text-secondary-foreground",
};

export const VALIDATION_BADGE: Record<ValidationStatus, string> = {
    valid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    warnings: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    invalid: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
    unchecked: "bg-secondary text-secondary-foreground",
};

export class InboxRequestError extends Error {
    constructor(message: string, readonly status: number, readonly code?: string) {
        super(message);
    }
}

/** JSON request to the inbox API; errors carry the server's German message. */
export async function inboxRequest<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(path, { ...init, cache: "no-store" });
    const body = (await response.json().catch(() => null)) as (T & { error?: string; message?: string }) | null;
    if (!response.ok || !body) {
        throw new InboxRequestError(body?.message ?? "", response.status, body?.error);
    }
    return body;
}

export const formatBytes = (bytes: number, locale: string) =>
    bytes < 1024 * 1024
        ? `${Math.max(1, Math.round(bytes / 1024))} KB`
        : `${(bytes / (1024 * 1024)).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;

export const formatDay = (iso: string | null | undefined, locale: string) => {
    if (!iso) return "–";
    const date = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
    return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
};

export const formatMoney = (amount: number | null | undefined, currency: string | null | undefined, locale: string) => {
    if (amount === null || amount === undefined) return "–";
    try {
        return new Intl.NumberFormat(locale, { style: "currency", currency: currency || "EUR" }).format(amount);
    } catch {
        return `${amount.toFixed(2)} ${currency ?? ""}`.trim();
    }
};
