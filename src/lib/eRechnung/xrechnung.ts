import { COUNTRY_CODES, parseEInvoiceData, parseGTIN, type PartyIdentifier } from "./identifiers";
import { effectiveZeroVat, vatCategory, type ZeroVat } from "./zeroVat";
import { isEuCountryName } from "@/lib/euCountries";
/**
 * XRechnung 3.0 / EN 16931 XML generation (UN/CEFACT CII D16B)
 */

import type { InvoiceWithDetails, UserCompany } from "@/types";
import { calculateLineItemTotals, documentRounding, normalizePriceMode } from "@/lib/currencyUtils";
import { eInvoicePaymentTerms } from "@/lib/skonto";

export function escapeXml(str: string): string {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

/** Rechly units → UN/ECE Recommendation 20 codes (BR-CL-23) */
const UNIT_CODES: Record<string, string> = {
    stück: "H87", piece: "H87", c62: "C62", h87: "H87",
    stunde: "HUR", stunden: "HUR", hour: "HUR", std: "HUR", hur: "HUR",
    tag: "DAY", tage: "DAY", day: "DAY",
    monat: "MON", monate: "MON", month: "MON",
    pauschal: "LS", pauschale: "LS", flat: "LS", ls: "LS",
    kg: "KGM", liter: "LTR", l: "LTR", "m²": "MTK", m2: "MTK", m: "MTR",
    pack: "PK", box: "BX",
};
export function unitCode(unit?: string): string {
    const key = (unit || "").trim().replace(/\.$/, "").toLowerCase();
    return UNIT_CODES[key] || "C62";
}

/** Country names (German and English) → ISO 3166-1 alpha-2 (BR-CL-14) */
let countryNames: Map<string, string> | undefined;
function knownCountryCode(country?: string): string | undefined {
    const c = (country || "").trim();
    if (/^[A-Za-z]{2}$/.test(c)) return c.toUpperCase() === "EL" ? "GR" : c.toUpperCase();
    if (!countryNames) {
        countryNames = new Map([["großbritannien", "GB"], ["england", "GB"], ["usa", "US"], ["holland", "NL"], ["tschechische republik", "CZ"]]);
        for (const language of ["de", "en"]) {
            const names = new Intl.DisplayNames([language], { type: "region" });
            for (const code of COUNTRY_CODES) countryNames.set((names.of(code) ?? code).toLowerCase(), code);
        }
    }
    return countryNames.get(c.toLowerCase());
}
export function countryCode(country?: string): string {
    return knownCountryCode(country) ?? "DE";
}

/**
 * What the chosen reason for 0 % VAT requires. Checked before the export, so
 * the user reads which field is missing instead of a rejected file.
 */
function validateZeroVat(zeroVat: ZeroVat, invoice: InvoiceWithDetails, company: UserCompany): string[] {
    const errors: string[] = [];
    const client = invoice.client;
    const buyerVatId = (client?.vat_id || "").replace(/\s+/g, "").toUpperCase();
    const buyerCountry = knownCountryCode(client?.country || "DE");
    const foreign = zeroVat.reason === "intra_eu_supply" || zeroVat.reason === "export" || zeroVat.reason === "outside_scope";
    if (client && !buyerCountry && (foreign || zeroVat.reason === "reverse_charge"))
        errors.push(`Land des Kunden „${client.country}“ ist unbekannt. Bitte beim Kunden ein Land auswählen`);

    if (zeroVat.reason === "reverse_charge" || zeroVat.reason === "intra_eu_supply") {
        const label = zeroVat.reason === "reverse_charge" ? "Steuerschuldnerschaft des Leistungsempfängers" : "eine innergemeinschaftliche Lieferung";
        // BR-AE-02, BR-IC-02; BR-CO-09 for the country prefix.
        if (!buyerVatId) errors.push(`USt-IdNr. des Kunden fehlt (nötig für ${label})`);
        else if (!/^[A-Z]{2}/.test(buyerVatId)) errors.push("USt-IdNr. des Kunden muss mit dem Länderkürzel beginnen (z. B. ATU12345678)");
    }
    if (zeroVat.reason === "reverse_charge") {
        // § 14a Abs. 1 UStG: both VAT IDs for services taxed in another EU country.
        if (!company.vat_id && buyerCountry && buyerCountry !== "DE" && isEuCountryName(buyerCountry))
            errors.push("USt-IdNr. der Firma fehlt (nötig für Leistungen an Unternehmen im EU-Ausland)");
    }
    if (zeroVat.reason === "intra_eu_supply") {
        // BR-IC-02
        if (!company.vat_id) errors.push("USt-IdNr. der Firma fehlt (nötig für eine innergemeinschaftliche Lieferung)");
        if (buyerVatId.startsWith("DE"))
            errors.push("Eine innergemeinschaftliche Lieferung braucht eine USt-IdNr. des Kunden aus einem anderen EU-Land");
        // BR-IC-12: the country the goods went to
        const delivery = invoice.e_invoice?.delivery?.country ?? buyerCountry;
        if (delivery === "DE")
            errors.push("Eine innergemeinschaftliche Lieferung geht in ein anderes EU-Land. Bitte das Land des Kunden oder den Lieferort prüfen");
    }
    // BR-G-02
    if (zeroVat.reason === "export" && !company.vat_id) errors.push("USt-IdNr. der Firma fehlt (nötig für eine Ausfuhrlieferung)");
    if (zeroVat.reason === "outside_scope") {
        // BR-O-11/12: this category cannot be combined with taxed lines.
        if (invoice.items.some((item) => item.tax_rate_percent !== 0))
            errors.push("Nicht steuerbare Leistungen brauchen eine eigene Rechnung ohne Positionen mit Umsatzsteuer");
        // BR-O-02 forbids the VAT IDs in the XML, so BR-CO-26 needs another seller id.
        if (!company.tax_number)
            errors.push("Steuernummer der Firma fehlt (nötig für nicht steuerbare Leistungen)");
    }
    return errors;
}

/**
 * Validate whether the invoice + company data is ready for export.
 * Returns array of error strings (empty = valid).
 *
 * Profile matters: the XRechnung CIUS (BR-DE-5/6/7, PEPPOL-EN16931-R010)
 * requires seller contact phone+email (BT-42/43, also BT-34) and a buyer
 * electronic address (BT-49: email or Leitweg-ID). In EN 16931 core — the
 * Factur-X profile embedded in the ZUGFeRD PDF — all three are optional,
 * so the "en16931" profile must not block PDFs over them.
 */
export function validateXRechnung(
    invoice: InvoiceWithDetails,
    company: UserCompany,
    profile: "xrechnung" | "en16931" = "xrechnung",
): string[] {
    const errors: string[] = [];
    const isXRechnung = profile === "xrechnung";

    // Company checks
    if (!company.name) errors.push("Firmenname fehlt");
    if (!company.address_line1) errors.push("Firmenadresse fehlt");
    if (!company.postal_code) errors.push("Postleitzahl der Firma fehlt");
    if (!company.city) errors.push("Stadt der Firma fehlt");
    if (!company.vat_id && !company.tax_number) {
        errors.push("USt-IdNr. oder Steuernummer der Firma fehlt");
    }
    if (isXRechnung) {
        if (!company.phone) errors.push("Telefonnummer der Firma fehlt");
        if (!company.email) errors.push("E-Mail-Adresse der Firma fehlt");
    }

    // Client checks
    if (!invoice.client) {
        errors.push("Kundendaten fehlen");
    } else {
        if (!invoice.client.name) errors.push("Kundenname fehlt");
        if (!invoice.client.address_line1) errors.push("Kundenadresse fehlt");
        if (!invoice.client.postal_code)
            errors.push("Postleitzahl des Kunden fehlt");
        if (!invoice.client.city) errors.push("Stadt des Kunden fehlt");
        // BT-49 buyer electronic address: email (EM) or Leitweg-ID (0204),
        // mirroring the generator's fallback. XRechnung-only requirement.
        if (isXRechnung && !invoice.client.email && !invoice.client.leitweg_id)
            errors.push("E-Mail-Adresse des Kunden fehlt");
    }

    // Invoice checks
    if (!invoice.invoice_number) errors.push("Rechnungsnummer fehlt");
    if (!invoice.issue_date) errors.push("Rechnungsdatum fehlt");
    if (!invoice.items || invoice.items.length === 0)
        errors.push("Keine Positionen vorhanden");

    // Leitweg-ID for B2G (optional but recommended)
    // Format: digits-digits-2digits e.g. 991-12345-03
    if (invoice.client?.leitweg_id) {
        const leitwegPattern = /^\d+-\d+-\d{2}$/;
        if (!leitwegPattern.test(invoice.client.leitweg_id)) {
            errors.push(
                "Leitweg-ID hat ein ungültiges Format (erwartet: Z.B. 991-12345-03)",
            );
        }
    }

    try {
        parseEInvoiceData(invoice.e_invoice);
        for (const item of invoice.items || []) parseGTIN(item.gtin);
        const zeroVat = effectiveZeroVat(invoice.items, company.is_small_business, parseEInvoiceData(invoice.e_invoice).zero_vat);
        if (zeroVat) errors.push(...validateZeroVat(zeroVat, invoice, company));
    } catch (error) { errors.push(error instanceof Error ? error.message : "Ungültige Kennung"); }
    return errors;
}

/**
 * Generate XRechnung 3.0 (CII / Cross Industry Invoice) XML string.
 */
export function generateXRechnungXML(
    invoice: InvoiceWithDetails,
    company: UserCompany,
    profile: "xrechnung" | "en16931" = "xrechnung",
): string {
    const invIdentifiers = parseEInvoiceData(invoice.e_invoice);
    const compIdentifiers = parseEInvoiceData(company.e_invoice);
    const identifiers = {
        ...compIdentifiers,
        ...invIdentifiers,
        seller_identifier:
            invIdentifiers.seller_identifier ||
            compIdentifiers.seller_identifier,
        buyer_identifier:
            invIdentifiers.buyer_identifier ||
            compIdentifiers.buyer_identifier,
        delivery: invIdentifiers.delivery || compIdentifiers.delivery,
    };
    const partyId = (id?: PartyIdentifier) => !id ? "" : id.scheme
        ? `<ram:GlobalID schemeID="${id.scheme}">${escapeXml(id.value)}</ram:GlobalID>`
        : `<ram:ID>${escapeXml(id.value)}</ram:ID>`;
    const client = invoice.client!;
    const categoryOf = (rate: number) => vatCategory(rate, company.is_small_business, invIdentifiers.zero_vat);
    const headerCategories = invoice.items.map((item) => categoryOf(item.tax_rate_percent).code);
    // BR-O-02 and BR-O-05: no VAT IDs and no line rate when the supply is outside the scope of VAT.
    const isOutsideScope = headerCategories.includes("O");
    // BR-IC-12: an intra-Community supply states where the goods went; without
    // a separate delivery location that is the customer's address.
    const delivery = headerCategories.includes("K")
        ? invIdentifiers.delivery ?? {
              name: client.name,
              street: client.address_line1 || "",
              postal_code: client.postal_code || "",
              city: client.city || "",
              country: countryCode(client.country),
              identifier: undefined,
          }
        : identifiers.delivery;
    const sellerEmail = (company.email || "").trim();
    const sellerPhone = (company.phone || "").trim();
    const clientEmail = (client.email || "").trim();
    // Appwrite datetime attributes come back as timestamps
    // (2026-10-09T00:00:00.000+00:00); format 102 needs YYYYMMDD.
    const issueDate = invoice.issue_date.slice(0, 10).replace(/-/g, "");
    const dueDate = invoice.due_date?.slice(0, 10).replace(/-/g, "") ?? "";
    const deliveryDate =
        (invoice.delivery_date || invoice.issue_date).slice(0, 10).replace(/-/g, "");

    // BG-16: SEPA credit transfer (58) with the seller's bank account
    const iban = (company.bank_iban || "").replace(/\s+/g, "");
    const bic = (company.bank_bic || "").replace(/\s+/g, "");
    const paymentMeansXml = iban
        ? `<ram:SpecifiedTradeSettlementPaymentMeans>
        <ram:TypeCode>58</ram:TypeCode>
        <ram:PayeePartyCreditorFinancialAccount>
          <ram:IBANID>${escapeXml(iban)}</ram:IBANID>
          <ram:AccountName>${escapeXml(company.name)}</ram:AccountName>
        </ram:PayeePartyCreditorFinancialAccount>
        ${bic ? `<ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>${escapeXml(bic)}</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>` : ""}
      </ram:SpecifiedTradeSettlementPaymentMeans>`
        : `<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>1</ram:TypeCode></ram:SpecifiedTradeSettlementPaymentMeans>`;

    // BT-20/BT-9: payment terms and due date.
    // In CII this element must come after ApplicableTradeTax.
    const termsText = eInvoicePaymentTerms(invoice);
    const paymentTermsXml =
        dueDate || termsText
            ? `<ram:SpecifiedTradePaymentTerms>${termsText ? `<ram:Description>${escapeXml(termsText)}</ram:Description>` : ""}${dueDate ? `<ram:DueDateDateTime><udt:DateTimeString format="102">${dueDate}</udt:DateTimeString></ram:DueDateDateTime>` : ""}</ram:SpecifiedTradePaymentTerms>`
            : "";

    const sellerVatId = isOutsideScope ? "" : company.vat_id || "";
    const sellerTaxNum = company.tax_number || "";

    // XML amounts are always NET (EN 16931). Stored item prices are net in
    // both price modes; in gross mode the line net amounts are derived from
    // the gross line totals, exactly as when the invoice totals were stored.
    const priceMode = normalizePriceMode(invoice.price_mode);
    // Same rounding rule as the stored header totals, so BR-CO-14 holds for
    // documents saved before the rounding fix too.
    const rounding = documentRounding(invoice.items, invoice, priceMode);
    const lineCalcs = invoice.items.map((item) =>
        calculateLineItemTotals(
            item.quantity,
            item.price,
            item.tax_rate_percent,
            item.discount_percent || 0,
            priceMode,
            rounding,
        ),
    );

    // Build line items
    const lineItems = invoice.items
        .map((item, index) => {
            const rawNetUnitPrice =
                item.price * (1 - (item.discount_percent || 0) / 100);
            const lineNet = lineCalcs[index].netAfterDiscount;
            // EN 16931 BR-27 forbids a negative net unit price (BT-146).
            // Normalize negative-price discount lines to positive ChargeAmount + negated BilledQuantity
            // so ChargeAmount * BilledQuantity === LineTotalAmount (PEPPOL-EN16931-R120).
            const xmlUnitPrice =
                rawNetUnitPrice < 0 ? Math.abs(rawNetUnitPrice) : rawNetUnitPrice;
            const xmlQuantity =
                rawNetUnitPrice < 0 ? -item.quantity : item.quantity;
            const vatRate = item.tax_rate_percent;
            const vatCode = categoryOf(vatRate).code;

            return `
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument>
        <ram:LineID>${index + 1}</ram:LineID>
      </ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct>
        ${item.gtin ? `<ram:GlobalID schemeID="0160">${escapeXml(parseGTIN(item.gtin)!)}</ram:GlobalID>` : ""}
        <ram:Name>${escapeXml(item.description.split(/\r?\n/)[0])}</ram:Name>
        ${item.description.includes("\n") ? `<ram:Description>${escapeXml(item.description.split(/\r?\n/).slice(1).join("\n"))}</ram:Description>` : ""}
      </ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        <ram:NetPriceProductTradePrice>
          <ram:ChargeAmount>${xmlUnitPrice.toFixed(4)}</ram:ChargeAmount>
        </ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery>
        <ram:BilledQuantity unitCode="${unitCode(item.unit_of_measure)}">${xmlQuantity}</ram:BilledQuantity>
      </ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax>
          <ram:TypeCode>VAT</ram:TypeCode>
          <ram:CategoryCode>${vatCode}</ram:CategoryCode>
          ${vatCode === "O" ? "" : `<ram:RateApplicablePercent>${vatRate}</ram:RateApplicablePercent>`}
        </ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation>
          <ram:LineTotalAmount>${lineNet.toFixed(2)}</ram:LineTotalAmount>
        </ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`;
        })
        .join("\n");

    // Collect unique VAT rates for tax breakdown
    const vatBreakdown = new Map<number, { net: number; vat: number }>();
    for (const [index, item] of invoice.items.entries()) {
        // Sum of the rounded line amounts: equals the stored header totals
        // (BR-CO-10/BR-CO-14) and the per-rate line sums (BR-S-08).
        const net = lineCalcs[index].netAfterDiscount;
        const vatAmt = lineCalcs[index].taxAmount;
        const existing = vatBreakdown.get(item.tax_rate_percent) || {
            net: 0,
            vat: 0,
        };
        vatBreakdown.set(item.tax_rate_percent, {
            net: existing.net + net,
            vat: existing.vat + vatAmt,
        });
    }

    const taxEntries = Array.from(vatBreakdown.entries())
        .map(([rate, amounts]) => {
            const category = categoryOf(rate);
            // BR-E-10, BR-AE-10, BR-IC-10, BR-G-10, BR-O-10 need a reason; BR-Z-10 forbids one.
            const exemption = category.reasonText
                ? `<ram:ExemptionReason>${escapeXml(category.reasonText)}</ram:ExemptionReason>`
                : "";
            return `
    <ram:ApplicableTradeTax>
      <ram:CalculatedAmount>${amounts.vat.toFixed(2)}</ram:CalculatedAmount>
      <ram:TypeCode>VAT</ram:TypeCode>
      ${exemption}
      <ram:BasisAmount>${amounts.net.toFixed(2)}</ram:BasisAmount>
      <ram:CategoryCode>${category.code}</ram:CategoryCode>
      ${category.reasonCode ? `<ram:ExemptionReasonCode>${category.reasonCode}</ram:ExemptionReasonCode>` : ""}
      <ram:RateApplicablePercent>${rate}</ram:RateApplicablePercent>
    </ram:ApplicableTradeTax>`;
        })
        .join("\n");

    const buyerReference = client.leitweg_id
        ? `<ram:BuyerReference>${escapeXml(client.leitweg_id)}</ram:BuyerReference>`
        : "<ram:BuyerReference>XRECHNUNG</ram:BuyerReference>";

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice
  xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"
  xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">

  <rsm:ExchangedDocumentContext>
    <ram:BusinessProcessSpecifiedDocumentContextParameter>
      <ram:ID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</ram:ID>
    </ram:BusinessProcessSpecifiedDocumentContextParameter>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>${profile === "xrechnung" ? "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0" : "urn:cen.eu:en16931:2017"}</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>

  <rsm:ExchangedDocument>
    <ram:ID>${escapeXml(invoice.invoice_number)}</ram:ID>
    <ram:TypeCode>${invoice.correction_type === "credit_note" ? "381" : invoice.correction_type === "correction" ? "384" : "380"}</ram:TypeCode>
    <ram:IssueDateTime>
      <udt:DateTimeString format="102">${issueDate}</udt:DateTimeString>
    </ram:IssueDateTime>${company.is_flat_rate_farming ? `
    <ram:IncludedNote>
      <ram:Content>Durchschnittssatzbesteuerung für land- und forstwirtschaftliche Betriebe gemäß § 24 UStG</ram:Content>
    </ram:IncludedNote>` : ""}
  </rsm:ExchangedDocument>

  <rsm:SupplyChainTradeTransaction>
    ${lineItems}

    <ram:ApplicableHeaderTradeAgreement>
      ${buyerReference}

      <ram:SellerTradeParty>
        ${!identifiers.seller_identifier && !sellerVatId && sellerTaxNum ? `<ram:ID>${escapeXml(sellerTaxNum)}</ram:ID>` : ""}
        ${partyId(identifiers.seller_identifier)}
        <ram:Name>${escapeXml(company.name)}</ram:Name>
        <ram:DefinedTradeContact>
          <ram:PersonName>${escapeXml(company.managing_directors || company.name)}</ram:PersonName>
          ${sellerPhone ? `<ram:TelephoneUniversalCommunication><ram:CompleteNumber>${escapeXml(sellerPhone)}</ram:CompleteNumber></ram:TelephoneUniversalCommunication>` : ""}
          ${sellerEmail ? `<ram:EmailURIUniversalCommunication><ram:URIID>${escapeXml(sellerEmail)}</ram:URIID></ram:EmailURIUniversalCommunication>` : ""}
        </ram:DefinedTradeContact>
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${escapeXml(company.postal_code || "")}</ram:PostcodeCode>
          <ram:LineOne>${escapeXml(company.address_line1 || "")}</ram:LineOne>
          <ram:CityName>${escapeXml(company.city || "")}</ram:CityName>
          <ram:CountryID>${countryCode(company.country)}</ram:CountryID>
        </ram:PostalTradeAddress>
        ${sellerEmail ? `<ram:URIUniversalCommunication><ram:URIID schemeID="EM">${escapeXml(sellerEmail)}</ram:URIID></ram:URIUniversalCommunication>` : ""}
        <ram:SpecifiedTaxRegistration>
          ${sellerVatId ? `<ram:ID schemeID="VA">${escapeXml(sellerVatId)}</ram:ID>` : ""}
          ${!sellerVatId && sellerTaxNum ? `<ram:ID schemeID="FC">${escapeXml(sellerTaxNum)}</ram:ID>` : ""}
        </ram:SpecifiedTaxRegistration>
      </ram:SellerTradeParty>

      <ram:BuyerTradeParty>
        ${partyId(identifiers.buyer_identifier)}
        <ram:Name>${escapeXml(client.name)}</ram:Name>
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${escapeXml(client.postal_code || "")}</ram:PostcodeCode>
          <ram:LineOne>${escapeXml(client.address_line1 || "")}</ram:LineOne>
          <ram:CityName>${escapeXml(client.city || "")}</ram:CityName>
          <ram:CountryID>${countryCode(client.country)}</ram:CountryID>
        </ram:PostalTradeAddress>
        ${clientEmail ? `<ram:URIUniversalCommunication><ram:URIID schemeID="EM">${escapeXml(clientEmail)}</ram:URIID></ram:URIUniversalCommunication>` : (client.leitweg_id ? `<ram:URIUniversalCommunication><ram:URIID schemeID="0204">${escapeXml(client.leitweg_id)}</ram:URIID></ram:URIUniversalCommunication>` : "")}
        ${client.vat_id && !isOutsideScope ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${escapeXml(client.vat_id)}</ram:ID></ram:SpecifiedTaxRegistration>` : ""}
      </ram:BuyerTradeParty>
      ${invoice.purchase_order_ref?.trim() ? `<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${escapeXml(invoice.purchase_order_ref.trim())}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>` : ""}
    </ram:ApplicableHeaderTradeAgreement>

    <ram:ApplicableHeaderTradeDelivery>
      ${delivery ? `<ram:ShipToTradeParty>
        ${partyId(delivery.identifier)}
        <ram:Name>${escapeXml(delivery.name)}</ram:Name>
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${escapeXml(delivery.postal_code)}</ram:PostcodeCode>
          <ram:LineOne>${escapeXml(delivery.street)}</ram:LineOne>
          <ram:CityName>${escapeXml(delivery.city)}</ram:CityName>
          <ram:CountryID>${escapeXml(delivery.country)}</ram:CountryID>
        </ram:PostalTradeAddress>
      </ram:ShipToTradeParty>` : ""}
      <ram:ActualDeliverySupplyChainEvent>
        <ram:OccurrenceDateTime>
          <udt:DateTimeString format="102">${deliveryDate}</udt:DateTimeString>
        </ram:OccurrenceDateTime>
      </ram:ActualDeliverySupplyChainEvent>
    </ram:ApplicableHeaderTradeDelivery>

    <ram:ApplicableHeaderTradeSettlement>
      <ram:PaymentReference>${escapeXml(invoice.invoice_number)}</ram:PaymentReference>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      ${paymentMeansXml}
      ${taxEntries}
      ${paymentTermsXml}
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${invoice.subtotal.toFixed(2)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${invoice.subtotal.toFixed(2)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">${invoice.total_vat.toFixed(2)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${invoice.total_gross.toFixed(2)}</ram:GrandTotalAmount>
        <ram:DuePayableAmount>${invoice.total_gross.toFixed(2)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;

    return xml;
}
