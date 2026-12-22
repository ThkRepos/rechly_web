import { daysOverdue } from "@/lib/invoiceStatus";
import type { Invoice, Offer } from "@/types";

type InvoiceInput = Pick<Invoice, "id" | "status" | "due_date" | "correction_type" | "invoice_number" | "total_gross"> & {
    client?: { name?: string } | null;
};
type OfferInput = Pick<Offer, "id" | "status" | "valid_until" | "offer_number" | "total_gross"> & {
    client?: { name?: string } | null;
};

export type DashboardTodo =
    | { kind: "overdue"; id: string; number: string; client: string; amount: number; days: number }
    | { kind: "dueSoon"; id: string; number: string; client: string; amount: number; days: number }
    | { kind: "offerExpiring"; id: string; number: string; client: string; amount: number; days: number }
    | { kind: "moreOverdue"; count: number; amount: number }
    | { kind: "drafts"; count: number }
    | { kind: "offersWaiting"; count: number; amount: number }
    | { kind: "bookingRequests"; count: number }
    | { kind: "unbilledTime"; amount: number };

const DAY = 86_400_000;
const dayNumber = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
/** Whole days from `today` to `day`; negative when `day` is in the past, NaN when it is no date. */
const daysUntil = (day: string | undefined, today: string): number =>
    day ? Math.round((dayNumber(day) - dayNumber(today)) / DAY) : Number.NaN;
const round2 = (value: number): number => Math.round(value * 100) / 100;

export interface DashboardTodoInput {
    invoices: ReadonlyArray<InvoiceInput>;
    offers?: ReadonlyArray<OfferInput>;
    pendingBookings?: number;
    unbilledTimeValue?: number;
    today: string;
    /** How many overdue invoices are listed one by one before the rest is summed up. */
    maxOverdue?: number;
    /** Invoices and quotes that fall due within this many days are listed. */
    soonDays?: number;
}

/**
 * What the business owner should look at today, most urgent first: money that
 * is late, money that falls due this week, quotes about to lapse, then the
 * things that are merely waiting (drafts, unanswered quotes, booking requests,
 * time that was worked and not billed).
 */
export function dashboardTodos({
    invoices,
    offers = [],
    pendingBookings = 0,
    unbilledTimeValue = 0,
    today,
    maxOverdue = 3,
    soonDays = 7,
}: DashboardTodoInput): DashboardTodo[] {
    const todos: DashboardTodo[] = [];
    const clientName = (entry: { client?: { name?: string } | null }) => entry.client?.name?.trim() || "";

    const overdue = invoices
        .map((invoice) => ({ invoice, days: daysOverdue(invoice, today) }))
        .filter((entry) => entry.days > 0 && entry.invoice.id)
        .sort((a, b) => b.days - a.days);
    for (const { invoice, days } of overdue.slice(0, maxOverdue)) {
        todos.push({ kind: "overdue", id: invoice.id!, number: invoice.invoice_number, client: clientName(invoice), amount: invoice.total_gross, days });
    }
    const rest = overdue.slice(maxOverdue);
    if (rest.length > 0) {
        todos.push({ kind: "moreOverdue", count: rest.length, amount: round2(rest.reduce((sum, entry) => sum + entry.invoice.total_gross, 0)) });
    }

    const dueSoon = invoices
        .filter((invoice) => invoice.status === "sent" && !invoice.correction_type && invoice.id)
        .map((invoice) => ({ invoice, days: daysUntil(invoice.due_date, today) }))
        .filter((entry) => entry.days >= 0 && entry.days <= soonDays)
        .sort((a, b) => a.days - b.days);
    for (const { invoice, days } of dueSoon.slice(0, 2)) {
        todos.push({ kind: "dueSoon", id: invoice.id!, number: invoice.invoice_number, client: clientName(invoice), amount: invoice.total_gross, days });
    }

    const waiting = offers.filter((offer) => offer.status === "sent");
    const expiring = waiting
        .filter((offer) => offer.id)
        .map((offer) => ({ offer, days: daysUntil(offer.valid_until, today) }))
        .filter((entry) => entry.days >= 0 && entry.days <= soonDays)
        .sort((a, b) => a.days - b.days);
    for (const { offer, days } of expiring.slice(0, 2)) {
        todos.push({ kind: "offerExpiring", id: offer.id!, number: offer.offer_number, client: clientName(offer), amount: offer.total_gross, days });
    }

    const drafts = invoices.filter((invoice) => invoice.status === "draft").length;
    if (drafts > 0) todos.push({ kind: "drafts", count: drafts });

    const stillWaiting = waiting.length - Math.min(expiring.length, 2);
    if (stillWaiting > 0) {
        const listed = new Set(expiring.slice(0, 2).map((entry) => entry.offer.id));
        const amount = waiting.filter((offer) => !listed.has(offer.id)).reduce((sum, offer) => sum + offer.total_gross, 0);
        todos.push({ kind: "offersWaiting", count: stillWaiting, amount: round2(amount) });
    }

    if (pendingBookings > 0) todos.push({ kind: "bookingRequests", count: pendingBookings });
    if (unbilledTimeValue >= 0.01) todos.push({ kind: "unbilledTime", amount: round2(unbilledTimeValue) });

    return todos;
}
