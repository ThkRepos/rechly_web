import test from "node:test";
import assert from "node:assert/strict";
import { XMLParser } from "fast-xml-parser";
import { parseEInvoiceData, snapshotIdentifiers } from "../src/lib/eRechnung/identifiers";
import { countryCode, generateXRechnungXML, validateXRechnung } from "../src/lib/eRechnung/xrechnung";
import { isZeroVatReasonMissing, zeroVatInput, zeroVatNotice, ZERO_VAT_REASONS } from "../src/lib/eRechnung/zeroVat";
import { buildComplianceReport } from "../src/lib/core";
import { de } from "../src/i18n/de";
import { en } from "../src/i18n/en";
import { complianceCases } from "./fixtures/compliance-cases";

type Case = ReturnType<typeof complianceCases>["reverseCharge"];
const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false });
const list = <T>(value: T | T[]): T[] => (Array.isArray(value) ? value : [value]);
const read = ({ invoice, company }: Case) => {
    const root = parser.parse(generateXRechnungXML(invoice, company)).CrossIndustryInvoice.SupplyChainTradeTransaction;
    return {
        root,
        lines: list(root.IncludedSupplyChainTradeLineItem).map((line) => line.SpecifiedLineTradeSettlement.ApplicableTradeTax),
        breakdown: list(root.ApplicableHeaderTradeSettlement.ApplicableTradeTax),
        seller: root.ApplicableHeaderTradeAgreement.SellerTradeParty,
        buyer: root.ApplicableHeaderTradeAgreement.BuyerTradeParty,
        shipTo: root.ApplicableHeaderTradeDelivery.ShipToTradeParty,
    };
};

test("every reason for 0 % gets its own EN 16931 category, reason and VATEX code", () => {
    const cases = complianceCases();
    const expected: Array<[Case, string, string | undefined, string | undefined]> = [
        [cases.reverseCharge, "AE", "Steuerschuldnerschaft des Leistungsempfängers", "VATEX-EU-AE"],
        [cases.reverseChargeEu, "AE", "Steuerschuldnerschaft des Leistungsempfängers", "VATEX-EU-AE"],
        [cases.reverseChargeCredit, "AE", "Steuerschuldnerschaft des Leistungsempfängers", "VATEX-EU-AE"],
        [cases.intraEu, "K", "Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b UStG)", "VATEX-EU-IC"],
        [cases.exportGoods, "G", "Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1 Buchst. a UStG)", "VATEX-EU-G"],
        [cases.outsideScope, "O", "Nicht im Inland steuerbare Leistung", "VATEX-EU-O"],
        [cases.exemptReason, "E", "Steuerfrei nach § 4 Nr. 21 UStG", undefined],
        [cases.exempt, "E", "Kein Ausweis von Umsatzsteuer, da Kleinunternehmer gemäß § 19 UStG", undefined],
    ];
    for (const [input, code, text, reasonCode] of expected) {
        assert.deepEqual(validateXRechnung(input.invoice, input.company), [], code);
        const { lines, breakdown } = read(input);
        assert.deepEqual(lines.map((line) => line.CategoryCode), [code]);
        assert.equal(breakdown.length, 1);
        assert.equal(breakdown[0].CategoryCode, code);
        assert.equal(breakdown[0].ExemptionReason, text);
        assert.equal(breakdown[0].ExemptionReasonCode, reasonCode);
        assert.equal(breakdown[0].CalculatedAmount, "0.00");
    }
});

test("0 % lines next to 19 % lines: only the 0 % breakdown changes category", () => {
    const { reverseChargeMixed, zeroRated } = complianceCases();
    assert.deepEqual(read(reverseChargeMixed).breakdown.map((tax) => [tax.CategoryCode, tax.RateApplicablePercent]), [["AE", "0"], ["S", "19"]]);
    const breakdown = read(zeroRated).breakdown;
    assert.deepEqual(breakdown.map((tax) => tax.CategoryCode), ["Z", "S"]);
    // BR-Z-10: a zero-rated breakdown must not carry a reason.
    assert.equal(breakdown[0].ExemptionReason, undefined);
    assert.equal(breakdown[0].ExemptionReasonCode, undefined);
});

test("intra-Community supply names the country the goods went to (BR-IC-12)", () => {
    const { intraEu, intraEuDelivery } = complianceCases();
    assert.equal(read(intraEu).shipTo.PostalTradeAddress.CountryID, "NL");
    const branch = read(intraEuDelivery);
    assert.equal(branch.shipTo.PostalTradeAddress.CountryID, "BG");
    assert.equal(branch.buyer.PostalTradeAddress.CountryID, "GR");
});

test("outside the scope of VAT: no VAT IDs and no line rate (BR-O-02, BR-O-05)", () => {
    const { outsideScope } = complianceCases();
    outsideScope.invoice.client!.vat_id = "CHE123456789";
    const { lines, seller, buyer } = read(outsideScope);
    assert.equal(lines[0].RateApplicablePercent, undefined);
    assert.equal(seller.SpecifiedTaxRegistration.ID["@_schemeID"], "FC");
    assert.equal(seller.ID, "12/345/67890");
    assert.equal(buyer.SpecifiedTaxRegistration, undefined);
});

test("missing VAT IDs and wrong combinations are named before the export", () => {
    const check = (input: Case, change: (input: Case) => void) => {
        change(input);
        return validateXRechnung(input.invoice, input.company, "en16931").join("\n");
    };
    const fresh = complianceCases;
    assert.match(check(fresh().reverseCharge, (c) => { delete c.invoice.client!.vat_id; }), /USt-IdNr\. des Kunden fehlt/);
    assert.match(check(fresh().reverseCharge, (c) => { c.invoice.client!.vat_id = "987654321"; }), /Länderkürzel/);
    // § 14a Abs. 1 UStG: a service to another EU country needs the seller's VAT ID too; a domestic § 13b invoice does not.
    assert.match(check(fresh().reverseChargeEu, (c) => { delete c.company.vat_id; c.company.tax_number = "12/345/67890"; }), /USt-IdNr\. der Firma fehlt/);
    assert.match(check(fresh().intraEu, (c) => { delete c.company.vat_id; c.company.tax_number = "12/345/67890"; }), /USt-IdNr\. der Firma fehlt/);
    assert.match(check(fresh().intraEu, (c) => { delete c.invoice.client!.vat_id; }), /USt-IdNr\. des Kunden fehlt/);
    assert.match(check(fresh().intraEu, (c) => { c.invoice.client!.vat_id = "DE987654321"; }), /aus einem anderen EU-Land/);
    assert.match(check(fresh().intraEu, (c) => { c.invoice.client!.country = "Deutschland"; }), /anderes EU-Land/);
    assert.match(check(fresh().exportGoods, (c) => { delete c.company.vat_id; c.company.tax_number = "12/345/67890"; }), /USt-IdNr\. der Firma fehlt/);
    assert.match(check(fresh().exportGoods, (c) => { c.invoice.client!.country = "Atlantis"; }), /Land des Kunden „Atlantis“ ist unbekannt/);
    assert.match(check(fresh().outsideScope, (c) => { delete c.company.tax_number; }), /Steuernummer der Firma fehlt/);
    assert.match(check(fresh().outsideScope, (c) => { c.invoice.items.push({ ...c.invoice.items[0], tax_rate_percent: 19 }); }), /eigene Rechnung/);
});

test("invoices saved before the field keep category E, and Kleinunternehmer always win", () => {
    const { reverseCharge } = complianceCases();
    delete reverseCharge.invoice.e_invoice;
    assert.deepEqual(validateXRechnung(reverseCharge.invoice, reverseCharge.company), []);
    assert.equal(read(reverseCharge).breakdown[0].CategoryCode, "E");
    assert.equal(read(reverseCharge).breakdown[0].ExemptionReason, "Steuerbefreite Leistung");

    const small = complianceCases().reverseCharge;
    small.company.is_small_business = true;
    delete small.invoice.client!.vat_id;
    assert.deepEqual(validateXRechnung(small.invoice, small.company), []);
    assert.equal(read(small).breakdown[0].CategoryCode, "E");
    assert.match(read(small).breakdown[0].ExemptionReason, /§ 19 UStG/);
});

test("a stored reason does nothing while every line carries VAT", () => {
    const { legacy } = complianceCases();
    legacy.invoice.e_invoice = { zero_vat: { reason: "intra_eu_supply" } };
    assert.deepEqual(validateXRechnung(legacy.invoice, legacy.company), []);
    const { breakdown, shipTo } = read(legacy);
    assert.equal(breakdown[0].CategoryCode, "S");
    assert.equal(shipTo, undefined);
});

test("the reason is validated, stored with the invoice and defaults from the customer", () => {
    assert.deepEqual(parseEInvoiceData({ zero_vat: { reason: "exempt", note: " § 4 Nr. 21 UStG " } }), { zero_vat: { reason: "exempt", note: "§ 4 Nr. 21 UStG" } });
    // A note only belongs to "exempt": the other texts are fixed.
    assert.deepEqual(parseEInvoiceData({ zero_vat: { reason: "export", note: "x" } }), { zero_vat: { reason: "export" } });
    assert.throws(() => parseEInvoiceData({ zero_vat: { reason: "something" } }), /0 % Umsatzsteuer/);

    const customer = { zero_vat: { reason: "reverse_charge" as const } };
    assert.deepEqual(snapshotIdentifiers(customer, {}).zero_vat, { reason: "reverse_charge" });
    assert.deepEqual(snapshotIdentifiers(customer, {}, { delivery: undefined }).zero_vat, { reason: "reverse_charge" });
    assert.deepEqual(snapshotIdentifiers(customer, {}, { zero_vat: { reason: "export" } }).zero_vat, { reason: "export" });
});

test("the form, checklist and assistant ask only when the reason matters", () => {
    const zero = [{ tax_rate_percent: 19 }, { tax_rate_percent: 0 }];
    assert.equal(isZeroVatReasonMissing(zero, false, undefined), true);
    assert.equal(isZeroVatReasonMissing(zero, true, undefined), false);
    assert.equal(isZeroVatReasonMissing(zero, false, { reason: "exempt" }), false);
    assert.equal(isZeroVatReasonMissing([{ tax_rate_percent: 19 }], false, undefined), false);
    const severity = (hasZeroVatReason?: boolean) => buildComplianceReport({ hasZeroVatReason }).checks.find((check) => check.id === "zero-vat")?.severity;
    assert.equal(severity(), undefined);
    assert.equal(severity(false), "warn");
    assert.equal(severity(true), "pass");
    assert.equal(zeroVatInput({}), undefined);
    assert.deepEqual(zeroVatInput({ zero_vat_note: "§ 4 Nr. 21 UStG" }), { reason: "exempt", note: "§ 4 Nr. 21 UStG" });
    assert.deepEqual(zeroVatInput({ zero_vat_reason: "export", zero_vat_note: "x" }), { reason: "export" });
});

test("PDF notes: § 14a wording in German and English, nothing for old invoices", () => {
    assert.equal(zeroVatNotice(undefined), null);
    assert.equal(zeroVatNotice({ reason: "reverse_charge" }), "Steuerschuldnerschaft des Leistungsempfängers.");
    assert.match(zeroVatNotice({ reason: "reverse_charge" }, "en")!, /^Reverse charge: Steuerschuldnerschaft des Leistungsempfängers\.$/);
    for (const reason of ZERO_VAT_REASONS) {
        assert.ok(zeroVatNotice({ reason }));
        for (const dictionary of [de, en] as Record<string, string>[]) {
            assert.ok(dictionary[`zeroVat.${reason}`], reason);
            assert.ok(dictionary[`zeroVat.${reason}.help`], reason);
        }
    }
});

test("country names in German and English map to their code", () => {
    for (const [name, code] of [["Griechenland", "GR"], ["Greece", "GR"], ["EL", "GR"], ["Norwegen", "NO"], ["Schweiz", "CH"], ["Tschechien", "CZ"], ["Slowakei", "SK"], ["USA", "US"], ["Vereinigtes Königreich", "GB"], ["", "DE"], ["at", "AT"]]) {
        assert.equal(countryCode(name), code, name);
    }
});
