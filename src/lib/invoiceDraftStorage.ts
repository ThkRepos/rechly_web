import type { EInvoiceData } from "@/lib/eRechnung/identifiers";
import type { InvoiceLineItem } from "@/lib/invoiceForm";
import type { PriceMode } from "@/lib/currencyUtils";

/**
 * Unsaved state of the "new invoice" form, kept in the browser so an
 * accidental reload or navigation does not throw the work away.
 *
 * Stored in sessionStorage on purpose: it survives reloads within the tab
 * and is gone once the tab is closed, so no invoice data is left behind on
 * a shared computer.
 */
export interface StoredInvoiceDraft {
    version: 1;
    /** ISO timestamp of the last save. */
    savedAt: string;
    step: number;
    clientId?: string;
    lineItems: InvoiceLineItem[];
    priceMode: PriceMode;
    /** YYYY-MM-DD */
    invoiceDate?: string;
    /** YYYY-MM-DD */
    dueDate?: string;
    /** Only present when the number was typed by the user. */
    invoiceNumber?: string;
    purchaseOrderRef?: string;
    /** YYYY-MM-DD */
    deliveryDateStart?: string;
    /** YYYY-MM-DD */
    deliveryDateEnd?: string;
    notes?: string;
    paymentTerms?: string;
    skontoPercent?: number | null;
    skontoDays?: number | null;
    eInvoice?: EInvoiceData;
}

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const KEY_PREFIX = "rechly:invoice-draft:";

const draftKey = (userId: string) => `${KEY_PREFIX}${userId}`;

/** A draft is only worth keeping once a client or a position was entered. */
export function hasDraftContent(
    draft: Pick<StoredInvoiceDraft, "clientId" | "lineItems">,
): boolean {
    return Boolean(draft.clientId) || draft.lineItems.length > 0;
}

export function saveInvoiceDraft(
    storage: DraftStorage,
    userId: string,
    draft: StoredInvoiceDraft,
): void {
    try {
        storage.setItem(draftKey(userId), JSON.stringify(draft));
    } catch {
        // Storage full or disabled: the form keeps working without a backup.
    }
}

export function clearInvoiceDraft(storage: DraftStorage, userId: string): void {
    try {
        storage.removeItem(draftKey(userId));
    } catch {
        // Nothing to clean up when storage is unavailable.
    }
}

const isLineItem = (value: unknown): value is InvoiceLineItem => {
    if (!value || typeof value !== "object") return false;
    const item = value as Record<string, unknown>;
    return (
        typeof item.key === "string" &&
        typeof item.description === "string" &&
        typeof item.quantity === "number" &&
        typeof item.price === "number" &&
        typeof item.unit_of_measure === "string" &&
        typeof item.tax_rate_percent === "number"
    );
};

/** Returns the stored draft, or null when there is none or it is unusable. */
export function loadInvoiceDraft(
    storage: DraftStorage,
    userId: string,
): StoredInvoiceDraft | null {
    let raw: string | null;
    try {
        raw = storage.getItem(draftKey(userId));
    } catch {
        return null;
    }
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as Partial<StoredInvoiceDraft> | null;
        if (
            !parsed ||
            parsed.version !== 1 ||
            typeof parsed.savedAt !== "string" ||
            !Array.isArray(parsed.lineItems) ||
            !parsed.lineItems.every(isLineItem)
        ) {
            return null;
        }
        const draft = {
            ...parsed,
            step: typeof parsed.step === "number" ? Math.min(Math.max(parsed.step, 0), 2) : 0,
            priceMode: parsed.priceMode === "gross" ? "gross" : "net",
        } as StoredInvoiceDraft;
        return hasDraftContent(draft) ? draft : null;
    } catch {
        return null;
    }
}
