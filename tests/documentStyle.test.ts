import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    ACCENT_PRESETS,
    DEFAULT_ACCENT_COLOR,
    companyPaymentDays,
    contrastOnWhite,
    documentSettingsFromDoc,
    isReadableAccent,
    isStandardPaymentTerms,
    rechlyCreditText,
    resolveAccentColor,
    resolveDocumentTexts,
    standardPaymentTerms,
} from "../src/lib/documentStyle";
import { companyRead, companyWrite, CompanySettingsError } from "../src/lib/server/companySettings";

const input = {
    name: "Musterfirma GmbH", address_line1: "Musterstraße 1", postal_code: "12345", city: "Musterstadt",
    email: "info@musterfirma.example", bank_iban: "DE89370400440532013000",
    payment_terms_default: "Zahlbar innerhalb von 14 Tagen ohne Abzug.",
};
type Doc = Parameters<typeof companyRead>[0];
const doc = (data: Record<string, unknown> = {}) => ({ $id: "own", $createdAt: "2026-12-15T00:00:00Z", $updatedAt: "2026-12-15T00:00:00Z", ...data }) as Doc;

describe("accent colour", () => {
    it("every preset is readable on white paper", () => {
        for (const preset of ACCENT_PRESETS) assert.ok(contrastOnWhite(preset.hex) >= 4.5, preset.hex);
    });

    it("falls back to the default blue for empty, invalid or too light colours", () => {
        assert.equal(resolveAccentColor({}), DEFAULT_ACCENT_COLOR);
        assert.equal(resolveAccentColor({ accent_color: "red" }), DEFAULT_ACCENT_COLOR);
        assert.equal(resolveAccentColor({ accent_color: "#ffff00" }), DEFAULT_ACCENT_COLOR);
        assert.equal(resolveAccentColor({ accent_color: "#0E7490" }), "#0e7490");
        assert.equal(isReadableAccent("#f0f0f0"), false);
    });

    it("is validated when saved", () => {
        assert.equal(companyWrite({ ...input, accent_color: "#0E7490" }, "owner").accentColor, "#0e7490");
        assert.throws(() => companyWrite({ ...input, accent_color: "#ffff00" }, "owner"), (error: unknown) =>
            error instanceof CompanySettingsError && error.field === "accent_color");
        assert.throws(() => companyWrite({ ...input, accent_color: "blue" }, "owner"), CompanySettingsError);
        // Nothing chosen: the attribute is not written at all.
        assert.equal("accentColor" in companyWrite({ ...input, accent_color: "" }, "owner"), false);
    });
});

describe("intro and closing texts", () => {
    const company = {
        invoice_intro_text: " Sehr geehrte Damen und Herren, ",
        invoice_closing_text: "Vielen Dank.",
        offer_intro_text: "Gerne bieten wir an:",
        offer_closing_text: "",
    };

    it("picks the texts by document kind and leaves corrections without", () => {
        assert.deepEqual(resolveDocumentTexts(company, "invoice"), { intro: "Sehr geehrte Damen und Herren,", closing: "Vielen Dank." });
        assert.deepEqual(resolveDocumentTexts(company, "offer"), { intro: "Gerne bieten wir an:", closing: "" });
        assert.deepEqual(resolveDocumentTexts(company, "correction"), { intro: "", closing: "" });
        assert.deepEqual(resolveDocumentTexts(null, "invoice"), { intro: "", closing: "" });
    });

    it("are saved, read back and limited to 2,000 characters", () => {
        const data = companyWrite({ ...input, invoice_intro_text: "Hallo", offer_closing_text: "Gruß" }, "owner");
        assert.equal(data.invoiceIntroText, "Hallo");
        assert.equal(data.offerClosingText, "Gruß");
        assert.equal("invoiceClosingText" in data, false);
        const read = companyRead(doc({ ...data, accentColor: "#15803d", paymentDays: 30 }));
        assert.equal(read.invoice_intro_text, "Hallo");
        assert.equal(read.accent_color, "#15803d");
        assert.equal(read.payment_days, 30);
        assert.throws(() => companyWrite({ ...input, invoice_closing_text: "x".repeat(2001) }, "owner"), CompanySettingsError);
    });

    it("are read from a company document for the PDF", () => {
        const settings = documentSettingsFromDoc({ accentColor: "#9F1239", invoiceIntroText: "Hallo", offerIntroText: "  ", paymentDays: 21 });
        assert.equal(settings.accent_color, "#9f1239");
        assert.equal(settings.invoice_intro_text, "Hallo");
        assert.equal(settings.offer_intro_text, undefined);
        assert.equal(settings.payment_days, 21);
    });
});

describe("Rechly credit line on PDFs", () => {
    it("is on by default and can be switched off", () => {
        assert.equal(rechlyCreditText(null), "Erstellt mit Rechly · rechly.de");
        assert.equal(rechlyCreditText({}), "Erstellt mit Rechly · rechly.de");
        assert.equal(rechlyCreditText({ show_rechly_credit: true }, "en"), "Created with Rechly · rechly.de");
        assert.equal(rechlyCreditText({ show_rechly_credit: false }), null);
    });

    it("is read from a company document, missing attribute means shown", () => {
        assert.equal(documentSettingsFromDoc({}).show_rechly_credit, true);
        assert.equal(documentSettingsFromDoc({ hideRechlyCredit: null }).show_rechly_credit, true);
        assert.equal(documentSettingsFromDoc({ hideRechlyCredit: true }).show_rechly_credit, false);
    });

    it("needs no new attribute until someone switches it off", () => {
        assert.equal("hideRechlyCredit" in companyWrite({ ...input, show_rechly_credit: true }, "owner"), false);
        assert.equal("hideRechlyCredit" in companyWrite(input, "owner"), false);
        assert.equal(companyWrite({ ...input, show_rechly_credit: false }, "owner").hideRechlyCredit, true);
        // Switching it back on clears the stored flag.
        const existing = doc({ ...companyWrite(input, "owner"), hideRechlyCredit: true });
        assert.equal(companyWrite({ ...input, show_rechly_credit: true }, "owner", existing).hideRechlyCredit, false);
        assert.throws(() => companyWrite({ ...input, show_rechly_credit: "nein" }, "owner"), CompanySettingsError);
    });

    it("is read back for the settings screen", () => {
        assert.equal(companyRead(doc(companyWrite(input, "owner"))).show_rechly_credit, true);
        assert.equal(companyRead(doc({ ...companyWrite(input, "owner"), hideRechlyCredit: true })).show_rechly_credit, false);
    });
});

describe("payment term in days", () => {
    it("uses the setting, then the number in the terms text, then 14", () => {
        assert.equal(companyPaymentDays({ payment_days: 30, payment_terms_default: "Zahlbar innerhalb von 14 Tagen." }), 30);
        assert.equal(companyPaymentDays({ payment_terms_default: "Zahlbar innerhalb von 21 Tagen ohne Abzug." }), 21);
        assert.equal(companyPaymentDays({ payment_terms_default: "Nach Vereinbarung." }), 14);
        assert.equal(companyPaymentDays(null), 14);
    });

    it("is only stored when it differs from the terms text", () => {
        assert.equal("paymentDays" in companyWrite({ ...input, payment_days: 14 }, "owner"), false);
        assert.equal(companyWrite({ ...input, payment_days: 30 }, "owner").paymentDays, 30);
        assert.equal(companyWrite({ ...input, payment_days: 14 }, "owner", doc({ paymentDays: 30 })).paymentDays, 14);
        assert.throws(() => companyWrite({ ...input, payment_days: 400 }, "owner"), (error: unknown) =>
            error instanceof CompanySettingsError && error.field === "payment_days");
        assert.throws(() => companyWrite({ ...input, payment_days: 2.5 }, "owner"), CompanySettingsError);
    });

    it("writes and recognises the standard sentences", () => {
        assert.equal(standardPaymentTerms(30), "Zahlbar innerhalb von 30 Tagen ohne Abzug.");
        assert.equal(standardPaymentTerms(0), "Sofort zahlbar ohne Abzug.");
        assert.equal(standardPaymentTerms(7, "en"), "Payable within 7 days without deduction.");
        assert.equal(isStandardPaymentTerms("Zahlbar innerhalb von 14 Tagen ohne Abzug."), true);
        assert.equal(isStandardPaymentTerms(""), true);
        assert.equal(isStandardPaymentTerms("Zahlbar innerhalb von 14 Tagen, 2 % Skonto bei Zahlung in 7 Tagen."), false);
    });
});
