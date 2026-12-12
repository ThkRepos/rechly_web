import { XMLParser } from "fast-xml-parser";
import type { CheckedXml } from "@/lib/einvoice/intake";

/**
 * Reads the invoice data out of an e-invoice XML (CII or UBL) for the
 * inbox. Unlike the import wizard's parser, nothing is guessed here: a
 * field that is not in the file stays undefined. Call only with XML that
 * passed `checkInvoiceXml` (no DTD, invoice root).
 */

export interface ExtractedParty {
    name?: string;
    vatId?: string;
    taxNumber?: string;
    street?: string;
    postalCode?: string;
    city?: string;
    country?: string;
}

export interface ExtractedVatLine {
    category?: string;
    ratePercent?: number;
    basis?: number;
    amount?: number;
}

export interface ExtractedLine {
    id?: string;
    description: string;
    quantity?: number;
    unit?: string;
    unitPrice?: number;
    netAmount?: number;
    vatRatePercent?: number;
}

export interface ExtractedInvoice {
    seller: ExtractedParty;
    buyer: ExtractedParty & { reference?: string };
    invoiceNumber?: string;
    /** UNTDID 1001 code, e.g. 380 invoice, 381 credit note. */
    typeCode?: string;
    issueDate?: string;
    dueDate?: string;
    currency?: string;
    totals: { net?: number; vat?: number; gross?: number; payable?: number };
    vatBreakdown: ExtractedVatLine[];
    payment: { iban?: string; bic?: string; accountName?: string; reference?: string; terms?: string };
    lines: ExtractedLine[];
    /** True when the file had more lines than are kept. */
    linesTruncated?: boolean;
}

export const MAX_EXTRACTED_LINES = 300;
const MAX_TEXT = 500;

const parser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
    processEntities: false,
});

type Node = Record<string, unknown>;
const node = (value: unknown): Node => {
    const first = Array.isArray(value) ? value[0] : value;
    return first && typeof first === "object" ? (first as Node) : {};
};
const list = (value: unknown): Node[] =>
    (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]).filter(
        (entry): entry is Node => typeof entry === "object" && entry !== null,
    );

const decode = (value: string) =>
    value
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");

const str = (value: unknown, max = MAX_TEXT): string | undefined => {
    const first = Array.isArray(value) ? value[0] : value;
    const raw = first && typeof first === "object" ? (first as Node)["#text"] : first;
    if (raw === undefined || raw === null) return undefined;
    const text = decode(String(raw)).replace(/\s+/g, " ").trim();
    return text ? text.slice(0, max) : undefined;
};

const num = (value: unknown): number | undefined => {
    const text = str(value, 40);
    if (text === undefined || !/^-?\d+(\.\d+)?$/.test(text)) return undefined;
    const parsed = Number(text);
    return Number.isFinite(parsed) ? parsed : undefined;
};

const attr = (value: unknown, name: string): string | undefined => {
    const first = Array.isArray(value) ? value[0] : value;
    if (!first || typeof first !== "object") return undefined;
    const raw = (first as Node)[`@_${name}`];
    return raw === undefined ? undefined : String(raw).slice(0, 40);
};

/** ISO date from "2026-12-01" (UBL) or "20261201" (CII format 102). */
const isoDate = (value: unknown): string | undefined => {
    const text = str(typeof value === "object" && value !== null && "DateTimeString" in (value as Node) ? (value as Node).DateTimeString : value, 20);
    if (!text) return undefined;
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(text);
    if (!iso) return undefined;
    const date = `${iso[1]}-${iso[2]}-${iso[3]}`;
    return Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ? undefined : date;
};

const iban = (value: unknown): string | undefined => {
    const text = str(value, 60)?.replace(/\s/g, "").toUpperCase();
    return text && /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(text) ? text : undefined;
};

function ciiParty(party: Node): ExtractedParty {
    const address = node(party.PostalTradeAddress);
    const result: ExtractedParty = {
        name: str(party.Name),
        street: str(address.LineOne),
        postalCode: str(address.PostcodeCode, 20),
        city: str(address.CityName),
        country: str(address.CountryID, 3),
    };
    for (const registration of list(party.SpecifiedTaxRegistration)) {
        const scheme = attr(registration.ID, "schemeID");
        if (scheme === "VA") result.vatId = str(registration.ID, 30);
        if (scheme === "FC") result.taxNumber = str(registration.ID, 30);
    }
    return result;
}

function extractCii(root: Node): ExtractedInvoice {
    const document = node(root.ExchangedDocument);
    const transaction = node(root.SupplyChainTradeTransaction);
    const agreement = node(transaction.ApplicableHeaderTradeAgreement);
    const settlement = node(transaction.ApplicableHeaderTradeSettlement);
    const summation = node(settlement.SpecifiedTradeSettlementHeaderMonetarySummation);
    const terms = node(settlement.SpecifiedTradePaymentTerms);
    const means = list(settlement.SpecifiedTradeSettlementPaymentMeans);
    const account = means.map((entry) => node(entry.PayeePartyCreditorFinancialAccount)).find((entry) => iban(entry.IBANID));
    const institution = means.map((entry) => node(entry.PayeeSpecifiedCreditorFinancialInstitution)).find((entry) => str(entry.BICID));

    const rawLines = list(transaction.IncludedSupplyChainTradeLineItem);
    return {
        seller: ciiParty(node(agreement.SellerTradeParty)),
        buyer: { ...ciiParty(node(agreement.BuyerTradeParty)), reference: str(agreement.BuyerReference, 100) },
        invoiceNumber: str(document.ID, 100),
        typeCode: str(document.TypeCode, 10),
        issueDate: isoDate(document.IssueDateTime),
        dueDate: isoDate(terms.DueDateDateTime),
        currency: str(settlement.InvoiceCurrencyCode, 3),
        totals: {
            net: num(summation.TaxBasisTotalAmount),
            vat: num(summation.TaxTotalAmount),
            gross: num(summation.GrandTotalAmount),
            payable: num(summation.DuePayableAmount),
        },
        vatBreakdown: list(settlement.ApplicableTradeTax).map((tax) => ({
            category: str(tax.CategoryCode, 5),
            ratePercent: num(tax.RateApplicablePercent),
            basis: num(tax.BasisAmount),
            amount: num(tax.CalculatedAmount),
        })),
        payment: {
            iban: iban(account?.IBANID),
            bic: str(institution?.BICID, 11),
            accountName: str(account?.AccountName),
            reference: str(settlement.PaymentReference, 140),
            terms: str(terms.Description, 1000),
        },
        lines: rawLines.slice(0, MAX_EXTRACTED_LINES).map((line) => {
            const product = node(line.SpecifiedTradeProduct);
            const lineSettlement = node(line.SpecifiedLineTradeSettlement);
            const quantity = node(line.SpecifiedLineTradeDelivery).BilledQuantity;
            return {
                id: str(node(line.AssociatedDocumentLineDocument).LineID, 20),
                description: [str(product.Name), str(product.Description)].filter(Boolean).join(" – ") || "—",
                quantity: num(quantity),
                unit: attr(quantity, "unitCode"),
                unitPrice: num(node(node(line.SpecifiedLineTradeAgreement).NetPriceProductTradePrice).ChargeAmount),
                netAmount: num(node(lineSettlement.SpecifiedTradeSettlementLineMonetarySummation).LineTotalAmount),
                vatRatePercent: num(node(lineSettlement.ApplicableTradeTax).RateApplicablePercent),
            };
        }),
        linesTruncated: rawLines.length > MAX_EXTRACTED_LINES || undefined,
    };
}

function ublParty(wrapper: Node): ExtractedParty {
    const party = node(wrapper.Party);
    const address = node(party.PostalAddress);
    const result: ExtractedParty = {
        name: str(node(party.PartyLegalEntity).RegistrationName) ?? str(node(party.PartyName).Name),
        street: str(address.StreetName),
        postalCode: str(address.PostalZone, 20),
        city: str(address.CityName),
        country: str(node(address.Country).IdentificationCode, 3),
    };
    for (const scheme of list(party.PartyTaxScheme)) {
        const id = str(scheme.CompanyID, 30);
        const kind = str(node(scheme.TaxScheme).ID, 10);
        if (!id) continue;
        if (kind === "VAT") result.vatId = id;
        else result.taxNumber = id;
    }
    return result;
}

function extractUbl(invoice: Node): ExtractedInvoice {
    const totals = node(invoice.LegalMonetaryTotal);
    const taxTotal = node(invoice.TaxTotal);
    const means = list(invoice.PaymentMeans);
    const account = means.map((entry) => node(entry.PayeeFinancialAccount)).find((entry) => iban(entry.ID));
    const rawLines = list(invoice.InvoiceLine ?? invoice.CreditNoteLine);
    return {
        seller: ublParty(node(invoice.AccountingSupplierParty)),
        buyer: { ...ublParty(node(invoice.AccountingCustomerParty)), reference: str(invoice.BuyerReference, 100) },
        invoiceNumber: str(invoice.ID, 100),
        typeCode: str(invoice.InvoiceTypeCode ?? invoice.CreditNoteTypeCode, 10),
        issueDate: isoDate(invoice.IssueDate),
        dueDate: isoDate(invoice.DueDate) ?? isoDate(node(means[0]).PaymentDueDate),
        currency: str(invoice.DocumentCurrencyCode, 3),
        totals: {
            net: num(totals.TaxExclusiveAmount),
            vat: num(taxTotal.TaxAmount),
            gross: num(totals.TaxInclusiveAmount),
            payable: num(totals.PayableAmount),
        },
        vatBreakdown: list(taxTotal.TaxSubtotal).map((subtotal) => {
            const category = node(subtotal.TaxCategory);
            return {
                category: str(category.ID, 5),
                ratePercent: num(category.Percent),
                basis: num(subtotal.TaxableAmount),
                amount: num(subtotal.TaxAmount),
            };
        }),
        payment: {
            iban: iban(account?.ID),
            bic: str(node(account?.FinancialInstitutionBranch).ID, 11),
            accountName: str(account?.Name),
            reference: means.map((entry) => str(entry.PaymentID, 140)).find(Boolean),
            terms: str(node(invoice.PaymentTerms).Note, 1000),
        },
        lines: rawLines.slice(0, MAX_EXTRACTED_LINES).map((line) => {
            const item = node(line.Item);
            const quantity = line.InvoicedQuantity ?? line.CreditedQuantity;
            return {
                id: str(line.ID, 20),
                description: [str(item.Name), str(item.Description)].filter(Boolean).join(" – ") || "—",
                quantity: num(quantity),
                unit: attr(quantity, "unitCode"),
                unitPrice: num(node(line.Price).PriceAmount),
                netAmount: num(line.LineExtensionAmount),
                vatRatePercent: num(node(item.ClassifiedTaxCategory).Percent),
            };
        }),
        linesTruncated: rawLines.length > MAX_EXTRACTED_LINES || undefined,
    };
}

/** Extract the invoice data. Throws when the XML cannot be parsed at all. */
export function extractInvoice({ xml, root }: CheckedXml): ExtractedInvoice {
    const document = parser.parse(xml) as Node;
    if (root === "Invoice" || root === "CreditNote") return extractUbl(node(document[root]));
    return extractCii(node(document[root]));
}
