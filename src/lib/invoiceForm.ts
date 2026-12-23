import type { EInvoiceData } from "@/lib/eRechnung/identifiers";
import { parseEInvoiceData, parseGTIN } from "@/lib/eRechnung/identifiers";
import { formatDateGerman } from "@/lib/dateUtils";
import type { InvoiceFormData, InvoiceItemFormData } from "@/types";
import {
    displayUnitPrice,
    storedUnitPrice,
    type PriceMode,
} from "@/lib/currencyUtils";

/**
 * Line item as edited in the invoice create form.
 * Extracted from invoices/create/page.tsx for reuse and testing.
 */
export interface InvoiceLineItem {
    gtin?: string;
    key: string;
    description: string;
    service_summary?: string;
    quantity: number;
    unit_of_measure: string;
    price: number;
    tax_rate_percent: number;
    discount_percent: number;
    /** Linked catalog product (kept for traceability, not required). */
    product_id?: string;
    /** Optional per-item service period (YYYY-MM-DD). Omitted when unset. */
    service_date_start?: string;
    service_date_end?: string;
}

export type InvoiceDraftError = "missing-client" | "missing-items";

/**
 * Guard checks shown before submit (mirrors the UI error messages).
 */
export function validateInvoiceDraft(
    clientId: string | undefined,
    itemCount: number,
): InvoiceDraftError | null {
    if (!clientId) return "missing-client";
    if (itemCount === 0) return "missing-items";
    return null;
}

export type LineItemIssue = "missing-description" | "invalid-quantity";

/**
 * Problems per line item, keyed by the item key. Items without problems
 * are not listed, so an empty object means every position is complete.
 */
export function validateLineItems(
    items: ReadonlyArray<Pick<InvoiceLineItem, "key" | "description" | "quantity">>,
): Record<string, LineItemIssue[]> {
    const issues: Record<string, LineItemIssue[]> = {};
    for (const item of items) {
        const found: LineItemIssue[] = [];
        if (!item.description.trim()) found.push("missing-description");
        if (!Number.isFinite(item.quantity) || item.quantity <= 0) found.push("invalid-quantity");
        if (found.length > 0) issues[item.key] = found;
    }
    return issues;
}

/**
 * Which invoice number to submit. An auto-filled preview number the user
 * never edited is sent empty so the server allocates the next free number;
 * sending the preview as an explicit number can collide with an existing
 * invoice ("number already taken") when the stored counter lags behind.
 * Explicit user input and the existing number of a draft being edited are
 * always submitted as-is.
 */
export function resolveSubmittedInvoiceNumber(args: {
    invoiceNumber: string;
    numberTouched: boolean;
    isEdit: boolean;
}): string {
    if (args.isEdit || args.numberTouched) return args.invoiceNumber.trim();
    return "";
}

export interface BuildInvoiceFormDataArgs {
    clientId: string;
    eInvoice: EInvoiceData | undefined;
    invoiceNumber: string;
    /** Already formatted as YYYY-MM-DD */
    issueDate: string;
    /** Already formatted as YYYY-MM-DD */
    dueDate: string;
    notes?: string;
    paymentTerms?: string;
    skontoPercent?: number | null;
    skontoDays?: number | null;
    purchaseOrderRef?: string;
    /** Optional overall service period (YYYY-MM-DD). */
    deliveryDateStart?: string;
    deliveryDateEnd?: string;
    lineItems: InvoiceLineItem[];
    /** Line item prices in form state are always net; this only tells the server how to total them. */
    priceMode?: PriceMode;
}

/**
 * Net price to keep when a line's tax rate changes. In gross mode the
 * entered gross price stays fixed and the net price is re-derived; in net
 * mode the net price is unchanged.
 */
export function retaxLinePrice(
    netPrice: number,
    oldRate: number,
    newRate: number,
    mode: PriceMode,
): number {
    if (mode !== "gross") return netPrice;
    return storedUnitPrice(displayUnitPrice(netPrice, oldRate, "gross"), newRate, "gross");
}

/**
 * Build the API payload from form state. Pure function — date formatting
 * stays in the component (dayjs), everything else is testable here.
 */
export function buildInvoiceFormData({
    clientId,
    eInvoice,
    invoiceNumber,
    issueDate,
    dueDate,
    notes,
    paymentTerms,
    skontoPercent,
    skontoDays,
    purchaseOrderRef,
    deliveryDateStart,
    deliveryDateEnd,
    lineItems,
    priceMode,
}: BuildInvoiceFormDataArgs): InvoiceFormData {
    const items: InvoiceItemFormData[] = lineItems.map((item) => ({
        gtin: parseGTIN(item.gtin),
        ...(item.product_id ? { product_id: item.product_id } : {}),
        description: item.description,
        quantity: item.quantity,
        unit_of_measure: item.unit_of_measure,
        price: item.price,
        tax_rate_percent: item.tax_rate_percent,
        discount_percent: item.discount_percent,
        ...(item.service_date_start ? { service_date_start: item.service_date_start } : {}),
        ...(item.service_date_end ? { service_date_end: item.service_date_end } : {}),
    }));

    return {
        client_id: clientId,
        e_invoice:
            eInvoice === undefined
                ? undefined
                : {
                      ...parseEInvoiceData(eInvoice),
                      // An explicitly cleared buyer ID must not reapply the customer default.
                      ...(Object.hasOwn(eInvoice, "buyer_identifier")
                          ? {
                                buyer_identifier: eInvoice.buyer_identifier || {
                                    value: "",
                                },
                            }
                          : {}),
                  },
        invoice_number: invoiceNumber,
        issue_date: issueDate,
        due_date: dueDate,
        notes: notes || undefined,
        payment_terms: paymentTerms || undefined,
        // null removes a Skonto the draft had before.
        skonto_percent: skontoPercent ?? null,
        skonto_days: skontoDays ?? null,
        purchase_order_ref: purchaseOrderRef?.trim() || undefined,
        ...(deliveryDateStart ? { delivery_date_start: deliveryDateStart } : {}),
        ...(deliveryDateEnd ? { delivery_date_end: deliveryDateEnd } : {}),
        price_mode: priceMode === "gross" ? "gross" : "net",
        items,
    };
}

/**
 * Human-readable service period for display ("05.01.2025 – 12.01.2025",
 * single date if start equals end, fallback to a legacy delivery date).
 * Returns null when nothing usable is present.
 *
 * Appwrite datetime attributes may carry a time component
 * ("2026-11-01T00:00:00.000Z"); values are normalized to the calendar
 * day so backend timezones can never shift the displayed date.
 */
export function formatServicePeriod(
    start?: string | null,
    end?: string | null,
    fallback?: string | null,
): string | null {
    const toDay = (d: unknown): string | undefined => {
        if (typeof d !== "string") return undefined;
        const day = d.length > 10 ? d.slice(0, 10) : d;
        return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined;
    };
    const s = toDay(start);
    const e = toDay(end);
    if (s && e) {
        return s === e
            ? formatDateGerman(s)
            : `${formatDateGerman(s)} – ${formatDateGerman(e)}`;
    }
    if (s) return `${formatDateGerman(s)} – …`;
    if (e) return `… – ${formatDateGerman(e)}`;
    const f = toDay(fallback);
    if (f) return formatDateGerman(f);
    return null;
}

/** True when at least one line item carries its own service date. */
export function hasItemServicePeriod(
    items?: ReadonlyArray<{ service_date_start?: string | null; service_date_end?: string | null }> | null,
): boolean {
    return (items ?? []).some((item) => Boolean(formatServicePeriod(item.service_date_start, item.service_date_end)));
}

/**
 * Compute the overall service period from per-item service dates.
 * Returns the earliest start and latest end found, or null when no
 * item carries usable dates. Used by "aus Positionen übernehmen".
 */
export function summarizeServicePeriod(
    items: ReadonlyArray<Pick<InvoiceLineItem, "service_date_start" | "service_date_end">>,
): { start: string; end: string } | null {
    const starts = items
        .map((item) => item.service_date_start)
        .filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d));
    const ends = items
        .map((item) => item.service_date_end)
        .filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (starts.length === 0 && ends.length === 0) {
        return null;
    }
    const sortedStarts = [...starts].sort();
    const sortedEnds = [...ends].sort();
    const start = sortedStarts[0] ?? sortedEnds[0];
    const end = sortedEnds[sortedEnds.length - 1] ?? sortedStarts[sortedStarts.length - 1];
    if (start > end) {
        return { start: end, end: start };
    }
    return { start, end };
}
