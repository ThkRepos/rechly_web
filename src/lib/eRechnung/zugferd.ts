/**
 * PDF generation with embedded Factur-X EN 16931 CII XML.
 * PDF/A-3b container; see docs/COMPLIANCE_VALIDATION.md for tested profiles.
 * Uses pdfkit for PDF generation and embeds the CII XML as a file attachment.
 */

import { effectiveZeroVat, zeroVatNotice } from "./zeroVat";
import PDFDocument from "pdfkit";
import path from "node:path";
import type { InvoiceWithDetails, OfferWithDetails, UserCompany } from "@/types";
import { isPdfSafeLogo } from "@/lib/companyLogo";
import { formatServicePeriod, hasItemServicePeriod } from "@/lib/invoiceForm";
import { skontoSentence } from "@/lib/skonto";
import { rechlyCreditText, resolveAccentColor, resolveDocumentTexts } from "@/lib/documentStyle";
import { parseEInvoiceData } from "./identifiers";
import { calculateLineItemTotals, documentRounding, normalizePriceMode, formatQuantity } from "@/lib/currencyUtils";
import {
    formatDeliveryLocation,
    formatPartyIdentifier,
} from "./identifierSummary";
import {
    generateXRechnungXML,
    validateXRechnung,
} from "./xrechnung";
import {
    ZUGFERD_BRAND_COLORS,
    buildVectorQrRects,
    computeTotalsLayout,
    formatGermanAmount,
    formatTaxRate,
    resolveZugferdGirocodePayload,
} from "./zugferdLayout";

export { computeTotalsLayout, resolveZugferdGirocodePayload } from "./zugferdLayout";

/** Decode a PDF-safe logo data URL to a Buffer for pdfkit. Returns null when unusable. */
function logoToBuffer(dataUrl: unknown): Buffer | null {
    if (!isPdfSafeLogo(dataUrl)) return null;
    const match = /^data:(image\/[a-z+]+);base64,([\s\S]*)$/i.exec(dataUrl);
    if (!match) return null;
    try {
        return Buffer.from(match[2].replace(/\s/g, ""), "base64");
    } catch {
        return null;
    }
}

function formatDate(dateStr: string): string {
    if (!dateStr) return "";
    const [y, m, d] = dateStr.slice(0, 10).split("-");
    return `${d}.${m}.${y}`;
}

const PAGE_MARGIN_X = 50;
const PAGE_TOP_Y = 45;
const CONTENT_BOTTOM_Y = 738;
const FOOTER_TOP_Y = 758;
/** Baseline area of the small Rechly credit, below the three footer columns. */
const CREDIT_Y = 815;
/** Lighter than every footer text, so the credit stays the quietest thing on the page. */
const CREDIT_COLOR = "#999999";

/** Set when the letterhead renders an offer instead of an invoice. */
interface OfferRenderOptions {
    validUntil?: string;
}

/**
 * Generate a PDF/A-3b document with embedded Factur-X XML.
 * Returns a Buffer containing the PDF bytes.
 */
export async function generateZUGFeRDPDF(
    invoice: InvoiceWithDetails,
    company: UserCompany,
): Promise<Buffer> {
    return renderLetterheadPdf(invoice, company);
}

/**
 * Offer ("Angebot") on the same letterhead as the invoice PDF. An offer is
 * not an invoice: no payment request, no GiroCode and no e-invoice XML.
 */
export async function generateOfferPDF(
    offer: OfferWithDetails,
    company: UserCompany,
): Promise<Buffer> {
    const document: InvoiceWithDetails = {
        id: offer.id,
        client_id: offer.client_id,
        invoice_number: offer.offer_number,
        issue_date: offer.issue_date,
        subtotal: offer.subtotal,
        total_vat: offer.total_vat,
        total_gross: offer.total_gross,
        status: "draft",
        price_mode: offer.price_mode,
        notes: offer.notes,
        payment_terms: offer.payment_terms,
        purchase_order_ref: offer.purchase_order_ref,
        created_at: offer.created_at,
        updated_at: offer.updated_at,
        client: offer.client,
        items: offer.items.map((item) => ({
            id: item.id,
            invoice_id: offer.id ?? "",
            description: item.description,
            quantity: item.quantity,
            unit_of_measure: item.unit_of_measure,
            price: item.price,
            tax_rate_percent: item.tax_rate_percent,
            discount_percent: item.discount_percent,
            subtotal: item.subtotal,
            tax_amount: item.tax_amount,
            total: item.total,
        })),
    };
    return renderLetterheadPdf(document, company, { validUntil: offer.valid_until });
}

async function renderLetterheadPdf(
    invoice: InvoiceWithDetails,
    company: UserCompany,
    offer?: OfferRenderOptions,
): Promise<Buffer> {
    let xmlBuffer: Buffer | null = null;
    if (!offer) {
        const errors = validateXRechnung(invoice, company, "en16931");
        if (errors.length > 0) {
            throw new Error(`Validation failed: ${errors.join("; ")}`);
        }
        const xml = generateXRechnungXML(invoice, company, "en16931");
        xmlBuffer = Buffer.from(xml, "utf-8");
    }

    const invIdentifiers = parseEInvoiceData(invoice.e_invoice);
    const zeroVatText = zeroVatNotice(effectiveZeroVat(invoice.items, company.is_small_business, invIdentifiers.zero_vat));
    const compIdentifiers = parseEInvoiceData(company.e_invoice);
    const sellerIdentifier =
        invIdentifiers.seller_identifier || compIdentifiers.seller_identifier;
    const buyerIdentifier =
        invIdentifiers.buyer_identifier || compIdentifiers.buyer_identifier;
    const deliveryLocation =
        invIdentifiers.delivery || compIdentifiers.delivery;

    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        const doc = new PDFDocument({
            subset: "PDF/A-3b",
            pdfVersion: "1.7",
            font: path.join(
                process.cwd(),
                "public/fonts/liberation/LiberationSans-Regular.ttf",
            ),
            autoFirstPage: true,
            size: "A4",
            margins: {
                top: PAGE_TOP_Y,
                bottom: 20,
                left: PAGE_MARGIN_X,
                right: PAGE_MARGIN_X,
            },
        });

        doc.on("data", (chunk: Buffer) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        doc.registerFont(
            "Invoice-Regular",
            path.join(
                process.cwd(),
                "public/fonts/liberation/LiberationSans-Regular.ttf",
            ),
        );
        doc.registerFont(
            "Invoice-Bold",
            path.join(
                process.cwd(),
                "public/fonts/liberation/LiberationSans-Bold.ttf",
            ),
        );

        const client = invoice.client!;
        const pageWidth = doc.page.width - PAGE_MARGIN_X * 2;
        const rightEdge = PAGE_MARGIN_X + pageWidth;
        const C = { ...ZUGFERD_BRAND_COLORS, primary: resolveAccentColor(company) };
        const documentTexts = resolveDocumentTexts(
            company,
            offer ? "offer" : invoice.correction_type ? "correction" : "invoice",
        );

        const creditText = rechlyCreditText(company, "de");

        const drawFooter = () => {
            doc.fillColor(C.borderMedium)
                .rect(PAGE_MARGIN_X, FOOTER_TOP_Y, pageWidth, 1)
                .fill();

            const colWidth = Math.floor((pageWidth - 24) / 3);
            const col1X = PAGE_MARGIN_X;
            const col2X = PAGE_MARGIN_X + colWidth + 12;
            const col3X = PAGE_MARGIN_X + (colWidth + 12) * 2;
            const labelY = FOOTER_TOP_Y + 8;
            const bodyY = labelY + 11;

            const contactLines = [
                company.email,
                company.phone,
                company.website,
            ]
                .filter(Boolean)
                .join("\n");

            const bankLines = [
                company.bank_name,
                company.bank_iban ? `IBAN: ${company.bank_iban}` : "",
                company.bank_bic ? `BIC: ${company.bank_bic}` : "",
            ]
                .filter(Boolean)
                .join("\n");

            const taxLines = [
                company.vat_id ? `USt-IdNr.: ${company.vat_id}` : "",
                company.tax_number ? `St.-Nr.: ${company.tax_number}` : "",
                company.managing_directors
                    ? `GF: ${company.managing_directors}`
                    : "",
            ]
                .filter(Boolean)
                .join("\n");

            doc.font("Invoice-Bold").fontSize(7.5).fillColor(C.textMuted);
            doc.text("Kontakt", col1X, labelY, { width: colWidth, lineBreak: false });
            doc.text("Bankverbindung", col2X, labelY, { width: colWidth, lineBreak: false });
            doc.text("Steuerdaten", col3X, labelY, { width: colWidth, lineBreak: false });

            doc.font("Invoice-Regular").fontSize(7.5).fillColor(C.textSecondary);
            if (contactLines) {
                doc.text(contactLines, col1X, bodyY, { width: colWidth, height: 42 });
            }
            if (bankLines) {
                doc.text(bankLines, col2X, bodyY, { width: colWidth, height: 42 });
            }
            if (taxLines) {
                doc.text(taxLines, col3X, bodyY, { width: colWidth, height: 42 });
            }

            // Small "made with Rechly" credit below the footer columns. PDF
            // only: the embedded XML never mentions it. Can be switched off
            // in the document settings.
            if (creditText) {
                // Below the bottom margin, so lift it while drawing; otherwise
                // pdfkit would start a new page for this line.
                const bottomMargin = doc.page.margins.bottom;
                doc.page.margins.bottom = 0;
                doc.font("Invoice-Regular").fontSize(6).fillColor(CREDIT_COLOR);
                doc.text(creditText, PAGE_MARGIN_X, CREDIT_Y, {
                    width: pageWidth,
                    align: "center",
                    lineBreak: false,
                });
                doc.page.margins.bottom = bottomMargin;
            }
        };

        const startNewPage = (): number => {
            doc.addPage();
            drawFooter();
            return PAGE_TOP_Y;
        };

        // Footer on first page
        drawFooter();

        // ── Header ──────────────────────────────────────────────────────────
        const leftHeaderWidth = 265;
        let leftHeaderY = PAGE_TOP_Y;

        doc.font("Invoice-Bold").fontSize(16).fillColor(C.text);
        doc.text(company.name, PAGE_MARGIN_X, leftHeaderY, {
            width: leftHeaderWidth,
        });
        leftHeaderY +=
            doc.heightOfString(company.name, { width: leftHeaderWidth }) + 4;

        doc.font("Invoice-Regular").fontSize(9).fillColor(C.textMuted);
        const companyHeaderLines = [
            company.address_line1,
            company.address_line2,
            `${company.postal_code || ""} ${company.city || ""}`.trim(),
            company.country && company.country !== "DE" ? company.country : "",
            formatPartyIdentifier(sellerIdentifier, "Verkäufer-ID"),
        ].filter(Boolean) as string[];
        for (const line of companyHeaderLines) {
            doc.text(line, PAGE_MARGIN_X, leftHeaderY, { width: leftHeaderWidth });
            leftHeaderY +=
                doc.heightOfString(line, { width: leftHeaderWidth }) + 2;
        }

        const rightHeaderX = rightEdge - 210;
        const rightHeaderWidth = 210;
        let rightHeaderY = PAGE_TOP_Y;

        // Company logo top-right (PNG/JPEG only; failures must never break the compliant PDF).
        try {
            const logo = company.logo_base64
                ? logoToBuffer(company.logo_base64)
                : null;
            if (logo) {
                doc.image(logo, rightEdge - 105, rightHeaderY, {
                    fit: [105, 48],
                    align: "right",
                });
                rightHeaderY += 54;
            }
        } catch {
            // Skip unreadable logos silently.
        }

        const title = offer
            ? "ANGEBOT"
            : invoice.correction_type === "credit_note"
                ? "GUTSCHRIFT"
                : invoice.correction_type === "correction"
                  ? "KORREKTURRECHNUNG"
                  : "RECHNUNG";
        doc.font("Invoice-Bold").fontSize(20).fillColor(C.primary);
        doc.text(title, rightHeaderX, rightHeaderY, {
            width: rightHeaderWidth,
            align: "right",
        });
        rightHeaderY +=
            doc.heightOfString(title, { width: rightHeaderWidth }) + 3;

        doc.font("Invoice-Regular").fontSize(11).fillColor(C.textMuted);
        doc.text(invoice.invoice_number, rightHeaderX, rightHeaderY, {
            width: rightHeaderWidth,
            align: "right",
        });
        rightHeaderY +=
            doc.heightOfString(invoice.invoice_number, {
                width: rightHeaderWidth,
            }) + 2;

        let cursorY = Math.max(leftHeaderY, rightHeaderY) + 14;
        doc.fillColor(C.borderMedium)
            .rect(PAGE_MARGIN_X, cursorY, pageWidth, 1)
            .fill();
        cursorY += 16;

        // ── Sender line, Recipient & Invoice Meta Block ─────────────────────
        const recipientWidth = 240;
        let leftAddrY = cursorY;

        const senderReturnLine = [
            company.name,
            company.address_line1,
            `${company.postal_code || ""} ${company.city || ""}`.trim(),
        ]
            .filter(Boolean)
            .join(" · ");
        doc.font("Invoice-Regular").fontSize(7.5).fillColor(C.textMuted);
        doc.text(senderReturnLine, PAGE_MARGIN_X, leftAddrY, {
            width: recipientWidth,
        });
        leftAddrY +=
            doc.heightOfString(senderReturnLine, { width: recipientWidth }) + 3;
        doc.fillColor(C.borderMedium)
            .rect(PAGE_MARGIN_X, leftAddrY, recipientWidth, 0.75)
            .fill();
        leftAddrY += 7;

        doc.font("Invoice-Bold").fontSize(8).fillColor(C.textMuted);
        doc.text("EMPFÄNGER", PAGE_MARGIN_X, leftAddrY, { width: recipientWidth });
        leftAddrY += 12;

        doc.font("Invoice-Bold").fontSize(11).fillColor(C.text);
        doc.text(client.name, PAGE_MARGIN_X, leftAddrY, { width: recipientWidth });
        leftAddrY +=
            doc.heightOfString(client.name, { width: recipientWidth }) + 3;

        doc.font("Invoice-Regular").fontSize(9.5).fillColor(C.textSecondary);
        const clientLines = [
            client.address_line1,
            client.address_line2,
            `${client.postal_code || ""} ${client.city || ""}`.trim(),
            client.country && client.country !== "DE" ? client.country : "",
            client.email,
            client.vat_id ? `USt-IdNr.: ${client.vat_id}` : "",
            formatPartyIdentifier(buyerIdentifier, "Kunden-ID"),
        ].filter(Boolean) as string[];
        for (const line of clientLines) {
            doc.text(line, PAGE_MARGIN_X, leftAddrY, { width: recipientWidth });
            leftAddrY +=
                doc.heightOfString(line, { width: recipientWidth }) + 2;
        }

        // Right column: metadata
        const metaX = 318;
        const metaLabelWidth = 102;
        const metaValueX = metaX + metaLabelWidth + 6;
        const metaValueWidth = rightEdge - metaValueX;
        let rightMetaY = cursorY;

        doc.font("Invoice-Bold").fontSize(8).fillColor(C.textMuted);
        doc.text(offer ? "ANGEBOTSDATEN" : "RECHNUNGSDATEN", metaX, rightMetaY, {
            width: rightEdge - metaX,
        });
        rightMetaY += 14;

        const addDetail = (label: string, value: string) => {
            doc.font("Invoice-Regular").fontSize(9);
            const labelH = doc.heightOfString(label, { width: metaLabelWidth });
            doc.font("Invoice-Bold").fontSize(9);
            const valueH = doc.heightOfString(value, { width: metaValueWidth });
            const rowH = Math.max(labelH, valueH, doc.currentLineHeight()) + 4;

            doc.font("Invoice-Regular")
                .fontSize(9)
                .fillColor(C.textMuted)
                .text(label, metaX, rightMetaY, { width: metaLabelWidth });
            doc.font("Invoice-Bold")
                .fontSize(9)
                .fillColor(C.text)
                .text(value, metaValueX, rightMetaY, {
                    width: metaValueWidth,
                    align: "right",
                });
            rightMetaY += rowH;
        };

        if (offer) {
            addDetail("Angebotsnummer:", invoice.invoice_number);
            addDetail("Angebotsdatum:", formatDate(invoice.issue_date));
            if (offer.validUntil) addDetail("Gültig bis:", formatDate(offer.validUntil));
        } else {
            addDetail("Rechnungsnummer:", invoice.invoice_number);
            addDetail("Rechnungsdatum:", formatDate(invoice.issue_date));
        }
        if (!offer && invoice.due_date) {
            addDetail("Fälligkeitsdatum:", formatDate(invoice.due_date));
        }
        const servicePeriod = formatServicePeriod(
            invoice.delivery_date_start,
            invoice.delivery_date_end,
            invoice.delivery_date,
        );
        if (servicePeriod) {
            addDetail("Leistungszeitraum:", servicePeriod);
        } else if (!offer && !hasItemServicePeriod(invoice.items)) {
            // § 14 Abs. 4 Nr. 6 UStG needs the date of supply. With nothing
            // entered it is the invoice date, which is also what the XML
            // (BT-72) says, so print it instead of leaving it out.
            addDetail("Leistungsdatum:", formatDate(invoice.issue_date));
        }
        if (invoice.purchase_order_ref?.trim()) {
            addDetail("Bestellnummer:", invoice.purchase_order_ref.trim());
        }
        if (!offer && client.leitweg_id) addDetail("Leitweg-ID:", client.leitweg_id);
        addDetail("Währung:", "EUR");

        cursorY = Math.max(leftAddrY, rightMetaY) + 14;

        // Optional delivery location (plain GLN, no 0088 or BT-71 prefixes)
        if (deliveryLocation) {
            const deliveryText = formatDeliveryLocation(deliveryLocation);
            doc.font("Invoice-Regular").fontSize(8.5);
            const deliveryHeight = doc.heightOfString(deliveryText, {
                width: pageWidth - 16,
            });
            const boxHeight = deliveryHeight + 12;
            doc.fillColor(C.notesBg)
                .rect(PAGE_MARGIN_X, cursorY, pageWidth, boxHeight)
                .fill();
            doc.fillColor(C.textSecondary).text(
                deliveryText,
                PAGE_MARGIN_X + 8,
                cursorY + 6,
                { width: pageWidth - 16 },
            );
            cursorY += boxHeight + 12;
        }

        // Optional intro text from the settings ("Sehr geehrte Damen und Herren, …")
        if (documentTexts.intro) {
            doc.font("Invoice-Regular").fontSize(9.5);
            const introHeight = doc.heightOfString(documentTexts.intro, { width: pageWidth });
            if (cursorY + introHeight + 14 > CONTENT_BOTTOM_Y) cursorY = startNewPage();
            doc.fillColor(C.text).text(documentTexts.intro, PAGE_MARGIN_X, cursorY, { width: pageWidth });
            cursorY += introHeight + 14;
        }

        // ── Line Items Table ────────────────────────────────────────────────
        // Gross mode shows the gross unit price the user entered; the
        // embedded XML stays net either way.
        const priceMode = normalizePriceMode(invoice.price_mode);
        // Lines and VAT rows as they were issued (documents saved before the rounding fix keep their cents).
        const rounding = documentRounding(invoice.items, invoice, priceMode);
        const col = {
            desc: { x: PAGE_MARGIN_X + 4, width: 222 },
            qty: { x: PAGE_MARGIN_X + 230, width: 64 },
            price: { x: PAGE_MARGIN_X + 298, width: 68 },
            vat: { x: PAGE_MARGIN_X + 370, width: 42 },
            total: { x: PAGE_MARGIN_X + 416, width: pageWidth - 420 },
        };

        const drawTableHeader = (atY: number): number => {
            doc.fillColor(C.tableHeaderBg)
                .rect(PAGE_MARGIN_X, atY, pageWidth, 22)
                .fill();
            doc.fillColor(C.borderMedium)
                .rect(PAGE_MARGIN_X, atY + 22, pageWidth, 1)
                .fill();
            doc.font("Invoice-Bold").fontSize(8.5).fillColor(C.textMuted);
            const textY = atY + 6;
            doc.text("Beschreibung", col.desc.x, textY, { width: col.desc.width });
            doc.text("Menge", col.qty.x, textY, {
                width: col.qty.width,
                align: "right",
            });
            doc.text(priceMode === "gross" ? "Preis brutto" : "Einzelpreis", col.price.x, textY, {
                width: col.price.width,
                align: "right",
            });
            doc.text("MwSt.", col.vat.x, textY, {
                width: col.vat.width,
                align: "right",
            });
            doc.text(priceMode === "gross" ? "Gesamt brutto" : "Gesamt netto", col.total.x, textY, {
                width: col.total.width,
                align: "right",
            });
            return atY + 29;
        };

        if (cursorY + 55 > CONTENT_BOTTOM_Y) {
            cursorY = startNewPage();
        }
        let itemY = drawTableHeader(cursorY);

        for (const item of invoice.items) {
            const calc = calculateLineItemTotals(
                item.quantity,
                item.price,
                item.tax_rate_percent,
                item.discount_percent || 0,
                priceMode,
                rounding,
            );
            const shownUnitPrice =
                calc.displayUnitPrice * (1 - (item.discount_percent || 0) / 100);
            const itemPeriod = formatServicePeriod(
                item.service_date_start,
                item.service_date_end,
            );
            const description = [
                item.description,
                item.gtin ? `GTIN: ${item.gtin}` : "",
                itemPeriod ? `Leistungszeitraum: ${itemPeriod}` : "",
                item.discount_percent
                    ? `Rabatt: ${item.discount_percent}% (im Einzelpreis enthalten)`
                    : "",
            ]
                .filter(Boolean)
                .join("\n");
            // Line total in the same mode as the unit price: net prices give a
            // net line total (adds up to the Nettobetrag), gross prices a gross one.
            const lineTotal = calc.displayTotal;

            doc.font("Invoice-Regular").fontSize(9);
            const descHeight = doc.heightOfString(description, {
                width: col.desc.width,
            });
            const rowContentHeight = Math.max(descHeight, doc.currentLineHeight());
            const rowStep = rowContentHeight + 10;

            if (itemY + rowStep > CONTENT_BOTTOM_Y) {
                itemY = startNewPage();
                itemY = drawTableHeader(itemY);
            }

            doc.font("Invoice-Regular").fontSize(9).fillColor(C.text);
            doc.text(description, col.desc.x, itemY, { width: col.desc.width });
            doc.text(
                `${formatQuantity(item.quantity)} ${item.unit_of_measure}`,
                col.qty.x,
                itemY,
                { width: col.qty.width, align: "right" },
            );
            doc.text(
                `€ ${formatGermanAmount(shownUnitPrice)}`,
                col.price.x,
                itemY,
                { width: col.price.width, align: "right" },
            );
            doc.text(`${formatTaxRate(item.tax_rate_percent)}%`, col.vat.x, itemY, {
                width: col.vat.width,
                align: "right",
            });
            doc.text(
                `€ ${formatGermanAmount(lineTotal)}`,
                col.total.x,
                itemY,
                { width: col.total.width, align: "right" },
            );

            itemY += rowStep;

            // Row separator strictly below text content
            doc.fillColor(C.borderLight)
                .rect(PAGE_MARGIN_X, itemY - 4, pageWidth, 1)
                .fill();
        }

        // ── Totals Block (strict height-driven layout; zero overlap) ────────
        const totalsWidth = 225;
        const totalsX = rightEdge - totalsWidth;
        const totalsLabelWidth = 125;
        const totalsValueX = totalsX + totalsLabelWidth + 5;
        const totalsValueWidth = totalsWidth - totalsLabelWidth - 5;

        const totalsLayout = computeTotalsLayout({
            startY: itemY + 14,
            pageBottomY: CONTENT_BOTTOM_Y,
            newPageStartY: PAGE_TOP_Y + 8,
            subtotal: invoice.subtotal,
            totalVat: invoice.total_vat,
            totalGross: invoice.total_gross,
            items: invoice.items,
            isSmallBusiness: company.is_small_business,
            priceMode,
            rounding,
            measureRowHeight: (label, value, font, fontSize) => {
                doc.font(font === "bold" ? "Invoice-Bold" : "Invoice-Regular").fontSize(fontSize);
                return Math.max(
                    doc.heightOfString(label, { width: totalsLabelWidth }),
                    doc.heightOfString(value, { width: totalsValueWidth }),
                    doc.currentLineHeight(),
                );
            },
        });

        if (totalsLayout.pageBreakBefore) {
            startNewPage();
        }

        for (const row of totalsLayout.rows) {
            doc.font("Invoice-Regular")
                .fontSize(row.fontSize)
                .fillColor(C.textSecondary)
                .text(row.label, totalsX, row.y, {
                    width: totalsLabelWidth,
                    align: "right",
                });
            doc.font("Invoice-Regular")
                .fontSize(row.fontSize)
                .fillColor(C.text)
                .text(row.value, totalsValueX, row.y, {
                    width: totalsValueWidth,
                    align: "right",
                });
        }

        // Brand accent divider strictly below all VAT rows
        doc.fillColor(C.primary)
            .rect(totalsX, totalsLayout.dividerY, totalsWidth, totalsLayout.dividerHeight)
            .fill();

        // Grand total strictly below divider
        doc.font("Invoice-Bold")
            .fontSize(totalsLayout.grandTotal.fontSize)
            .fillColor(C.text)
            .text(totalsLayout.grandTotal.label, totalsX, totalsLayout.grandTotal.y, {
                width: totalsLabelWidth,
                align: "right",
            });
        doc.font("Invoice-Bold")
            .fontSize(totalsLayout.grandTotal.fontSize)
            .fillColor(C.primary)
            .text(
                totalsLayout.grandTotal.value,
                totalsValueX,
                totalsLayout.grandTotal.y,
                {
                    width: totalsValueWidth,
                    align: "right",
                },
            );

        let sectionY = totalsLayout.endY;

        const ensureSpace = (neededHeight: number) => {
            if (sectionY + neededHeight > CONTENT_BOTTOM_Y) {
                sectionY = startNewPage();
            }
        };

        const appendSection = (heading: string | null, body: string) => {
            doc.font("Invoice-Regular").fontSize(9);
            const bodyHeight = doc.heightOfString(body, { width: pageWidth });
            const headingHeight = heading ? 14 : 0;
            ensureSpace(headingHeight + bodyHeight + 12);

            if (heading) {
                doc.font("Invoice-Bold")
                    .fontSize(9)
                    .fillColor(C.text)
                    .text(heading, PAGE_MARGIN_X, sectionY, { width: pageWidth });
                sectionY += 13;
            }
            doc.font("Invoice-Regular")
                .fontSize(9)
                .fillColor(C.textSecondary)
                .text(body, PAGE_MARGIN_X, sectionY, { width: pageWidth });
            sectionY += bodyHeight + 10;
        };

        // Notes in subtle shaded card (matching React PDF)
        if (invoice.notes) {
            doc.font("Invoice-Regular").fontSize(9);
            const notesBodyHeight = doc.heightOfString(invoice.notes, {
                width: pageWidth - 20,
            });
            const boxHeight = 14 + notesBodyHeight + 16;
            ensureSpace(boxHeight + 10);

            doc.fillColor(C.notesBg)
                .rect(PAGE_MARGIN_X, sectionY, pageWidth, boxHeight)
                .fill();
            doc.font("Invoice-Bold")
                .fontSize(9)
                .fillColor(C.text)
                .text("Notizen", PAGE_MARGIN_X + 10, sectionY + 8, {
                    width: pageWidth - 20,
                });
            doc.font("Invoice-Regular")
                .fontSize(9)
                .fillColor(C.textSecondary)
                .text(invoice.notes, PAGE_MARGIN_X + 10, sectionY + 22, {
                    width: pageWidth - 20,
                });
            sectionY += boxHeight + 12;
        }

        if (company.is_small_business) {
            appendSection(
                null,
                "Kein Ausweis von Umsatzsteuer, da Kleinunternehmer gemäß § 19 UStG.",
            );
        } else if (zeroVatText) {
            appendSection(null, zeroVatText);
        }
        if (!company.is_small_business && company.is_flat_rate_farming) {
            appendSection(
                null,
                "Durchschnittssatzbesteuerung für land- und forstwirtschaftliche Betriebe gemäß § 24 UStG. Die ausgewiesene Umsatzsteuer wird nicht an das Finanzamt abgeführt.",
            );
        }

        if (offer?.validUntil) {
            appendSection(null, `Dieses Angebot ist gültig bis ${formatDate(offer.validUntil)}.`);
        }

        // Offers show only terms written on the offer itself.
        const paymentTermsText =
            invoice.payment_terms ||
            (!offer && typeof company.payment_terms_default === "string"
                ? company.payment_terms_default
                : "");
        const skontoText = offer ? null : skontoSentence(invoice);
        const termsBody = [paymentTermsText, skontoText].filter(Boolean).join("\n");
        if (termsBody) {
            appendSection("Zahlungsbedingungen:", termsBody);
        }

        // ── GiroCode (vector QR, PDF/A-3b safe) + Bank Details ──────────────
        const girocodePayload = offer ? null : resolveZugferdGirocodePayload(invoice, company);
        const bankSummary = !offer && company.bank_iban
            ? [
                  company.bank_name ? `Bank: ${company.bank_name}` : "",
                  `IBAN: ${company.bank_iban}`,
                  company.bank_bic ? `BIC: ${company.bank_bic}` : "",
                  `Verwendungszweck: ${invoice.invoice_number}`,
              ]
                  .filter(Boolean)
                  .join("  |  ")
            : "";

        if (girocodePayload) {
            const qrSize = 68;
            const qrTextX = PAGE_MARGIN_X + qrSize + 12;
            const qrTextWidth = pageWidth - qrSize - 12;
            const qrSubtext =
                "QR-Code mit Ihrer Banking-App scannen – Empfänger, Betrag und Verwendungszweck werden automatisch übernommen.";

            doc.font("Invoice-Regular").fontSize(8);
            const subtextHeight = doc.heightOfString(qrSubtext, {
                width: qrTextWidth,
            });
            const bankHeight = bankSummary
                ? doc.heightOfString(bankSummary, { width: qrTextWidth }) + 6
                : 0;
            const blockHeight = Math.max(qrSize, 13 + subtextHeight + bankHeight) + 12;
            ensureSpace(blockHeight);

            const qrY = sectionY;
            // Solid white background + vector black QR modules (no transparency/SMask)
            doc.fillColor("#ffffff")
                .rect(PAGE_MARGIN_X, qrY, qrSize, qrSize)
                .fill();
            const qrLayout = buildVectorQrRects(
                girocodePayload,
                PAGE_MARGIN_X,
                qrY,
                qrSize,
                2,
            );
            doc.fillColor(C.text);
            for (const r of qrLayout.rects) {
                doc.rect(r.x, r.y, r.width, r.height).fill();
            }

            let textY = qrY + 2;
            doc.font("Invoice-Bold")
                .fontSize(8.5)
                .fillColor(C.text)
                .text("Bequem bezahlen mit GiroCode", qrTextX, textY, {
                    width: qrTextWidth,
                });
            textY += 13;
            doc.font("Invoice-Regular")
                .fontSize(8)
                .fillColor(C.textMuted)
                .text(qrSubtext, qrTextX, textY, { width: qrTextWidth });
            textY += subtextHeight + 6;
            if (bankSummary) {
                doc.font("Invoice-Regular")
                    .fontSize(8)
                    .fillColor(C.textSecondary)
                    .text(bankSummary, qrTextX, textY, { width: qrTextWidth });
            }

            sectionY += blockHeight;
        } else if (bankSummary) {
            appendSection("Bankverbindung:", bankSummary);
        }

        // Optional closing text from the settings ("Vielen Dank für Ihren Auftrag.")
        if (documentTexts.closing) {
            sectionY += 4;
            doc.font("Invoice-Regular").fontSize(9.5);
            const closingHeight = doc.heightOfString(documentTexts.closing, { width: pageWidth });
            ensureSpace(closingHeight + 8);
            doc.fillColor(C.text).text(documentTexts.closing, PAGE_MARGIN_X, sectionY, { width: pageWidth });
            sectionY += closingHeight + 8;
        }

        if (!xmlBuffer) {
            doc.end();
            return;
        }

        // PDFKit adds the PDF/A identification and ICC output intent. Declare the
        // Factur-X extension schema as well as its values in the XMP packet.
        const properties = [
            ["DocumentType", "Invoice document type"],
            ["DocumentFileName", "Name of the embedded invoice XML"],
            ["Version", "Factur-X version"],
            ["ConformanceLevel", "Factur-X conformance level"],
        ];
        doc.appendXML(`
<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#">
  <fx:DocumentType>INVOICE</fx:DocumentType>
  <fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>
  <fx:Version>1.0</fx:Version>
  <fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>
</rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/"
  xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
  <pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">
    <pdfaSchema:schema>Factur-X PDF/A Extension Schema</pdfaSchema:schema>
    <pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI>
    <pdfaSchema:prefix>fx</pdfaSchema:prefix>
    <pdfaSchema:property><rdf:Seq>${properties
        .map(
            ([name, description]) => `
      <rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name>
        <pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category>
        <pdfaProperty:description>${description}</pdfaProperty:description></rdf:li>`,
        )
        .join("")}
    </rdf:Seq></pdfaSchema:property>
  </rdf:li></rdf:Bag></pdfaExtension:schemas>
</rdf:Description>`);

        // PDFKit 0.18 supports `relationship`; @types/pdfkit omits it.
        const attachment = {
            name: "factur-x.xml",
            type: "text/xml",
            description: "Factur-X/ZUGFeRD Invoice Data",
            creationDate: new Date(),
            modifiedDate: new Date(),
            relationship: "Alternative",
        };
        doc.file(xmlBuffer, attachment);

        doc.end();
    });
}
