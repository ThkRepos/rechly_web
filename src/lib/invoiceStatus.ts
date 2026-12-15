import type { Invoice } from "@/types";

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
    invoices: ReadonlyArray<OverdueFields & Pick<Invoice, "total_gross">>,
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
            summary.paidAmount += amount;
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

/** Only drafts may be deleted; issued invoices stay on record. */
export function canDeleteInvoice(status: Status | undefined): boolean {
    return !status || status === "draft";
}
