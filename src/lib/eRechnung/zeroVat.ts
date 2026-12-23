/**
 * Why an invoice line carries 0 % VAT. EN 16931 has a different VAT category
 * for each of these cases (BT-118/BT-151), so the rate alone is not enough.
 * Kleinunternehmer (§ 19 UStG) are not listed: that follows from the company
 * settings and always wins.
 */
export const ZERO_VAT_REASONS = [
    "reverse_charge",
    "intra_eu_supply",
    "export",
    "outside_scope",
    "zero_rated",
    "exempt",
] as const;
export type ZeroVatReason = (typeof ZERO_VAT_REASONS)[number];

export interface ZeroVat {
    reason: ZeroVatReason;
    /** Legal basis named by the user, e.g. "§ 4 Nr. 21 UStG". Only used with "exempt". */
    note?: string;
}

export function isZeroVatReason(value: unknown): value is ZeroVatReason {
    return typeof value === "string" && (ZERO_VAT_REASONS as readonly string[]).includes(value);
}

export interface VatCategory {
    /** UNTDID 5305 code (BT-118, BT-151). */
    code: "S" | "E" | "AE" | "K" | "G" | "O" | "Z";
    /** BT-120. Required for every category except S and Z, which must not have one. */
    reasonText?: string;
    /** BT-121, CEF VATEX code list. */
    reasonCode?: string;
}

export const SMALL_BUSINESS_REASON = "Kein Ausweis von Umsatzsteuer, da Kleinunternehmer gemäß § 19 UStG";
const EXEMPT_TEXT = "Steuerbefreite Leistung";

const CATEGORIES: Record<Exclude<ZeroVatReason, "exempt">, VatCategory> = {
    // § 14a Abs. 1 and 5 UStG prescribe these exact words.
    reverse_charge: { code: "AE", reasonText: "Steuerschuldnerschaft des Leistungsempfängers", reasonCode: "VATEX-EU-AE" },
    intra_eu_supply: { code: "K", reasonText: "Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b UStG)", reasonCode: "VATEX-EU-IC" },
    export: { code: "G", reasonText: "Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1 Buchst. a UStG)", reasonCode: "VATEX-EU-G" },
    outside_scope: { code: "O", reasonText: "Nicht im Inland steuerbare Leistung", reasonCode: "VATEX-EU-O" },
    zero_rated: { code: "Z" },
};

/**
 * VAT category of a line or VAT breakdown. A 0 % line without a stored reason
 * (invoices from before this field) stays "E" with a general text.
 */
export function vatCategory(rate: number, isSmallBusiness: boolean | undefined, zeroVat: ZeroVat | undefined): VatCategory {
    if (rate !== 0) return { code: "S" };
    if (isSmallBusiness) return { code: "E", reasonText: SMALL_BUSINESS_REASON };
    if (!zeroVat || zeroVat.reason === "exempt") return { code: "E", reasonText: zeroVat?.note || EXEMPT_TEXT };
    return CATEGORIES[zeroVat.reason];
}

export function hasZeroVatLine(items: ReadonlyArray<{ tax_rate_percent: number }> | null | undefined): boolean {
    return (items ?? []).some((item) => Number(item.tax_rate_percent) === 0);
}

/** The reason that applies to this invoice, or undefined when none is needed or stored. */
export function effectiveZeroVat(
    items: ReadonlyArray<{ tax_rate_percent: number }> | null | undefined,
    isSmallBusiness: boolean | undefined,
    zeroVat: ZeroVat | undefined,
): ZeroVat | undefined {
    return !isSmallBusiness && hasZeroVatLine(items) ? zeroVat : undefined;
}

/** A 0 % line whose reason was never chosen. */
export function isZeroVatReasonMissing(
    items: ReadonlyArray<{ tax_rate_percent: number }> | null | undefined,
    isSmallBusiness: boolean | undefined,
    zeroVat: ZeroVat | undefined,
): boolean {
    return !isSmallBusiness && hasZeroVatLine(items) && !zeroVat;
}

/** The note printed on the invoice; null for invoices without a stored reason, which stay as they were. */
export function zeroVatNotice(zeroVat: ZeroVat | undefined, language: "de" | "en" = "de"): string | null {
    if (!zeroVat) return null;
    const german = zeroVat.reason === "zero_rated"
        ? "Umsatzsteuersatz 0 % (§ 12 Abs. 3 UStG)"
        : vatCategory(0, false, zeroVat).reasonText!;
    if (language !== "en") return `${german}.`;
    // The German wording stays: it is what § 14a UStG asks for.
    const english: Record<ZeroVatReason, string | null> = {
        reverse_charge: "Reverse charge",
        intra_eu_supply: "VAT-exempt intra-Community supply",
        export: "VAT-exempt export",
        outside_scope: "Not subject to German VAT",
        zero_rated: "Zero-rated",
        exempt: zeroVat.note ? null : "Exempt from VAT",
    };
    const label = english[zeroVat.reason];
    return label ? `${label}: ${german}.` : `${german}.`;
}

/** The reason for 0 % VAT from tool arguments; a note alone means "other exemption". */
export function zeroVatInput(args: { zero_vat_reason?: ZeroVatReason; zero_vat_note?: string }): ZeroVat | undefined {
    const note = args.zero_vat_note?.trim();
    const reason = args.zero_vat_reason ?? (note ? "exempt" : undefined);
    return reason ? { reason, ...(note && reason === "exempt" ? { note } : {}) } : undefined;
}
