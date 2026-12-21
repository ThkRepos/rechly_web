import QRCode from "qrcode";
import type { InvoiceItem, InvoiceWithDetails, UserCompany } from "@/types";
import { buildGirocodePayload } from "@/lib/girocode";
import { calculateInvoiceTotals, type CurrencyRounding, type PriceMode } from "@/lib/currencyUtils";

export const ZUGFERD_BRAND_COLORS = {
    primary: "#2855d9",
    text: "#000000",
    textSecondary: "#333333",
    textMuted: "#666666",
    tableHeaderBg: "#f5f5f5",
    notesBg: "#f9f9f9",
    borderLight: "#eeeeee",
    borderMedium: "#dddddd",
} as const;

export interface TotalsRowLayout {
    kind: "subtotal" | "vat";
    label: string;
    value: string;
    y: number;
    height: number;
    fontSize: number;
    bold: false;
}

export interface GrandTotalLayout {
    label: string;
    value: string;
    y: number;
    height: number;
    fontSize: number;
    bold: true;
}

export interface TotalsLayout {
    pageBreakBefore: boolean;
    rows: TotalsRowLayout[];
    dividerY: number;
    dividerHeight: number;
    grandTotal: GrandTotalLayout;
    endY: number;
}

export interface TotalsLayoutInput {
    startY: number;
    pageBottomY: number;
    newPageStartY: number;
    subtotal: number;
    totalVat: number;
    totalGross: number;
    items: Pick<InvoiceItem, "quantity" | "price" | "discount_percent" | "tax_rate_percent">[];
    isSmallBusiness?: boolean;
    priceMode?: PriceMode;
    /** Rounding rule of the stored totals (see documentRounding). */
    rounding?: CurrencyRounding;
    measureRowHeight: (
        label: string,
        value: string,
        font: "regular" | "bold",
        fontSize: number,
    ) => number;
    rowGap?: number;
    dividerTopGap?: number;
    dividerHeight?: number;
    dividerBottomGap?: number;
    bottomPadding?: number;
    regularFontSize?: number;
    grandTotalFontSize?: number;
}

export function formatGermanAmount(n: number): string {
    return new Intl.NumberFormat("de-DE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(n);
}

export function formatTaxRate(rate: number): string {
    return Number.isInteger(rate)
        ? String(rate)
        : new Intl.NumberFormat("de-DE", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 2,
          }).format(rate);
}

export interface VatRowSummary {
    rate: number | null;
    label: string;
    amount: number;
}

/**
 * Compute human-readable VAT rows for the totals block.
 * - Multiple distinct tax rates -> one row per rate sorted descending (e.g. 19 %, 7 %).
 * - Single tax rate -> one row labeled with the rate using the invoice's authoritative total_vat.
 * - Small business with 0 % VAT -> single 0 % row ("MwSt. (0 %):").
 */
export function buildVatSummaryRows(
    items: Pick<InvoiceItem, "quantity" | "price" | "discount_percent" | "tax_rate_percent">[],
    totalVat: number,
    isSmallBusiness?: boolean,
    priceMode: PriceMode = "net",
    rounding: CurrencyRounding = "commercial",
): VatRowSummary[] {
    if (isSmallBusiness) {
        return [{ rate: 0, label: "MwSt. (0 %):", amount: 0 }];
    }

    // The same per-rate sums of the rounded line VAT that were stored with the
    // invoice and go into the XRechnung breakdown, so the rows add up to the
    // stored total VAT.
    const breakdown = calculateInvoiceTotals(
        items.map((item) => ({
            quantity: item.quantity,
            price: item.price,
            tax_rate_percent: item.tax_rate_percent ?? 0,
            discount_percent: item.discount_percent || 0,
        })),
        priceMode,
        rounding,
    ).vatBreakdown;
    if (breakdown.length === 0) {
        return [{ rate: null, label: "MwSt. gesamt:", amount: totalVat }];
    }
    if (breakdown.length === 1) {
        return [{ rate: breakdown[0].rate, label: `MwSt. (${formatTaxRate(breakdown[0].rate)} %):`, amount: totalVat }];
    }
    return breakdown.map(({ rate, amount }) => ({
        rate,
        label: `MwSt. (${formatTaxRate(rate)} %):`,
        amount,
    }));
}

/**
 * Pure layout calculator for the ZUGFeRD PDF totals block.
 * Positions every row, the horizontal divider, and the grand total strictly from
 * measured text heights so the divider can never intersect VAT text.
 */
export function computeTotalsLayout(input: TotalsLayoutInput): TotalsLayout {
    const rowGap = input.rowGap ?? 5;
    const dividerTopGap = input.dividerTopGap ?? 7;
    const dividerHeight = input.dividerHeight ?? 2;
    const dividerBottomGap = input.dividerBottomGap ?? 8;
    const bottomPadding = input.bottomPadding ?? 16;
    const regularFontSize = input.regularFontSize ?? 9.5;
    const grandTotalFontSize = input.grandTotalFontSize ?? 11.5;

    const vatRows = buildVatSummaryRows(
        input.items,
        input.totalVat,
        input.isSmallBusiness,
        input.priceMode,
        input.rounding,
    );

    const rawRows: Array<{ kind: "subtotal" | "vat"; label: string; value: string; height: number }> = [
        {
            kind: "subtotal",
            label: "Nettobetrag:",
            value: `€ ${formatGermanAmount(input.subtotal)}`,
            height: 0,
        },
        ...vatRows.map((row) => ({
            kind: "vat" as const,
            label: row.label,
            value: `€ ${formatGermanAmount(row.amount)}`,
            height: 0,
        })),
    ];

    for (const row of rawRows) {
        row.height = Math.max(
            regularFontSize,
            input.measureRowHeight(row.label, row.value, "regular", regularFontSize),
        );
    }

    const grandLabel = "Gesamtbetrag:";
    const grandValue = `€ ${formatGermanAmount(input.totalGross)}`;
    const grandHeight = Math.max(
        grandTotalFontSize,
        input.measureRowHeight(grandLabel, grandValue, "bold", grandTotalFontSize),
    );

    const layoutAt = (originY: number, pageBreakBefore: boolean): TotalsLayout => {
        let cursorY = originY;
        const rows: TotalsRowLayout[] = rawRows.map((row, idx) => {
            const y = cursorY;
            cursorY += row.height + (idx < rawRows.length - 1 ? rowGap : 0);
            return {
                kind: row.kind,
                label: row.label,
                value: row.value,
                y,
                height: row.height,
                fontSize: regularFontSize,
                bold: false,
            };
        });

        const dividerY = cursorY + dividerTopGap;
        const grandY = dividerY + dividerHeight + dividerBottomGap;
        const endY = grandY + grandHeight + bottomPadding;

        return {
            pageBreakBefore,
            rows,
            dividerY,
            dividerHeight,
            grandTotal: {
                label: grandLabel,
                value: grandValue,
                y: grandY,
                height: grandHeight,
                fontSize: grandTotalFontSize,
                bold: true,
            },
            endY,
        };
    };

    const initial = layoutAt(input.startY, false);
    const visualBottom = initial.grandTotal.y + initial.grandTotal.height;
    if (visualBottom > input.pageBottomY) {
        return layoutAt(input.newPageStartY, true);
    }
    return initial;
}

/**
 * Determine whether a ZUGFeRD invoice should render a GiroCode (EPC069-12) QR code
 * and return its payload, or null when omitted (paid/cancelled/credit note/missing IBAN/non-positive).
 */
export function resolveZugferdGirocodePayload(
    invoice: Pick<InvoiceWithDetails, "status" | "correction_type" | "total_gross" | "invoice_number">,
    company: Pick<UserCompany, "name" | "bank_iban" | "bank_bic">,
): string | null {
    if (invoice.status === "paid" || invoice.status === "cancelled") {
        return null;
    }
    if (invoice.correction_type) {
        return null;
    }
    if (!company.bank_iban || !(invoice.total_gross > 0)) {
        return null;
    }
    return buildGirocodePayload({
        name: company.name,
        iban: company.bank_iban,
        bic: company.bank_bic,
        amount: invoice.total_gross,
        reference: `Rechnung ${invoice.invoice_number}`,
    });
}

export interface QrRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface VectorQrLayout {
    moduleCount: number;
    rects: QrRect[];
}

/**
 * Convert an EPC QR payload into PDF/A-3b-safe vector rectangles (merged horizontal runs,
 * zero alpha/transparency/SMask).
 */
export function buildVectorQrRects(
    payload: string,
    originX: number,
    originY: number,
    sizePt: number,
    quietZoneModules = 2,
): VectorQrLayout {
    const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const totalModules = count + quietZoneModules * 2;
    const cellSize = sizePt / totalModules;
    const rects: QrRect[] = [];

    for (let row = 0; row < count; row++) {
        let col = 0;
        while (col < count) {
            if (!qr.modules.get(row, col)) {
                col++;
                continue;
            }
            const startCol = col;
            while (col < count && qr.modules.get(row, col)) {
                col++;
            }
            rects.push({
                x: originX + (startCol + quietZoneModules) * cellSize,
                y: originY + (row + quietZoneModules) * cellSize,
                width: (col - startCol) * cellSize,
                height: cellSize,
            });
        }
    }

    return { moduleCount: count, rects };
}
