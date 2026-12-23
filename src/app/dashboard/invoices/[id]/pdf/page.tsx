"use client";
import { effectiveZeroVat, zeroVatNotice } from "@/lib/eRechnung/zeroVat";
import {
    formatDeliveryLocation,
    formatPartyIdentifier,
} from "@/lib/eRechnung/identifierSummary";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, FileDown, FileText, Globe, Loader2, Palette, Printer } from "lucide-react";
import { toast } from "sonner";
import MissingCompanyHint from "@/components/dashboard/MissingCompanyHint";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
    Document,
    Page,
    Text,
    View,
    StyleSheet,
    PDFViewer,
    PDFDownloadLink,
    BlobProvider,
    Image,
    pdf,
} from "@react-pdf/renderer";
import QRCode from "qrcode";
import { buildGirocodePayload } from "@/lib/girocode";
import { getInvoiceById } from "@/lib/invoiceService";
import { getCompanyInfo } from "@/lib/companyService";
import { displayUnitPrice, documentLineTotal, documentRounding, formatCurrency, normalizePriceMode, formatQuantity } from "@/lib/currencyUtils";
import { formatDateGerman } from "@/lib/dateUtils";
import { formatServicePeriod, hasItemServicePeriod } from "@/lib/invoiceForm";
import { skontoSentence } from "@/lib/skonto";
import { rechlyCreditText, resolveAccentColor, resolveDocumentTexts } from "@/lib/documentStyle";
import { isPdfSafeLogo } from "@/lib/companyLogo";
import { downloadInvoiceWithFeedback } from "@/components/dashboard/eInvoiceDownloadModal";
import type { EInvoiceFormat } from "@/lib/eRechnung/downloadClient";
import { useLanguage, getTranslation, Language } from "@/contexts/LanguageContext";
import type { InvoiceWithDetails, UserCompany, InvoiceItem } from "@/types";

const styles = StyleSheet.create({
    page: {
        padding: 40,
        fontSize: 10,
        fontFamily: "Helvetica",
    },
    header: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 40,
    },
    companyInfo: {
        maxWidth: "50%",
    },
    companyName: {
        fontSize: 16,
        fontWeight: "bold",
        marginBottom: 4,
    },
    documentText: {
        fontSize: 10,
        lineHeight: 1.4,
        marginBottom: 14,
    },
    invoiceTitle: {
        fontSize: 24,
        fontWeight: "bold",
        color: "#2855d9",
        marginBottom: 4,
    },
    invoiceNumber: {
        fontSize: 12,
        color: "#666",
    },
    addresses: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 30,
    },
    addressBlock: {
        width: "45%",
    },
    addressLabel: {
        fontSize: 8,
        color: "#666",
        marginBottom: 4,
        textTransform: "uppercase",
    },
    addressName: {
        fontSize: 12,
        fontWeight: "bold",
        marginBottom: 2,
    },
    addressText: {
        fontSize: 10,
        lineHeight: 1.4,
    },
    infoRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 20,
    },
    infoItem: {
        flex: 1,
    },
    infoLabel: {
        fontSize: 8,
        color: "#666",
        marginBottom: 2,
    },
    infoValue: {
        fontSize: 11,
        fontWeight: "bold",
    },
    table: {
        marginTop: 20,
        marginBottom: 20,
    },
    tableHeader: {
        flexDirection: "row",
        backgroundColor: "#f5f5f5",
        borderBottomWidth: 1,
        borderBottomColor: "#ddd",
        paddingVertical: 8,
        paddingHorizontal: 4,
    },
    tableRow: {
        flexDirection: "row",
        borderBottomWidth: 1,
        borderBottomColor: "#eee",
        paddingVertical: 8,
        paddingHorizontal: 4,
    },
    colDescription: {
        flex: 3,
    },
    itemServicePeriod: {
        fontSize: 7,
        color: "#666666",
    },
    colQuantity: {
        flex: 1,
        textAlign: "right",
    },
    colUnit: {
        flex: 1,
        paddingLeft: 8,
    },
    colPrice: {
        flex: 1,
        textAlign: "right",
    },
    colTax: {
        flex: 0.8,
        textAlign: "right",
    },
    colTotal: {
        flex: 1.2,
        textAlign: "right",
    },
    headerText: {
        fontWeight: "bold",
        fontSize: 9,
        color: "#666",
    },
    totals: {
        marginTop: 20,
        alignItems: "flex-end",
    },
    totalRow: {
        flexDirection: "row",
        justifyContent: "flex-end",
        width: 200,
        marginBottom: 4,
    },
    totalLabel: {
        flex: 1,
        textAlign: "right",
        paddingRight: 10,
    },
    totalValue: {
        width: 80,
        textAlign: "right",
    },
    totalFinal: {
        flexDirection: "row",
        justifyContent: "flex-end",
        width: 200,
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: 2,
        borderTopColor: "#2855d9",
    },
    totalFinalLabel: {
        flex: 1,
        textAlign: "right",
        paddingRight: 10,
        fontWeight: "bold",
        fontSize: 12,
    },
    totalFinalValue: {
        width: 80,
        textAlign: "right",
        fontWeight: "bold",
        fontSize: 12,
        color: "#2855d9",
    },
    footer: {
        position: "absolute",
        bottom: 30,
        left: 40,
        right: 40,
    },
    footerDivider: {
        borderTopWidth: 1,
        borderTopColor: "#ddd",
        paddingTop: 10,
    },
    footerContent: {
        flexDirection: "row",
        justifyContent: "space-between",
    },
    footerColumn: {
        width: "30%",
    },
    footerLabel: {
        fontSize: 8,
        color: "#666",
        marginBottom: 2,
    },
    footerText: {
        fontSize: 8,
        lineHeight: 1.3,
    },
    creditLine: {
        position: "absolute",
        bottom: 16,
        left: 40,
        right: 40,
        fontSize: 6,
        color: "#999999",
        textAlign: "center",
    },
    notes: {
        marginTop: 30,
        padding: 10,
        backgroundColor: "#f9f9f9",
        borderRadius: 4,
    },
    notesLabel: {
        fontSize: 9,
        fontWeight: "bold",
        marginBottom: 4,
    },
    notesText: {
        fontSize: 9,
        lineHeight: 1.4,
    },
    paymentTerms: {
        marginTop: 20,
        fontSize: 9,
        color: "#666",
    },
});

interface InvoicePDFProps {
    invoice: InvoiceWithDetails;
    company: UserCompany | null;
    t: (key: string) => string;
    girocodeUrl?: string | null;
    language?: Language;
}

const InvoicePDF = ({
    invoice,
    company,
    t,
    girocodeUrl,
    language = "de",
}: InvoicePDFProps) => {
    const clientAddress = invoice.client
        ? [invoice.client.address_line1, [invoice.client.postal_code, invoice.client.city].filter(Boolean).join(" ")].filter(Boolean).join("\n")
        : "";
    const buyerIdLine = formatPartyIdentifier(
        invoice.e_invoice?.buyer_identifier,
        language === "en" ? "Customer ID" : "Kunden-ID",
    );
    const sellerIdLine = formatPartyIdentifier(
        invoice.e_invoice?.seller_identifier || company?.e_invoice?.seller_identifier,
        language === "en" ? "Seller ID" : "Verkäufer-ID",
    );
    const deliveryLine = formatDeliveryLocation(
        invoice.e_invoice?.delivery || company?.e_invoice?.delivery,
    );
    const zeroVatText = zeroVatNotice(effectiveZeroVat(invoice.items, company?.is_small_business, invoice.e_invoice?.zero_vat), language);
    const accent = resolveAccentColor(company);
    const documentTexts = resolveDocumentTexts(company, invoice.correction_type ? "correction" : "invoice");
    const creditText = rechlyCreditText(company, language);
    // The invoice's own terms win over the company default (same as the e-invoice PDF).
    const paymentTermsText = invoice.payment_terms?.trim() || company?.payment_terms_default || "";
    const skontoText = skontoSentence(invoice, language);

    return (
        <Document>
            <Page size="A4" style={styles.page}>
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.companyInfo}>
                        <Text style={styles.companyName}>
                            {company?.name || t("invoicePdf.company")}
                        </Text>
                        <Text style={styles.addressText}>
                            {company?.address_line1}
                            {company?.address_line2 &&
                                `\n${company.address_line2}`}
                        </Text>
                        <Text style={styles.addressText}>
                            {company?.postal_code} {company?.city}
                        </Text>
                    </View>
                    <View>
                        <Text style={[styles.invoiceTitle, { color: accent }]}>{t("invoicePdf.invoiceTitle")}</Text>
                        <Text style={styles.invoiceNumber}>
                            {invoice.invoice_number}
                        </Text>
                    </View>
                </View>

                {/* React PDF's Image is a PDF primitive and has no HTML alt attribute. */}
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                {isPdfSafeLogo(company?.logo_base64) && <Image src={company!.logo_base64} style={{ width: 100, maxHeight: 60, objectFit: "contain", marginBottom: 12 }} />}
                {/* Addresses */}
                <View style={styles.addresses}>
                    <View style={styles.addressBlock}>
                        <Text style={styles.addressLabel}>
                            {t("invoicePdf.recipient")}
                        </Text>
                        <Text style={styles.addressName}>
                            {invoice.client?.name || t("invoicePdf.unknown")}
                        </Text>
                        <Text style={styles.addressText}>{clientAddress}</Text>
                        {invoice.client?.email && (
                            <Text style={styles.addressText}>
                                {invoice.client.email}
                            </Text>
                        )}
                        {invoice.client?.vat_id && (
                            <Text style={styles.addressText}>
                                {language === "en" ? "VAT ID" : "USt-IdNr."}: {invoice.client.vat_id}
                            </Text>
                        )}
                        {buyerIdLine && (
                            <Text style={styles.addressText}>{buyerIdLine}</Text>
                        )}
                    </View>
                    <View style={styles.addressBlock}>
                        <Text style={styles.addressLabel}>
                            {t("invoicePdf.sender")}
                        </Text>
                        <Text style={styles.addressName}>{company?.name}</Text>
                        <Text style={styles.addressText}>
                            {company?.address_line1}
                            {"\n"}
                            {company?.postal_code} {company?.city}
                        </Text>
                        {company?.email && (
                            <Text style={styles.addressText}>
                                {company.email}
                            </Text>
                        )}
                        {sellerIdLine && (
                            <Text style={styles.addressText}>{sellerIdLine}</Text>
                        )}
                    </View>
                </View>

                {deliveryLine && (
                    <View style={{ marginBottom: 14, padding: 8, backgroundColor: "#f9f9f9", borderRadius: 4 }}>
                        <Text style={{ fontSize: 9, color: "#333333" }}>{deliveryLine}</Text>
                    </View>
                )}

                {/* Invoice Info */}
                <View style={styles.infoRow}>
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>{t("invoicePdf.invoiceDate")}</Text>
                        <Text style={styles.infoValue}>
                            {formatDateGerman(invoice.issue_date)}
                        </Text>
                    </View>
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>{t("invoicePdf.dueDate")}</Text>
                        <Text style={styles.infoValue}>
                            {invoice.due_date
                                ? formatDateGerman(invoice.due_date)
                                : "-"}
                        </Text>
                    </View>
                    {formatServicePeriod(
                        invoice.delivery_date_start,
                        invoice.delivery_date_end ?? invoice.delivery_date,
                    ) && (
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t("invoicePdf.servicePeriod")}</Text>
                            <Text style={styles.infoValue}>
                                {formatServicePeriod(
                                    invoice.delivery_date_start,
                                    invoice.delivery_date_end ?? invoice.delivery_date,
                                )}
                            </Text>
                        </View>
                    )}
                    {!formatServicePeriod(
                        invoice.delivery_date_start,
                        invoice.delivery_date_end ?? invoice.delivery_date,
                    ) && !hasItemServicePeriod(invoice.items) && invoice.issue_date && (
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t("invoicePdf.serviceDate")}</Text>
                            <Text style={styles.infoValue}>{formatDateGerman(invoice.issue_date)}</Text>
                        </View>
                    )}
                    {invoice.purchase_order_ref?.trim() && (
                        <View style={styles.infoItem}>
                            <Text style={styles.infoLabel}>{t("invoicePdf.purchaseOrderRef")}</Text>
                            <Text style={styles.infoValue}>
                                {invoice.purchase_order_ref.trim()}
                            </Text>
                        </View>
                    )}
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>{t("invoicePdf.currency")}</Text>
                        <Text style={styles.infoValue}>EUR</Text>
                    </View>
                </View>

                {/* Optional intro text from the settings */}
                {documentTexts.intro ? (
                    <Text style={styles.documentText}>{documentTexts.intro}</Text>
                ) : null}

                {/* Table */}
                <View style={styles.table}>
                    {/* Header */}
                    <View style={styles.tableHeader}>
                        <Text
                            style={[styles.colDescription, styles.headerText]}
                        >
                            {t("invoicePdf.description")}
                        </Text>
                        <Text style={[styles.colQuantity, styles.headerText]}>
                            {t("invoicePdf.quantity")}
                        </Text>
                        <Text style={[styles.colUnit, styles.headerText]}>
                            {t("invoicePdf.unit")}
                        </Text>
                        <Text style={[styles.colPrice, styles.headerText]}>
                            {invoice.price_mode === "gross" ? t("invoicePdf.priceGross") : t("invoicePdf.price")}
                        </Text>
                        <Text style={[styles.colTax, styles.headerText]}>
                            {t("invoicePdf.vat")}
                        </Text>
                        <Text style={[styles.colTotal, styles.headerText]}>
                            {invoice.price_mode === "gross" ? t("invoicePdf.totalGross") : t("invoicePdf.totalNet")}
                        </Text>
                    </View>

                    {/* Rows */}
                    {(invoice.items || []).map(
                        (item: InvoiceItem, index: number) => (
                            <View
                                key={item.id || index}
                                style={styles.tableRow}
                            >
                                <Text style={styles.colDescription}>
                                    {item.description}{item.gtin ? `\nGTIN: ${item.gtin}` : ""}
                                    {formatServicePeriod(item.service_date_start, item.service_date_end) && (
                                        <Text style={styles.itemServicePeriod}>
                                            {`\n${t("invoicePdf.servicePeriodShort")}: ${formatServicePeriod(item.service_date_start, item.service_date_end)}`}
                                        </Text>
                                    )}
                                </Text>
                                <Text style={styles.colQuantity}>
                                    {formatQuantity(item.quantity)}
                                </Text>
                                <Text style={styles.colUnit}>
                                    {item.unit_of_measure}
                                </Text>
                                <Text style={styles.colPrice}>
                                    {formatCurrency(displayUnitPrice(item.price, item.tax_rate_percent, normalizePriceMode(invoice.price_mode)))}
                                </Text>
                                <Text style={styles.colTax}>
                                    {item.tax_rate_percent} %
                                </Text>
                                <Text style={styles.colTotal}>
                                    {formatCurrency(documentLineTotal(item, invoice.price_mode, documentRounding(invoice.items ?? [], invoice, invoice.price_mode)))}
                                </Text>
                            </View>
                        )
                    )}
                </View>

                {/* Totals */}
                <View style={styles.totals}>
                    <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>{t("invoicePdf.subtotal")}</Text>
                        <Text style={styles.totalValue}>
                            {formatCurrency(invoice.subtotal)}
                        </Text>
                    </View>
                    <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>{t("invoicePdf.vatTotal")}</Text>
                        <Text style={styles.totalValue}>
                            {formatCurrency(invoice.total_vat)}
                        </Text>
                    </View>
                    <View style={[styles.totalFinal, { borderTopColor: accent }]}>
                        <Text style={styles.totalFinalLabel}>
                            {t("invoicePdf.grandTotal")}
                        </Text>
                        <Text style={[styles.totalFinalValue, { color: accent }]}>
                            {formatCurrency(invoice.total_gross)}
                        </Text>
                    </View>
                </View>

                {/* Notes */}
                {invoice.notes && (
                    <View style={styles.notes}>
                        <Text style={styles.notesLabel}>{t("invoicePdf.notes")}</Text>
                        <Text style={styles.notesText}>{invoice.notes}</Text>
                    </View>
                )}

                {/* Kleinunternehmer note (§19 UStG) */}
                {company?.is_small_business && (
                    <View style={styles.paymentTerms}>
                        <Text>
                            {language === "en"
                                ? "No VAT is charged according to § 19 UStG (small business regulation)."
                                : "Gemäß §19 UStG wird keine Umsatzsteuer berechnet."}
                        </Text>
                    </View>
                )}

                {/* Reason for 0 % VAT (§ 14 Abs. 4 Nr. 8, § 14a UStG) */}
                {zeroVatText && (
                    <View style={styles.paymentTerms}>
                        <Text>{zeroVatText}</Text>
                    </View>
                )}

                {/* Durchschnittssatzbesteuerung note (§24 UStG) */}
                {company?.is_flat_rate_farming && (
                    <View style={styles.paymentTerms}>
                        <Text>
                            {language === "en"
                                ? "Flat-rate taxation for agricultural and forestry businesses pursuant to § 24 UStG (German VAT Act). The VAT shown is not remitted to the tax office."
                                : "Durchschnittssatzbesteuerung für land- und forstwirtschaftliche Betriebe gemäß § 24 UStG. Die ausgewiesene Umsatzsteuer wird nicht an das Finanzamt abgeführt."}
                        </Text>
                    </View>
                )}

                {/* Payment Terms */}
                {paymentTermsText || skontoText ? (
                    <View style={styles.paymentTerms}>
                        {paymentTermsText ? <Text>{paymentTermsText}</Text> : null}
                        {skontoText ? <Text>{skontoText}</Text> : null}
                    </View>
                ) : null}

                {/* Girocode: scan-to-pay QR (EPC069-12) */}
                {girocodeUrl && (
                    <View
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                            marginTop: 14,
                        }}
                    >
                        {/* eslint-disable-next-line jsx-a11y/alt-text */}
                        <Image
                            src={girocodeUrl}
                            style={{ width: 64, height: 64 }}
                        />
                        <View style={{ maxWidth: 240 }}>
                            <Text style={{ fontSize: 8, fontWeight: 700 }}>
                                {language === "en"
                                    ? "Convenient payment with GiroCode"
                                    : "Bequem bezahlen mit Girocode"}
                            </Text>
                            <Text style={{ fontSize: 7, color: "#555555" }}>
                                {language === "en"
                                    ? "Scan QR code with your banking app – recipient, amount and reference are transferred automatically."
                                    : "QR-Code mit Ihrer Banking-App scannen – Empfänger, Betrag und Verwendungszweck werden automatisch übernommen."}
                            </Text>
                        </View>
                    </View>
                )}

                {/* Optional closing text from the settings */}
                {documentTexts.closing ? (
                    <Text style={[styles.documentText, { marginTop: 14, marginBottom: 0 }]}>{documentTexts.closing}</Text>
                ) : null}

                {/* Footer */}
                <View style={styles.footer}>
                    <View style={styles.footerDivider}>
                        <View style={styles.footerContent}>
                            <View style={styles.footerColumn}>
                                <Text style={styles.footerLabel}>{t("invoicePdf.contact")}</Text>
                                <Text style={styles.footerText}>
                                    {company?.email}
                                    {company?.phone && `\n${company.phone}`}
                                    {company?.website && `\n${company.website}`}
                                </Text>
                            </View>
                            <View style={styles.footerColumn}>
                                <Text style={styles.footerLabel}>
                                    {t("invoicePdf.bankDetails")}
                                </Text>
                                <Text style={styles.footerText}>
                                    {company?.bank_name}
                                    {company?.bank_iban &&
                                        `\nIBAN: ${company.bank_iban}`}
                                    {company?.bank_bic &&
                                        `\nBIC: ${company.bank_bic}`}
                                </Text>
                            </View>
                            <View style={styles.footerColumn}>
                                <Text style={styles.footerLabel}>{t("invoicePdf.tax")}</Text>
                                <Text style={styles.footerText}>
                                    {company?.vat_id &&
                                        `USt-IdNr.: ${company.vat_id}`}
                                    {company?.tax_number &&
                                        `\nSt.-Nr.: ${company.tax_number}`}
                                </Text>
                            </View>
                        </View>
                    </View>
                </View>

                {/* Small "made with Rechly" credit; can be switched off in the settings */}
                {creditText ? <Text style={styles.creditLine}>{creditText}</Text> : null}
            </Page>
        </Document>
    );
};

export default function InvoicePDFPage() {
    const router = useRouter();
    const params = useParams();
    const searchParams = useSearchParams();
    const invoiceId = params.id as string;
    const shouldPrint = searchParams.get("print") === "true";
    const { language: currentLang } = useLanguage();
    const [pdfLanguage, setPdfLanguage] = useState<Language>(
        (currentLang as Language) || "de",
    );
    const t = useCallback(
        (key: string) => getTranslation(pdfLanguage, key),
        [pdfLanguage],
    );

    const [loading, setLoading] = useState(true);
    const [invoice, setInvoice] = useState<InvoiceWithDetails | null>(null);
    const [company, setCompany] = useState<UserCompany | null>(null);
    const [girocodeUrl, setGirocodeUrl] = useState<string | null>(null);
    const [printing, setPrinting] = useState(false);
    // Show the PDF inside the page only where the browser can (not on phones or without a PDF viewer).
    const [inlinePdf, setInlinePdf] = useState(true);
    useEffect(() => {
        const narrow = window.matchMedia("(max-width: 767px)");
        const update = () => setInlinePdf(!narrow.matches && navigator.pdfViewerEnabled !== false);
        update();
        narrow.addEventListener("change", update);
        return () => narrow.removeEventListener("change", update);
    }, []);
    const [downloadingFormat, setDownloadingFormat] =
        useState<EInvoiceFormat | null>(null);
    const printFrameRef = useRef<HTMLIFrameElement>(null);

    const handleDownloadEInvoice = async (format: EInvoiceFormat) => {
        setDownloadingFormat(format);
        try {
            await downloadInvoiceWithFeedback({
                invoiceId,
                invoiceNumber: invoice?.invoice_number,
                format,
                t,
                onNavigate: (path) => router.push(path),
            });
        } finally {
            setDownloadingFormat(null);
        }
    };

    useEffect(() => {
        if (invoiceId) {
            loadData();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invoiceId]);

    const loadData = async () => {
        try {
            setLoading(true);
            const [invoiceData, companyData] = await Promise.all([
                getInvoiceById(invoiceId),
                getCompanyInfo(),
            ]);
            setInvoice(invoiceData);
            setCompany(companyData);
        } catch (error) {
            console.error("Error loading data:", error);
            toast.error(t("invoicePdf.loadError"));
            router.push("/dashboard/invoices");
        } finally {
            setLoading(false);
        }
    };

    // Regenerate GiroCode when invoice, company, or PDF language changes
    useEffect(() => {
        if (
            !invoice ||
            !company?.bank_iban ||
            invoice.correction_type ||
            invoice.total_gross <= 0
        ) {
            setGirocodeUrl(null);
            return;
        }

        const refPrefix = pdfLanguage === "en" ? "Invoice" : "Rechnung";
        const payload = buildGirocodePayload({
            name: company.name,
            iban: company.bank_iban,
            bic: company.bank_bic,
            amount: invoice.total_gross,
            reference: `${refPrefix} ${invoice.invoice_number}`,
        });

        if (payload) {
            QRCode.toDataURL(payload, {
                errorCorrectionLevel: "M",
                margin: 1,
                width: 256,
            })
                .then((url) => setGirocodeUrl(url))
                .catch((err) => {
                    console.error("QR Code generation error:", err);
                    setGirocodeUrl(null);
                });
        } else {
            setGirocodeUrl(null);
        }
    }, [invoice, company, pdfLanguage]);

    /**
     * Print the actual A4 PDF document (not the on-screen viewer).
     * The viewer renders inside an iframe/canvas, so printing the page
     * directly produces a framed, off-white bitmap in the printout —
     * printing the PDF blob itself keeps vector quality and exact A4
     * edges, including macOS "Save as PDF".
     */
    const handlePrint = useCallback(async () => {
        if (!invoice) return;
        setPrinting(true);
        try {
            const blob = await pdf(
                <InvoicePDF
                    invoice={invoice}
                    company={company}
                    t={t}
                    girocodeUrl={girocodeUrl}
                    language={pdfLanguage}
                />,
            ).toBlob();
            const url = URL.createObjectURL(blob);
            const frame = printFrameRef.current;
            if (!frame || !frame.contentWindow) {
                throw new Error("print frame unavailable");
            }
            await new Promise<void>((resolve, reject) => {
                const timer = setTimeout(
                    () => reject(new Error("print frame timed out")),
                    15000,
                );
                frame.onload = () => {
                    clearTimeout(timer);
                    resolve();
                };
                frame.src = url;
            });
            frame.contentWindow.focus();
            frame.contentWindow.print();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (error) {
            console.error("PDF print failed, falling back to page print:", error);
            window.print();
        } finally {
            setPrinting(false);
        }
    }, [invoice, company, t, girocodeUrl, pdfLanguage]);

    useEffect(() => {
        if (!loading && invoice && shouldPrint) {
            // Delay to ensure PDF is rendered
            setTimeout(handlePrint, 1000);
        }
    }, [loading, invoice, shouldPrint, handlePrint]);

    if (loading) {
        return (
            <div className="flex flex-col items-center gap-3 py-12">
                <Loader2 className="size-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">{t("invoicePdf.loading")}</p>
            </div>
        );
    }

    if (!invoice) {
        return null;
    }

    const downloadFileName = `${
        pdfLanguage === "en" ? "Invoice" : "Rechnung"
    }_${invoice.invoice_number}.pdf`;

    return (
        <div className="flex flex-col gap-4">
            {/* New users can reach the PDF before the settings: an empty sender matters more than the GiroCode */}
            {!company?.name?.trim() && <MissingCompanyHint className="no-print" />}

            {/* Informative notice if IBAN is missing for GiroCode */}
            {company?.name?.trim() && !company?.bank_iban && (
                <Alert className="no-print">
                    <AlertTitle>
                        {pdfLanguage === "en"
                            ? "GiroCode not included on this invoice"
                            : "Kein GiroCode auf dieser Rechnung"}
                    </AlertTitle>
                    <AlertDescription>
                        <span className="flex flex-col items-start gap-3">
                            <span>
                                {pdfLanguage === "en"
                                    ? "A GiroCode (SEPA QR payment code) could not be generated because no IBAN is configured in your company settings. Add your IBAN under Settings > Bank Details to automatically include a GiroCode on your invoices."
                                    : "Auf dieser Rechnung wird kein GiroCode (SEPA-QR-Code) angezeigt, da in den Unternehmenseinstellungen noch keine IBAN hinterlegt ist. Hinterlegen Sie Ihre IBAN in den Einstellungen unter Bankverbindung, um den GiroCode automatisch einzubinden."}
                            </span>
                            <Button type="button" size="sm" onClick={() => router.push("/dashboard/settings")}>
                                {pdfLanguage === "en" ? "Configure IBAN" : "IBAN hinterlegen"}
                            </Button>
                        </span>
                    </AlertDescription>
                </Alert>
            )}

            {/* Toolbar - hidden when printing */}
            <Card className="no-print">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-1">
                    <div className="flex flex-wrap items-center gap-3">
                        <Button type="button" variant="outline" onClick={() => router.push(`/dashboard/invoices/${invoiceId}`)}>
                            <ArrowLeft />
                            {t("invoicePdf.back")}
                        </Button>
                        <span className="font-medium">PDF: {invoice.invoice_number}</span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => router.push("/dashboard/settings?tab=design")}>
                            <Palette />
                            {t("invoicePdf.customize")}
                        </Button>
                    </div>

                    {/* On phones: language on its own row, then the four actions as an even 2 × 2 grid */}
                    <div className="flex flex-wrap items-center gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:[&_button]:w-full">
                        {/* Language Switcher for Invoice */}
                        <div className="flex items-center gap-2 max-sm:col-span-2">
                        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                            <Globe className="size-4" />
                            {pdfLanguage === "en" ? "Language:" : "Sprache:"}
                        </span>
                        <div className="inline-flex rounded-lg bg-muted p-1 max-sm:[&_button]:w-auto" role="group" aria-label={pdfLanguage === "en" ? "Language" : "Sprache"}>
                            {([
                                { label: "Deutsch", value: "de" },
                                { label: "English", value: "en" },
                            ] as Array<{ label: string; value: Language }>).map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => setPdfLanguage(option.value)}
                                    aria-pressed={pdfLanguage === option.value}
                                    className={cn(
                                        "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                                        pdfLanguage === option.value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                        </div>

                        <Button type="button" variant="outline" disabled={printing} onClick={() => void handlePrint()}>
                            {printing ? <Loader2 className="animate-spin" /> : <Printer />}
                            {t("invoicePdf.print")}
                        </Button>
                        <Button type="button" variant="outline" disabled={downloadingFormat === "zugferd"}
                            onClick={() => void handleDownloadEInvoice("zugferd")} title={t("erechnung.zugferdTooltip")}>
                            {downloadingFormat === "zugferd" ? <Loader2 className="animate-spin" /> : <FileDown />}
                            {t("erechnung.downloadZUGFeRDBtn")}
                        </Button>
                        <Button type="button" variant="outline" disabled={downloadingFormat === "xrechnung"}
                            onClick={() => void handleDownloadEInvoice("xrechnung")} title={t("erechnung.xrechnungTooltip")}>
                            {downloadingFormat === "xrechnung" ? <Loader2 className="animate-spin" /> : <FileText />}
                            {t("erechnung.downloadXRechnungBtn")}
                        </Button>
                        <PDFDownloadLink
                            document={
                                <InvoicePDF
                                    invoice={invoice}
                                    company={company}
                                    t={t}
                                    girocodeUrl={girocodeUrl}
                                    language={pdfLanguage}
                                />
                            }
                            fileName={downloadFileName}
                        >
                            {({ loading: pdfLoading }) => (
                                <Button type="button" disabled={pdfLoading}>
                                    {pdfLoading ? <Loader2 className="animate-spin" /> : <Download />}
                                    {t("invoicePdf.download")}
                                </Button>
                            )}
                        </PDFDownloadLink>
                    </div>
                </CardContent>
            </Card>

            {/* PDF Viewer. Phone browsers show an embedded PDF blank or as one still page, so they get a button instead. */}
            {inlinePdf ? (
                <div style={{ height: "calc(100vh - 200px)", minHeight: 600 }}>
                    <PDFViewer width="100%" height="100%" showToolbar={false}>
                        <InvoicePDF
                            invoice={invoice}
                            company={company}
                            t={t}
                            girocodeUrl={girocodeUrl}
                            language={pdfLanguage}
                        />
                    </PDFViewer>
                </div>
            ) : (
                <Card className="no-print" data-testid="pdf-phone-fallback">
                    <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
                        <FileText className="size-10 text-muted-foreground" aria-hidden="true" />
                        <p className="font-medium">{t("invoicePdf.phoneTitle")}</p>
                        <p className="max-w-sm text-sm text-muted-foreground">{t("invoicePdf.phoneHint")}</p>
                        <BlobProvider
                            document={
                                <InvoicePDF
                                    invoice={invoice}
                                    company={company}
                                    t={t}
                                    girocodeUrl={girocodeUrl}
                                    language={pdfLanguage}
                                />
                            }
                        >
                            {({ url, loading: blobLoading, error }) =>
                                url && !blobLoading ? (
                                    <Button asChild size="lg" className="mt-2">
                                        <a href={url} target="_blank" rel="noopener">
                                            <ExternalLink />
                                            {t("invoicePdf.openPdf")}
                                        </a>
                                    </Button>
                                ) : error ? (
                                    <p className="text-sm text-destructive">{t("invoicePdf.loadError")}</p>
                                ) : (
                                    <Button type="button" size="lg" className="mt-2" disabled>
                                        <Loader2 className="animate-spin" />
                                        {t("invoicePdf.loading")}
                                    </Button>
                                )
                            }
                        </BlobProvider>
                    </CardContent>
                </Card>
            )}

            {/* Hidden frame that prints the true PDF document */}
            <iframe
                ref={printFrameRef}
                title="print"
                style={{ display: "none" }}
                aria-hidden="true"
                tabIndex={-1}
            />

            {/* Print Styles (fallback path) */}
            <style jsx global>{`
                @media print {
                    @page {
                        size: A4;
                        margin: 0;
                    }
                    .no-print {
                        display: none !important;
                    }
                }
            `}</style>
        </div>
    );
}
