/**
 * Units of measure the database takes (enum attributes in appwrite.config.json).
 * Invoice lines and products refuse anything else, and a refused line used to
 * fail the whole request after the invoice itself was saved. Clients (the
 * phone, the AI connector, imports) can send "Std." or "Stk."; every write
 * maps the unit first, and an unknown word becomes "Stück".
 */
export const INVOICE_ITEM_UNITS = [
    "Stück", "Piece", "Stunde", "Hour", "Tag", "Day", "Monat", "Month", "Pauschal", "Flat",
    "kg", "Kg", "Liter", "L", "m²", "m", "Pack", "Box",
] as const;
export type InvoiceItemUnit = (typeof INVOICE_ITEM_UNITS)[number];

export const PRODUCT_UNITS = [
    "Stück", "Piece", "Stunde", "Hour", "Tag", "Day", "Monat", "Month", "Pauschal", "Flat",
    "kg", "Liter", "m²", "m",
] as const satisfies readonly InvoiceItemUnit[];
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const DEFAULT_UNIT = "Stück";

const ITEM_EXACT = new Set<string>(INVOICE_ITEM_UNITS);

const WORDS: Record<string, InvoiceItemUnit> = {
    stk: "Stück", st: "Stück", stueck: "Stück", stuck: "Stück", "stück": "Stück", "stücke": "Stück", stuecke: "Stück",
    pcs: "Stück", pc: "Stück", piece: "Piece", pieces: "Piece",
    std: "Stunde", stunde: "Stunde", stunden: "Stunde", h: "Stunde", hour: "Hour", hours: "Hour",
    tag: "Tag", tage: "Tag", tg: "Tag", day: "Day", days: "Day",
    monat: "Monat", monate: "Monat", mon: "Monat", mo: "Monat", month: "Month", months: "Month",
    pauschal: "Pauschal", pausch: "Pauschal", psch: "Pauschal", pauschale: "Pauschal", flat: "Flat", flatrate: "Flat",
    kg: "kg", kilo: "kg", kilogramm: "kg",
    l: "Liter", ltr: "Liter", liter: "Liter", litre: "Liter",
    m2: "m²", "m²": "m²", qm: "m²", sqm: "m²", quadratmeter: "m²",
    m: "m", meter: "m", metre: "m", lfm: "m",
    pack: "Pack", packung: "Pack", pkg: "Pack", pck: "Pack",
    box: "Box", karton: "Box",
};

/** The unit as an invoice line stores it. */
export function invoiceItemUnit(unit: unknown): InvoiceItemUnit {
    const raw = typeof unit === "string" ? unit.trim() : "";
    if (ITEM_EXACT.has(raw)) return raw as InvoiceItemUnit;
    const key = raw.toLowerCase().replace(/[.\s]+/g, "");
    return WORDS[key] ?? DEFAULT_UNIT;
}

const PRODUCT_FROM_ITEM: Partial<Record<InvoiceItemUnit, ProductUnit>> = { Kg: "kg", L: "Liter", Pack: "Stück", Box: "Stück" };

/** The unit as a product stores it (a shorter list than invoice lines). */
export function productUnit(unit: unknown): ProductUnit {
    const line = invoiceItemUnit(unit);
    return PRODUCT_FROM_ITEM[line] ?? (line as ProductUnit);
}
