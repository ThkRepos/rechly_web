/**
 * Currency Utilities - Shared with mobile app logic
 */

/**
 * Amounts that round to zero are shown as plain zero, never as "-0,00 €"
 * (floating point sums such as 0.1 + 0.2 - 0.3 leave a tiny negative rest).
 */
const withoutNegativeZero = (amount: number): number =>
    Math.abs(amount) < 0.005 ? 0 : amount;

/**
 * Format currency in German format (1.234,56 €)
 */
export const formatCurrencyGerman = (value: number): string => {
    const amount = withoutNegativeZero(value);
    try {
        return new Intl.NumberFormat("de-DE", {
            style: "currency",
            currency: "EUR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(amount);
    } catch (error) {
        console.error("Error formatting currency:", error);
        return `${amount.toFixed(2)} €`;
    }
};

/**
 * Amount with German separators and two decimals, without the € sign
 * (for text such as "1.234,56 €" where the sign is written separately).
 */
export const formatAmountGerman = (value: number): string =>
    withoutNegativeZero(value).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Quantity with German separators ("12,5", "1.000"), matching the German amounts
 * next to it. Up to four decimals, no trailing zeros.
 */
export const formatQuantity = (value: number): string =>
    Number.isFinite(Number(value))
        ? Number(value).toLocaleString("de-DE", { maximumFractionDigits: 4 })
        : String(value ?? "");

/**
 * Format currency in English format (€1,234.56)
 */
export const formatCurrencyEnglish = (value: number): string => {
    const amount = withoutNegativeZero(value);
    try {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "EUR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(amount);
    } catch (error) {
        console.error("Error formatting currency:", error);
        return `€${amount.toFixed(2)}`;
    }
};

/**
 * Format currency based on locale
 */
export const formatCurrency = (
    amount: number,
    locale: string = "de"
): string => {
    if (locale === "de" || locale === "de-DE") {
        return formatCurrencyGerman(amount);
    }
    return formatCurrencyEnglish(amount);
};

/**
 * Calculate percentage of amount
 */
export const calculatePercentage = (
    amount: number,
    percentage: number
): number => {
    return (amount * percentage) / 100;
};

/**
 * Calculate VAT amount
 */
export const calculateVAT = (netAmount: number, vatRate: number): number => {
    return calculatePercentage(netAmount, vatRate);
};

/**
 * Round to 2 decimal places (for currency)
 */
export const roundCurrency = (amount: number): number => {
    return Math.round(amount * 100) / 100;
};

/**
 * How unit prices are entered and shown on a document.
 * - "net": the unit price is net, VAT is added per line (default).
 * - "gross": the user enters gross unit prices; the gross line totals are
 *   authoritative and net/VAT are derived from them per line.
 *
 * Stored `price` values are always NET unit prices in both modes, so every
 * consumer that reads `price` as net (XRechnung/ZUGFeRD XML, DATEV, stats)
 * keeps working. In gross mode the net price is kept unrounded so the
 * entered gross price can be recovered exactly with `grossUnitPrice`.
 */
export type PriceMode = "net" | "gross";

export const normalizePriceMode = (value: unknown): PriceMode =>
    value === "gross" ? "gross" : "net";

const round4 = (amount: number): number => Math.round(amount * 10000) / 10000;

/** Gross unit price for a stored net unit price (4 decimals). */
export const grossUnitPrice = (netPrice: number, taxRate: number): number =>
    round4(netPrice * (1 + taxRate / 100));

/** Net unit price (unrounded) for an entered gross unit price. */
export const netUnitPriceFromGross = (grossPrice: number, taxRate: number): number =>
    grossPrice / (1 + taxRate / 100);

/** Unit price as the user sees and edits it in the given mode. */
export const displayUnitPrice = (netPrice: number, taxRate: number, mode: PriceMode): number =>
    mode === "gross" ? grossUnitPrice(netPrice, taxRate) : netPrice;

/** Stored net unit price for a price the user entered in the given mode. */
export const storedUnitPrice = (enteredPrice: number, taxRate: number, mode: PriceMode): number =>
    mode === "gross" ? netUnitPriceFromGross(enteredPrice, taxRate) : enteredPrice;

export interface LineItemTotals {
    /** Net amount before discount. */
    subtotal: number;
    /** Net discount amount. */
    discountAmount: number;
    /** Net line amount (EN 16931 BT-131). */
    netAfterDiscount: number;
    taxAmount: number;
    /** Gross line amount. */
    total: number;
    /** Unit price as shown in the given mode (net or gross). */
    displayUnitPrice: number;
    /** Line total as shown in the given mode (net or gross, after discount). */
    displayTotal: number;
}

/**
 * Calculate line item totals. `price` is always the stored NET unit price.
 * In gross mode the gross line total is computed from the gross unit price
 * first and net/VAT are derived from it, so the document total matches the
 * gross prices the user entered to the cent.
 */
export const calculateLineItemTotals = (
    quantity: number,
    price: number,
    taxRate: number,
    discountPercent: number = 0,
    mode: PriceMode = "net"
): LineItemTotals => {
    if (mode === "gross") {
        const factor = 1 + taxRate / 100;
        const unitGross = grossUnitPrice(price, taxRate);
        const grossSubtotal = roundCurrency(quantity * unitGross);
        const grossDiscount = roundCurrency(
            calculatePercentage(grossSubtotal, discountPercent)
        );
        const total = roundCurrency(grossSubtotal - grossDiscount);
        const netAfterDiscount = roundCurrency(total / factor);
        const taxAmount = roundCurrency(total - netAfterDiscount);
        const subtotal = roundCurrency(grossSubtotal / factor);
        const discountAmount = roundCurrency(subtotal - netAfterDiscount);
        return {
            subtotal,
            discountAmount,
            netAfterDiscount,
            taxAmount,
            total,
            displayUnitPrice: unitGross,
            displayTotal: total,
        };
    }

    const subtotal = roundCurrency(quantity * price);
    const discountAmount = roundCurrency(
        calculatePercentage(subtotal, discountPercent)
    );
    const netAfterDiscount = roundCurrency(subtotal - discountAmount);
    const taxAmount = roundCurrency(calculateVAT(netAfterDiscount, taxRate));
    const total = roundCurrency(netAfterDiscount + taxAmount);

    return {
        subtotal,
        discountAmount,
        netAfterDiscount,
        taxAmount,
        total,
        displayUnitPrice: price,
        displayTotal: netAfterDiscount,
    };
};

/**
 * Line total as printed on a document: net when the prices are net, gross
 * when they are gross, so the column matches the unit price next to it and
 * the net lines add up to the Nettobetrag.
 */
export const documentLineTotal = (
    item: {
        quantity?: number | null;
        price?: number | null;
        tax_rate_percent?: number | null;
        discount_percent?: number | null;
    },
    mode: unknown = "net"
): number =>
    calculateLineItemTotals(
        Number(item.quantity ?? 0) || 0,
        Number(item.price ?? 0) || 0,
        Number(item.tax_rate_percent ?? 0) || 0,
        Number(item.discount_percent ?? 0) || 0,
        normalizePriceMode(mode)
    ).displayTotal;

/**
 * Calculate invoice totals from line items
 */
export interface InvoiceTotals {
    subtotal: number;
    totalDiscount: number;
    netAfterDiscount: number;
    /** VAT per rate; `net` is the taxable basis (sum of line net amounts). */
    vatBreakdown: { rate: number; amount: number; net: number }[];
    totalVAT: number;
    totalGross: number;
}

export const calculateInvoiceTotals = (
    items: Array<{
        quantity: number;
        price: number;
        tax_rate_percent: number;
        discount_percent: number;
    }>,
    mode: PriceMode = "net"
): InvoiceTotals => {
    let subtotal = 0;
    let totalDiscount = 0;
    let netAfterDiscount = 0;
    const vatByRate: Map<number, { amount: number; net: number }> = new Map();

    items.forEach((item) => {
        const itemCalc = calculateLineItemTotals(
            item.quantity,
            item.price,
            item.tax_rate_percent,
            item.discount_percent,
            mode
        );

        subtotal += itemCalc.subtotal;
        totalDiscount += itemCalc.discountAmount;
        netAfterDiscount += itemCalc.netAfterDiscount;

        // Accumulate VAT by rate
        const current = vatByRate.get(item.tax_rate_percent) || { amount: 0, net: 0 };
        vatByRate.set(item.tax_rate_percent, {
            amount: current.amount + itemCalc.taxAmount,
            net: current.net + itemCalc.netAfterDiscount,
        });
    });

    // Build VAT breakdown
    const vatBreakdown = Array.from(vatByRate.entries())
        .map(([rate, sums]) => ({
            rate,
            amount: roundCurrency(sums.amount),
            net: roundCurrency(sums.net),
        }))
        .sort((a, b) => b.rate - a.rate);

    const totalVAT = roundCurrency(
        vatBreakdown.reduce((sum, item) => sum + item.amount, 0)
    );

    const totalGross = roundCurrency(netAfterDiscount + totalVAT);

    return {
        subtotal: roundCurrency(subtotal),
        totalDiscount: roundCurrency(totalDiscount),
        netAfterDiscount: roundCurrency(netAfterDiscount),
        vatBreakdown,
        totalVAT,
        totalGross,
    };
};
