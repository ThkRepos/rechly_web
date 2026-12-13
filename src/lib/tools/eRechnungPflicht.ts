/**
 * E-Rechnungspflicht check (domestic B2B, Germany).
 *
 * Every threshold and date is a named constant with its legal source.
 * Statute texts were checked on gesetze-im-internet.de on 2026-12-12.
 * General information only: keine Steuer- oder Rechtsberatung.
 */

/**
 * § 27 Abs. 38 Satz 1 Nr. 2 UStG: for supplies in 2027 a non-e-invoice may
 * still be issued "wenn der Gesamtumsatz (§ 19 Absatz 2) … im vorangegangenen
 * Kalenderjahr nicht mehr als 800 000 Euro betragen hat". Exactly 800.000 €
 * is therefore still covered by the transition rule.
 */
export const E_INVOICE_TURNOVER_LIMIT_EUR = 800_000;

/** The year whose Gesamtumsatz decides the 2027 obligation (§ 27 Abs. 38 Nr. 2 UStG). */
export const E_INVOICE_TURNOVER_YEAR = 2026;

/** § 14 Abs. 1, 2 UStG i. V. m. § 27 Abs. 38 UStG: every domestic business must be able to receive e-invoices. */
export const E_INVOICE_RECEIVE_SINCE = "2025-01-01";

/** § 27 Abs. 38 Nr. 1 UStG ends on 31.12.2026: issuing duty for businesses above the limit. */
export const E_INVOICE_ISSUE_FROM_ABOVE_LIMIT = "2027-01-01";

/** § 27 Abs. 38 Nr. 2 UStG ends on 31.12.2027: issuing duty for all other businesses. */
export const E_INVOICE_ISSUE_FROM_ALL = "2028-01-01";

/** § 33 UStDV: invoices up to 250 € gross may always be "sonstige Rechnungen". */
export const SMALL_AMOUNT_INVOICE_LIMIT_EUR = 250;

/**
 * Supplies performed in 2025/2026 may still be invoiced without an e-invoice
 * until this date, according to a notice of the tax administration of
 * 03.12.2026 (reported by RSM Ebner Stolz, 10.12.2026; BMF FAQ, question 11).
 * TODO(owner): confirm against the BMF FAQ / original notice; the BMF site
 * could not be read automatically when this was written.
 */
export const LEGACY_SUPPLY_GRACE_UNTIL = "2027-06-30";

export type CustomerMix = "b2b" | "b2c" | "both";

export interface EInvoiceDutyInput {
    /** Gesamtumsatz 2026 in euros (§ 19 Abs. 2 UStG). */
    turnover2026: number;
    /** Kleinunternehmer under § 19 UStG. */
    isSmallBusiness: boolean;
    customers: CustomerMix;
}

export type IssueDuty =
    /** Must issue e-invoices to domestic business customers from `issueFrom`. */
    | "required"
    /** Kleinunternehmer: may always issue other invoices (§ 34a Satz 4 UStDV). */
    | "exempt_small_business"
    /** Only consumers as customers: the duty covers domestic B2B only. */
    | "not_applicable_b2c";

export interface EInvoiceDutyResult {
    issueDuty: IssueDuty;
    /** ISO date from which e-invoices must be issued; null when no duty applies. */
    issueFrom: string | null;
    /** True when the 2026 turnover is above the 800.000 € limit. */
    aboveTurnoverLimit: boolean;
    /** Every business must be able to receive e-invoices since this date. */
    receiveSince: string;
}

/**
 * Pure decision. Kleinunternehmer and B2C-only businesses have no issuing
 * duty; everyone else starts on 1 Jan 2027 (turnover above the limit) or
 * 1 Jan 2028. Receiving applies to all businesses since 1 Jan 2025.
 */
export function evaluateEInvoiceDuty(input: EInvoiceDutyInput): EInvoiceDutyResult {
    const turnover = Number.isFinite(input.turnover2026) ? Math.max(0, input.turnover2026) : 0;
    const aboveTurnoverLimit = turnover > E_INVOICE_TURNOVER_LIMIT_EUR;
    const base = { aboveTurnoverLimit, receiveSince: E_INVOICE_RECEIVE_SINCE };

    if (input.isSmallBusiness) return { ...base, issueDuty: "exempt_small_business", issueFrom: null };
    if (input.customers === "b2c") return { ...base, issueDuty: "not_applicable_b2c", issueFrom: null };
    return {
        ...base,
        issueDuty: "required",
        issueFrom: aboveTurnoverLimit ? E_INVOICE_ISSUE_FROM_ABOVE_LIMIT : E_INVOICE_ISSUE_FROM_ALL,
    };
}
