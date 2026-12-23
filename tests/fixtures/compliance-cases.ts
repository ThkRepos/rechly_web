import type { ZeroVat } from "../../src/lib/eRechnung/zeroVat";
import type { Client } from "../../src/types";
import { invoice, company } from "./identifier-invoice";

/** Synthetic cases only; no customer data is passed to external services. */
export function complianceCases() {
    const base = () => structuredClone({ invoice, company });
    const identifiers = base();
    const legacy = base();
    delete legacy.invoice.e_invoice;
    delete legacy.invoice.items[0].gtin;
    const exempt = base();
    exempt.company.is_small_business = true;
    delete exempt.company.vat_id;
    exempt.company.tax_number = "12/345/67890";
    Object.assign(exempt.invoice.items[0], { tax_rate_percent: 0, tax_amount: 0, total: 100 });
    Object.assign(exempt.invoice, { total_vat: 0, total_gross: 100 });
    const mixed = base();
    mixed.invoice.items.push({ ...mixed.invoice.items[0], description: "Reduced rate", tax_rate_percent: 7, tax_amount: 7, total: 107 });
    Object.assign(mixed.invoice, { subtotal: 200, total_vat: 26, total_gross: 226 });
    // "Anderer Satz": a foreign 20 % line next to a German 19 % line.
    const foreignRate = base();
    foreignRate.invoice.items.push({ ...foreignRate.invoice.items[0], description: "Leistung mit 20 % USt", tax_rate_percent: 20, tax_amount: 20, total: 120 });
    Object.assign(foreignRate.invoice, { subtotal: 200, total_vat: 39, total_gross: 239 });
    const discount = base();
    Object.assign(discount.invoice.items[0], { discount_percent: 10, subtotal: 90, tax_amount: 17.1, total: 107.1 });
    Object.assign(discount.invoice, { subtotal: 90, total_vat: 17.1, total_gross: 107.1 });
    const credit = base();
    Object.assign(credit.invoice.items[0], { quantity: -1, subtotal: -100, tax_amount: -19, total: -119 });
    Object.assign(credit.invoice, { correction_type: "credit_note", subtotal: -100, total_vat: -19, total_gross: -119 });
    const multipage = base();
    multipage.invoice.items = Array.from({ length: 40 }, (_, i) => ({ ...multipage.invoice.items[0], description: `Position ${i + 1}: Beratung für Müller & Söhne` }));
    Object.assign(multipage.invoice, { subtotal: 4000, total_vat: 760, total_gross: 4760 });
    // Skonto next to free payment terms, and on its own.
    const skonto = base();
    Object.assign(skonto.invoice, { payment_terms: "Zahlbar innerhalb von 14 Tagen.\nBitte Rechnungsnummer angeben.", skonto_percent: 2, skonto_days: 10 });
    const skontoOnly = base();
    Object.assign(skontoOnly.invoice, { payment_terms: undefined, skonto_percent: 2.5, skonto_days: 7 });

    // 0 % VAT: one case per reason. EN 16931 has its own category for each.
    const buyers = {
        contractor: { name: "Muster Bau GmbH", address_line1: "Bauweg 1", postal_code: "20095", city: "Hamburg", country: "Deutschland", vat_id: "DE987654321" },
        austria: { name: "Muster Software GmbH", address_line1: "Beispielgasse 5", postal_code: "1010", city: "Wien", country: "Österreich", vat_id: "ATU12345678" },
        netherlands: { name: "Voorbeeld Handel B.V.", address_line1: "Voorbeeldstraat 7", postal_code: "1011 AB", city: "Amsterdam", country: "Niederlande", vat_id: "NL123456789B01" },
        greece: { name: "Paradeigma AE", address_line1: "Odos Paradeigma 9", postal_code: "105 57", city: "Athen", country: "Griechenland", vat_id: "EL123456789" },
        switzerland: { name: "Muster Handels AG", address_line1: "Musterplatz 3", postal_code: "8001", city: "Zürich", country: "Schweiz" },
    } satisfies Record<string, Partial<Client>>;
    const zeroVat = (reason: ZeroVat, description: string, buyer?: Partial<Client>) => {
        const result = structuredClone(legacy);
        Object.assign(result.invoice.client!, buyer);
        result.invoice.e_invoice = { zero_vat: reason };
        Object.assign(result.invoice.items[0], { description, tax_rate_percent: 0, tax_amount: 0, total: 100 });
        Object.assign(result.invoice, { total_vat: 0, total_gross: 100 });
        return result;
    };
    const addStandardLine = (target: ReturnType<typeof base>, description: string) => {
        target.invoice.items.push({ ...target.invoice.items[0], description, tax_rate_percent: 19, tax_amount: 19, total: 119 });
        Object.assign(target.invoice, { subtotal: 200, total_vat: 19, total_gross: 219 });
        return target;
    };
    // § 13b Abs. 2 Nr. 4 UStG, both parties in Germany; a seller without USt-IdNr. is allowed here.
    const reverseCharge = zeroVat({ reason: "reverse_charge" }, "Bauleistung: Trockenbau", buyers.contractor);
    delete reverseCharge.company.vat_id;
    reverseCharge.company.tax_number = "12/345/67890";
    const reverseChargeEu = zeroVat({ reason: "reverse_charge" }, "Softwareentwicklung", buyers.austria);
    const reverseChargeMixed = addStandardLine(zeroVat({ reason: "reverse_charge" }, "Bauleistung: Trockenbau", buyers.contractor), "Baumaterial ohne Einbau");
    const intraEu = zeroVat({ reason: "intra_eu_supply" }, "Schreibtisch", buyers.netherlands);
    // Goods sent to a branch in a third country of the EU; Greece also uses EL as VAT prefix.
    const intraEuDelivery = zeroVat({ reason: "intra_eu_supply" }, "Schreibtisch", buyers.greece);
    intraEuDelivery.invoice.e_invoice!.delivery = { name: "Lager Sofia", street: "Primerna 4", postal_code: "1000", city: "Sofia", country: "BG" };
    const exportGoods = zeroVat({ reason: "export" }, "Schreibtisch", buyers.switzerland);
    const outsideScope = zeroVat({ reason: "outside_scope" }, "Softwareentwicklung", buyers.switzerland);
    outsideScope.company.tax_number = "12/345/67890";
    const zeroRated = addStandardLine(zeroVat({ reason: "zero_rated" }, "Photovoltaikanlage mit Montage"), "Reparatur Dachrinne");
    const exemptReason = zeroVat({ reason: "exempt", note: "Steuerfrei nach § 4 Nr. 21 UStG" }, "Unterricht");
    const reverseChargeCredit = structuredClone(reverseChargeEu);
    Object.assign(reverseChargeCredit.invoice.items[0], { quantity: -1, subtotal: -100, total: -100 });
    Object.assign(reverseChargeCredit.invoice, { correction_type: "credit_note", subtotal: -100, total_gross: -100 });
    const zeroVatCases = {
        reverseCharge, reverseChargeEu, reverseChargeMixed, reverseChargeCredit, intraEu, intraEuDelivery,
        exportGoods, outsideScope, zeroRated, exemptReason,
    };
    return { ...zeroVatCases, identifiers, legacy, exempt, mixed, foreignRate, discount, credit, multipage, skonto, skontoOnly };
}
