"use client";

/**
 * Live, to-scale sketch of the invoice/offer PDF for the document settings.
 * Mirrors the letterhead of the e-invoice PDF (src/lib/eRechnung/zugferd.ts):
 * sender and logo, title in the accent colour, recipient, intro text, items,
 * totals, payment terms, closing text, three footer columns and the optional
 * Rechly credit line. Sizes are in points of an A4 page (595 pt wide) and
 * scale with the preview width (CSS container query units).
 */
import type { CSSProperties } from "react";
import type { UserCompany } from "@/types";
import {
    DEFAULT_ACCENT_COLOR,
    RECHLY_CREDIT_TEXT,
    isReadableAccent,
    normalizeHexColor,
    showRechlyCredit,
} from "@/lib/documentStyle";
import {
    DEFAULT_NUMBER_PATTERN,
    DEFAULT_NUMBER_PREFIX,
    formatInvoiceNumber,
    validateNumberPattern,
} from "@/lib/invoiceNumbering";
import { localIsoDate } from "@/lib/localDate";

export type PreviewKind = "invoice" | "offer";

type PreviewCompany = Partial<Omit<UserCompany, "id" | "created_at" | "updated_at">>;

/** A4 points to container width units. */
const pt = (value: number) => `${((value * 100) / 595).toFixed(3)}cqw`;

const GREY = "#666666";
const DARK = "#333333";
const LINE = "#dddddd";

function money(value: number, language: string) {
    return new Intl.NumberFormat(language === "en" ? "en-GB" : "de-DE", { style: "currency", currency: "EUR" }).format(value);
}

function date(iso: string, language: string) {
    const [y, m, d] = iso.split("-");
    return language === "en" ? `${d}/${m}/${y}` : `${d}.${m}.${y}`;
}

function addDays(iso: string, days: number) {
    const value = new Date(`${iso}T12:00:00`);
    value.setDate(value.getDate() + days);
    return localIsoDate(value);
}

/** The number the next invoice would get with these settings (or a sample when the format is invalid). */
export function previewDocumentNumber(company: PreviewCompany, kind: PreviewKind): string {
    const year = new Date().getFullYear();
    if (kind === "offer") return `AN-${year}-0001`;
    const pattern = company.invoice_number_pattern?.trim() || DEFAULT_NUMBER_PATTERN;
    const prefix = company.invoice_number_prefix?.trim().slice(0, 32) || DEFAULT_NUMBER_PREFIX;
    if (validateNumberPattern(pattern) !== null) return `RE-${year}-0001`;
    const next = typeof company.next_invoice_number === "number" && company.next_invoice_number > 0 ? Math.floor(company.next_invoice_number) : 1;
    return formatInvoiceNumber({ pattern, prefix, dateISO: localIsoDate(), seq: next });
}

export function DocumentPreview({
    company,
    logo,
    kind,
    language,
    paymentDays,
    className,
}: {
    company: PreviewCompany;
    logo?: string | null;
    kind: PreviewKind;
    language: string;
    paymentDays: number;
    className?: string;
}) {
    const en = language === "en";
    const hex = normalizeHexColor(company.accent_color);
    const accent = hex && isReadableAccent(hex) ? hex : DEFAULT_ACCENT_COLOR;
    const today = localIsoDate();
    const intro = (kind === "offer" ? company.offer_intro_text : company.invoice_intro_text)?.trim() ?? "";
    const closing = (kind === "offer" ? company.offer_closing_text : company.invoice_closing_text)?.trim() ?? "";
    const smallBusiness = !!company.is_small_business;
    const flatRate = !smallBusiness && !!company.is_flat_rate_farming;
    const rate = smallBusiness ? 0 : flatRate ? 7.8 : 19;
    const items = [
        { text: en ? "Consulting" : "Beratung", qty: en ? "8 h" : "8 Std.", price: 95 },
        { text: en ? "Concept and implementation" : "Konzept und Umsetzung", qty: en ? "1 pc" : "1 Stk.", price: 1200 },
    ];
    const net = items.reduce((sum, item) => sum + (item.qty.startsWith("8") ? 8 : 1) * item.price, 0);
    const vat = Math.round(net * rate) / 100;
    const name = company.name?.trim() || (en ? "Your company" : "Ihre Firma");
    const cityLine = `${company.postal_code ?? ""} ${company.city ?? ""}`.trim();
    const number = previewDocumentNumber(company, kind);
    const title = kind === "offer" ? (en ? "OFFER" : "ANGEBOT") : en ? "INVOICE" : "RECHNUNG";
    const terms = company.payment_terms_default?.trim() || "";
    const credit = showRechlyCredit(company) ? (en ? RECHLY_CREDIT_TEXT.en : RECHLY_CREDIT_TEXT.de) : null;

    const label: CSSProperties = { color: GREY, fontSize: pt(7.5), fontWeight: 700 };
    const body: CSSProperties = { color: DARK, fontSize: pt(7.5), lineHeight: 1.3 };
    const footerColumns = [
        { title: en ? "Contact" : "Kontakt", lines: [company.email, company.phone, company.website] },
        { title: en ? "Bank details" : "Bankverbindung", lines: [company.bank_name, company.bank_iban && `IBAN: ${company.bank_iban}`, company.bank_bic && `BIC: ${company.bank_bic}`] },
        { title: en ? "Tax details" : "Steuerdaten", lines: [company.vat_id && `${en ? "VAT ID" : "USt-IdNr."}: ${company.vat_id}`, company.tax_number && `St.-Nr.: ${company.tax_number}`, company.managing_directors && `GF: ${company.managing_directors}`] },
    ];

    return (
        <div
            className={className}
            style={{ containerType: "inline-size" }}
            role="img"
            aria-label={en ? `Preview of your ${kind === "offer" ? "offer" : "invoice"} layout` : `Vorschau Ihres ${kind === "offer" ? "Angebots" : "Rechnungslayouts"}`}
            data-testid="document-preview"
        >
            <div
                className="relative flex aspect-[210/297] w-full flex-col overflow-hidden rounded-md border border-border bg-white text-black shadow-sm"
                style={{ padding: `${pt(40)} ${pt(50)} 0`, fontFamily: "Arial, Helvetica, sans-serif" }}
            >
                {/* Header: sender left, logo + title right */}
                <div className="flex items-start justify-between" style={{ gap: pt(16) }}>
                    <div className="min-w-0" style={{ maxWidth: pt(265) }}>
                        <div className="break-words font-bold" style={{ fontSize: pt(16), lineHeight: 1.15 }}>{name}</div>
                        <div style={{ color: GREY, fontSize: pt(9), marginTop: pt(4), lineHeight: 1.35 }}>
                            {company.address_line1 && <div>{company.address_line1}</div>}
                            {company.address_line2 && <div>{company.address_line2}</div>}
                            {cityLine && <div>{cityLine}</div>}
                        </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end text-right">
                        {logo && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={logo} alt="" className="object-contain object-right" style={{ maxWidth: pt(105), maxHeight: pt(48), marginBottom: pt(6) }} />
                        )}
                        <div className="font-bold" style={{ color: accent, fontSize: pt(20), lineHeight: 1.1 }} data-testid="preview-title">{title}</div>
                        <div style={{ color: GREY, fontSize: pt(10), marginTop: pt(3) }} data-testid="preview-number">{number}</div>
                    </div>
                </div>

                <div style={{ borderTop: `1px solid ${LINE}`, margin: `${pt(14)} 0 ${pt(10)}` }} />

                {/* Recipient and document data */}
                <div className="flex justify-between" style={{ gap: pt(20) }}>
                    <div style={{ fontSize: pt(9), lineHeight: 1.35 }}>
                        <div style={{ color: GREY, fontSize: pt(6.5), marginBottom: pt(4) }}>
                            {[name, company.address_line1, cityLine].filter(Boolean).join(" · ")}
                        </div>
                        <div className="font-bold" style={{ fontSize: pt(10) }}>Beispielkunde GmbH</div>
                        <div>Beispielweg 2</div>
                        <div>54321 Beispielstadt</div>
                    </div>
                    <div style={{ fontSize: pt(8), lineHeight: 1.6, minWidth: pt(160) }}>
                        <div className="flex justify-between" style={{ gap: pt(10) }}>
                            <span style={{ color: GREY }}>{kind === "offer" ? (en ? "Offer date" : "Angebotsdatum") : en ? "Invoice date" : "Rechnungsdatum"}</span>
                            <span className="font-bold">{date(today, language)}</span>
                        </div>
                        <div className="flex justify-between" style={{ gap: pt(10) }}>
                            <span style={{ color: GREY }}>{kind === "offer" ? (en ? "Valid until" : "Gültig bis") : en ? "Due date" : "Fälligkeitsdatum"}</span>
                            <span className="font-bold" data-testid="preview-due">{date(addDays(today, kind === "offer" ? 30 : paymentDays), language)}</span>
                        </div>
                    </div>
                </div>

                {intro && (
                    <p className="whitespace-pre-line break-words" style={{ fontSize: pt(9), lineHeight: 1.4, marginTop: pt(16), maxHeight: pt(64), overflow: "hidden" }} data-testid="preview-intro">
                        {intro}
                    </p>
                )}

                {/* Items */}
                <div style={{ marginTop: pt(14), fontSize: pt(8.5) }}>
                    <div className="flex font-bold" style={{ background: "#f5f5f5", color: GREY, padding: `${pt(5)} ${pt(6)}`, fontSize: pt(7.5) }}>
                        <span className="flex-1">{en ? "Description" : "Beschreibung"}</span>
                        <span style={{ width: pt(60), textAlign: "right" }}>{en ? "Qty" : "Menge"}</span>
                        <span style={{ width: pt(80), textAlign: "right" }}>{en ? "Amount" : "Betrag"}</span>
                    </div>
                    {items.map((item) => (
                        <div key={item.text} className="flex" style={{ borderBottom: "1px solid #eeeeee", padding: `${pt(6)} ${pt(6)}` }}>
                            <span className="flex-1">{item.text}</span>
                            <span style={{ width: pt(60), textAlign: "right" }}>{item.qty}</span>
                            <span style={{ width: pt(80), textAlign: "right" }}>{money((item.qty.startsWith("8") ? 8 : 1) * item.price, language)}</span>
                        </div>
                    ))}
                </div>

                {/* Totals */}
                <div className="ml-auto" style={{ width: pt(220), marginTop: pt(10), fontSize: pt(8.5) }}>
                    <div className="flex justify-between" style={{ color: GREY, padding: `${pt(2)} 0` }}>
                        <span>{en ? "Net amount" : "Nettobetrag"}</span><span>{money(net, language)}</span>
                    </div>
                    {!smallBusiness && (
                        <div className="flex justify-between" style={{ color: GREY, padding: `${pt(2)} 0` }}>
                            <span>{en ? "VAT" : "MwSt."} ({rate.toLocaleString(en ? "en-GB" : "de-DE")} %)</span><span>{money(vat, language)}</span>
                        </div>
                    )}
                    <div style={{ height: pt(1.5), background: accent, margin: `${pt(4)} 0` }} data-testid="preview-accent-line" />
                    <div className="flex justify-between font-bold" style={{ fontSize: pt(10.5) }}>
                        <span>{en ? "Total" : "Gesamtbetrag"}</span>
                        <span style={{ color: accent }}>{money(net + vat, language)}</span>
                    </div>
                </div>

                {smallBusiness && (
                    <p style={{ fontSize: pt(7.5), color: GREY, marginTop: pt(8) }}>
                        {en ? "No VAT charged under § 19 UStG (small business)." : "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet."}
                    </p>
                )}

                {kind === "invoice" && terms && (
                    <div style={{ marginTop: pt(12), fontSize: pt(8) }} data-testid="preview-terms">
                        <div className="font-bold">{en ? "Payment terms:" : "Zahlungsbedingungen:"}</div>
                        <div className="whitespace-pre-line break-words" style={{ color: DARK }}>{terms}</div>
                    </div>
                )}

                {closing && (
                    <p className="whitespace-pre-line break-words" style={{ fontSize: pt(9), lineHeight: 1.4, marginTop: pt(14), maxHeight: pt(52), overflow: "hidden" }} data-testid="preview-closing">
                        {closing}
                    </p>
                )}

                {/* Footer, pinned to the bottom like in the PDF */}
                <div className="absolute" style={{ left: pt(50), right: pt(50), top: pt(758) }}>
                    <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: pt(8) }} className="grid grid-cols-3" >
                        {footerColumns.map((column) => (
                            <div key={column.title} className="min-w-0" style={{ paddingRight: pt(8) }}>
                                <div style={label}>{column.title}</div>
                                <div style={{ ...body, marginTop: pt(3) }}>
                                    {column.lines.filter(Boolean).map((line) => (
                                        <div key={String(line)} className="truncate">{line}</div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                {credit && (
                    <div className="absolute text-center" style={{ left: pt(50), right: pt(50), top: pt(815), color: "#999999", fontSize: pt(6) }} data-testid="preview-credit">
                        {credit}
                    </div>
                )}
            </div>
        </div>
    );
}
