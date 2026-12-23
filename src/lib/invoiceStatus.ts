import type { Invoice } from "@/types";
import { receivedAmount } from "@/lib/skonto";

type OverdueFields = Pick<Invoice, "status" | "due_date" | "correction_type">;

/** Status as shown to the user: a sent invoice past its due date is "overdue". */
export type InvoiceDisplayStatus = Invoice["status"] | "overdue";

/** Today's date in the user's time zone as YYYY-MM-DD. */
export function localDateISO(now: Date = new Date()): string {
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * An invoice is overdue when it was sent, is still unpaid and its due date
 * lies before today. The due date itself still counts as on time, and
 * credit notes / corrections are never overdue.
 */
export function isInvoiceOverdue(invoice: OverdueFields, today: string = localDateISO()): boolean {
    return (
        invoice.status === "sent" &&
        !invoice.correction_type &&
        !!invoice.due_date &&
        invoice.due_date.slice(0, 10) < today
    );
}

/** Whole days past the due date; 0 when the invoice is not overdue. */
export function daysOverdue(invoice: OverdueFields, today: string = localDateISO()): number {
    if (!isInvoiceOverdue(invoice, today) || !invoice.due_date) return 0;
    const due = Date.parse(`${invoice.due_date.slice(0, 10)}T00:00:00Z`);
    const now = Date.parse(`${today}T00:00:00Z`);
    if (Number.isNaN(due) || Number.isNaN(now)) return 0;
    return Math.max(0, Math.round((now - due) / 86_400_000));
}

export function invoiceDisplayStatus(invoice: OverdueFields, today: string = localDateISO()): InvoiceDisplayStatus {
    return isInvoiceOverdue(invoice, today) ? "overdue" : invoice.status;
}

export interface InvoiceSummary {
    /** Sent and not yet paid, including overdue invoices. */
    openAmount: number;
    openCount: number;
    overdueAmount: number;
    overdueCount: number;
    paidAmount: number;
    paidCount: number;
    draftCount: number;
}

/** Money overview for a list of invoices. Drafts are not counted as open: they have not been billed yet. */
export function summarizeInvoices(
    invoices: ReadonlyArray<OverdueFields & Pick<Invoice, "total_gross" | "skonto_taken">>,
    today: string = localDateISO(),
): InvoiceSummary {
    const summary: InvoiceSummary = {
        openAmount: 0, openCount: 0, overdueAmount: 0, overdueCount: 0, paidAmount: 0, paidCount: 0, draftCount: 0,
    };
    for (const invoice of invoices) {
        const amount = Number.isFinite(invoice.total_gross) ? invoice.total_gross : 0;
        if (invoice.status === "sent") {
            summary.openAmount += amount;
            summary.openCount += 1;
            if (isInvoiceOverdue(invoice, today)) {
                summary.overdueAmount += amount;
                summary.overdueCount += 1;
            }
        } else if (invoice.status === "paid") {
            // What arrived: a Skonto the customer deducted is not part of it.
            summary.paidAmount += receivedAmount({ total_gross: amount, skonto_taken: invoice.skonto_taken });
            summary.paidCount += 1;
        } else if (invoice.status === "draft") {
            summary.draftCount += 1;
        }
    }
    summary.openAmount = Math.round(summary.openAmount * 100) / 100;
    summary.overdueAmount = Math.round(summary.overdueAmount * 100) / 100;
    summary.paidAmount = Math.round(summary.paidAmount * 100) / 100;
    return summary;
}

type Status = Invoice["status"];

/**
 * Status changes the app allows. Once an invoice has left draft it is an issued document:
 * it is not turned back into a draft (which would make it editable again) and it is not
 * deleted. Mistakes are corrected with a Storno/Gutschrift or a correction invoice (GoBD,
 * § 14 UStG). "Paid" can be undone (a payment marked by mistake); "cancelled" is final.
 */
export const INVOICE_STATUS_TRANSITIONS: Record<Status, readonly Status[]> = {
    draft: ["sent", "paid", "cancelled"],
    sent: ["paid", "cancelled"],
    paid: ["sent"],
    cancelled: [],
};

export function canChangeInvoiceStatus(from: Status | undefined, to: Status): boolean {
    const current: Status = from && from in INVOICE_STATUS_TRANSITIONS ? from : "draft";
    return current === to || INVOICE_STATUS_TRANSITIONS[current].includes(to);
}

export const INVALID_PAID_DATE_MESSAGE =
    "Zahlungsdatum: Bitte ein gültiges Datum angeben, das nicht in der Zukunft liegt.";

/** A stored or submitted calendar day as YYYY-MM-DD, or null when it is none. */
export function isoDayOrNull(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const day = value.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || (value.length > 10 && value[10] !== "T")) return null;
    const parsed = new Date(`${day}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day ? day : null;
}

/**
 * The day the money arrived, kept with a paid invoice (`paid_at`, YYYY-MM-DD).
 *
 * - any status but "paid": null, so taking "paid" back removes the day
 * - a day was sent with the request: that day. `undefined` when it is no
 *   calendar day or lies after `latest` (the caller answers 400)
 * - no day was sent: the stored day of an invoice that is already paid,
 *   otherwise `today`
 *
 * `latest` is the last day accepted, normally tomorrow in Berlin, so a
 * phone in a time zone ahead is not refused.
 */
export function resolvePaidDate(o: {
    status: Status;
    requested?: unknown;
    current?: { status?: unknown; paidAt?: unknown };
    today: string;
    latest: string;
}): string | null | undefined {
    if (o.status !== "paid") return null;
    if (o.requested !== undefined && o.requested !== null && o.requested !== "") {
        const day = isoDayOrNull(o.requested);
        return day && day <= o.latest ? day : undefined;
    }
    const stored = o.current?.status === "paid" ? isoDayOrNull(o.current.paidAt) : null;
    return stored ?? o.today;
}

/** Only drafts may be deleted; issued invoices stay on record. */
export function canDeleteInvoice(status: Status | undefined): boolean {
    return !status || status === "draft";
}
