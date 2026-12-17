import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import PDFDocument from "pdfkit";
import type { InvoiceWithDetails, OfferWithDetails, UserCompany } from "../src/types";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";

// Record every string pdfkit draws, so the test can read the page text.
const drawn: string[] = [];
const proto = PDFDocument.prototype as unknown as { text: (...args: unknown[]) => unknown };
const originalText = proto.text;
before(() => {
    proto.text = function (this: unknown, ...args: unknown[]) {
        if (typeof args[0] === "string") drawn.push(args[0]);
        return originalText.apply(this, args);
    };
});
after(() => {
    proto.text = originalText;
});

async function render(fn: () => Promise<Buffer>) {
    drawn.length = 0;
    const buffer = await fn();
    return { buffer, text: drawn.join("\n") };
}

const company: UserCompany = {
    id: "co-1",
    name: "Muster Studio GmbH",
    address_line1: "Hauptstraße 5",
    postal_code: "10115",
    city: "Berlin",
    country: "DE",
    email: "hallo@example.invalid",
    vat_id: "DE123456789",
    bank_iban: "DE89370400440532013000",
    bank_name: "Testbank",
    payment_terms_default: "",
    created_at: 0,
    updated_at: 0,
};

const offer: OfferWithDetails = {
    id: "off-1",
    client_id: "cli-1",
    offer_number: "AN-2026-007",
    issue_date: "2026-12-01",
    valid_until: "2026-12-31",
    subtotal: 1100,
    total_vat: 209,
    total_gross: 1309,
    status: "draft",
    price_mode: "net",
    created_at: 0,
    updated_at: 0,
    client: {
        id: "cli-1",
        name: "Kunde & Söhne <AG>",
        address_line1: "Marktplatz 1",
        postal_code: "20095",
        city: "Hamburg",
        country: "DE",
        created_at: 0,
        updated_at: 0,
    },
    items: [
        {
            id: "i1", offer_id: "off-1", description: "Webdesign (Startseite) <b>fett</b> ) Tj ET \\",
            quantity: 1, unit_of_measure: "Stück", price: 1000, tax_rate_percent: 19, discount_percent: 0,
            subtotal: 1000, tax_amount: 190, total: 1190,
        },
        {
            id: "i2", offer_id: "off-1", description: "Hosting",
            quantity: 2, unit_of_measure: "Monat", price: 50, tax_rate_percent: 19, discount_percent: 0,
            subtotal: 100, tax_amount: 19, total: 119,
        },
    ],
};

describe("offer PDF renderer (B1)", () => {
    it("prints an Angebot with sender, recipient, positions, totals and validity", async () => {
        const { generateOfferPDF } = await import("../src/lib/eRechnung/zugferd");
        const { buffer, text } = await render(() => generateOfferPDF(offer, company));
        assert.equal(buffer.subarray(0, 4).toString(), "%PDF");
        assert.match(buffer.subarray(-8).toString(), /%%EOF/);
        for (const expected of [
            "ANGEBOT",
            "ANGEBOTSDATEN",
            "Angebotsnummer:",
            "AN-2026-007",
            "Angebotsdatum:",
            "01.12.2026",
            "Gültig bis:",
            "31.12.2026",
            "Dieses Angebot ist gültig bis 31.12.2026.",
            "Muster Studio GmbH",
            "Hauptstraße 5",
            "10115 Berlin",
            "Kunde & Söhne <AG>",
            "Marktplatz 1",
            "20095 Hamburg",
            "Hosting",
            "€ 1.309,00",
        ]) {
            assert.ok(text.includes(expected), `missing: ${expected}`);
        }
    });

    it("draws user text literally (no markup, no PDF operators)", async () => {
        const { generateOfferPDF } = await import("../src/lib/eRechnung/zugferd");
        const { buffer, text } = await render(() => generateOfferPDF(offer, company));
        assert.ok(text.includes("Webdesign (Startseite) <b>fett</b> ) Tj ET \\"));
        // pdfkit writes text as hex glyph runs, so the raw string never lands in the content stream.
        assert.ok(!buffer.toString("latin1").includes("<b>fett</b>"));
    });

    it("has no payment request, GiroCode or e-invoice XML", async () => {
        const { generateOfferPDF } = await import("../src/lib/eRechnung/zugferd");
        const { buffer, text } = await render(() => generateOfferPDF(offer, company));
        for (const absent of ["RECHNUNG", "Rechnungsnummer:", "Fälligkeitsdatum:", "GiroCode", "Verwendungszweck", "Zahlungsbedingungen:"]) {
            assert.ok(!text.includes(absent), `unexpected: ${absent}`);
        }
        const raw = buffer.toString("latin1");
        assert.ok(!raw.includes("factur-x.xml"));
        assert.ok(!raw.includes("/EmbeddedFiles"));
    });

    it("prints payment terms only when the offer has its own", async () => {
        const { generateOfferPDF } = await import("../src/lib/eRechnung/zugferd");
        const { text } = await render(() => generateOfferPDF({ ...offer, payment_terms: "50 % bei Auftrag" }, company));
        assert.ok(text.includes("Zahlungsbedingungen:"));
        assert.ok(text.includes("50 % bei Auftrag"));
    });

    it("leaves the invoice PDF as it was (title, due date, GiroCode, embedded XML)", async () => {
        const { generateZUGFeRDPDF } = await import("../src/lib/eRechnung/zugferd");
        const invoice: InvoiceWithDetails = {
            id: "inv-1",
            client_id: "cli-1",
            invoice_number: "RE-2026-0001",
            issue_date: "2026-12-01",
            due_date: "2026-12-15",
            subtotal: 1100,
            total_vat: 209,
            total_gross: 1309,
            status: "sent",
            created_at: 0,
            updated_at: 0,
            client: offer.client,
            items: offer.items.map((item) => ({ ...item, invoice_id: "inv-1", unit_of_measure: "C62" })),
        };
        const { buffer, text } = await render(() => generateZUGFeRDPDF(invoice, company));
        for (const expected of ["RECHNUNG", "RECHNUNGSDATEN", "Rechnungsnummer:", "Fälligkeitsdatum:", "15.12.2026", "Bequem bezahlen mit GiroCode"]) {
            assert.ok(text.includes(expected), `missing: ${expected}`);
        }
        assert.ok(!text.includes("ANGEBOT"));
        assert.match(buffer.toString("latin1"), /<fx:DocumentFileName>factur-x\.xml<\/fx:DocumentFileName>/);
    });
});

describe("Rechly credit line on invoice and offer PDFs", () => {
    const invoice: InvoiceWithDetails = {
        id: "inv-2",
        client_id: "cli-1",
        invoice_number: "RE-2026-0002",
        issue_date: "2026-12-01",
        due_date: "2026-12-15",
        subtotal: 1100,
        total_vat: 209,
        total_gross: 1309,
        status: "sent",
        created_at: 0,
        updated_at: 0,
        client: offer.client,
        items: offer.items.map((item) => ({ ...item, invoice_id: "inv-2", unit_of_measure: "C62" })),
    };
    const credit = "Erstellt mit Rechly · rechly.de";

    it("prints the credit on invoices and offers by default, on one page", async () => {
        const { generateOfferPDF, generateZUGFeRDPDF } = await import("../src/lib/eRechnung/zugferd");
        for (const fn of [() => generateZUGFeRDPDF(invoice, company), () => generateOfferPDF(offer, company)]) {
            const { buffer, text } = await render(fn);
            assert.ok(text.includes(credit), "credit line missing");
            // The line sits below the bottom margin; it must not push out a second page.
            assert.equal(buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length, 1);
        }
    });

    it("leaves the credit out when switched off", async () => {
        const { generateOfferPDF, generateZUGFeRDPDF } = await import("../src/lib/eRechnung/zugferd");
        const off = { ...company, show_rechly_credit: false };
        for (const fn of [() => generateZUGFeRDPDF(invoice, off), () => generateOfferPDF(offer, off)]) {
            const { text } = await render(fn);
            assert.ok(!text.includes("Rechly"), "credit line still printed");
        }
    });

    it("never puts the credit into the e-invoice XML", async () => {
        const { generateZUGFeRDPDF } = await import("../src/lib/eRechnung/zugferd");
        const { extractXmlFromPdf } = await import("../src/lib/eInvoiceParser");
        const { buffer } = await render(() => generateZUGFeRDPDF(invoice, company));
        const xml = extractXmlFromPdf(buffer);
        assert.ok(xml && xml.includes("RE-2026-0002"));
        assert.ok(!/Erstellt mit Rechly|rechly\.de/.test(xml!));
    });
});

type Row = Record<string, unknown> & { $id: string };

function fakeDatabases(rows: Record<string, Row[]>) {
    const base = { $createdAt: "2026-12-01T00:00:00.000Z", $updatedAt: "2026-12-01T00:00:00.000Z" };
    return {
        async getDocument(_db: string, collection: string, id: string) {
            const row = rows[collection]?.find((r) => r.$id === id);
            if (!row) throw Object.assign(new Error("Document not found"), { code: 404 });
            return { ...base, ...row };
        },
        async listDocuments(_db: string, collection: string, queries: string[] = []) {
            let documents: Row[] = (rows[collection] ?? []).map((r) => ({ ...base, ...r }));
            for (const raw of queries) {
                const q = JSON.parse(raw) as { method: string; attribute?: string; values?: unknown[] };
                if (q.method === "equal") documents = documents.filter((d) => q.values?.includes(d[q.attribute!]));
            }
            return { total: documents.length, documents };
        },
    };
}

describe("GET /api/offers/[id]/pdf (B1)", () => {
    const databases = fakeDatabases({
        offers: [
            { $id: "off-a", userId: "user-a", clientId: "cli-a", offerNumber: "AN-1", issueDate: "2026-12-01", validUntil: "2026-12-31", subtotal: 100, totalVat: 19, totalGross: 119, status: "sent" },
            { $id: "off-b", userId: "user-b", clientId: "cli-b", offerNumber: "AN-9", issueDate: "2026-12-01", subtotal: 1, totalVat: 0, totalGross: 1 },
        ],
        offer_items: [
            { $id: "it-1", offerId: "off-a", description: "Beratung", quantity: 1, unitOfMeasure: "Stück", price: 100, taxRatePercent: 19, subtotal: 100, taxAmount: 19, total: 119 },
        ],
        clients: [
            { $id: "cli-a", userId: "user-a", name: "Kunde A", addressLine1: "Weg 1", postalCode: "10115", city: "Berlin" },
            { $id: "cli-b", userId: "user-b", name: "Kunde B", addressLine1: "Weg 2", postalCode: "10115", city: "Berlin" },
        ],
        user_company: [
            { $id: "co-a", userId: "user-a", name: "Firma A", addressLine1: "Str. 1", postalCode: "10115", city: "Berlin", email: "a@example.invalid" },
            { $id: "co-b", userId: "user-b", name: "Firma B", addressLine1: "Str. 2", postalCode: "10115", city: "Berlin", email: "b@example.invalid" },
        ],
    });
    const depsFor = (userId: string | null) => ({
        createSessionClient: async () => ({
            account: {
                get: async () => {
                    if (!userId) throw new Error("No session");
                    return { $id: userId } as never;
                },
            },
        }),
        createAdminClient: async () => ({ databases: databases as never }),
    });
    const url = (id: string, query = "") => `http://localhost/api/offers/${id}/pdf${query}`;

    it("gives the owner the PDF as a download", async () => {
        const { handleOfferPdfRequest } = await import("../src/lib/server/offerPdf");
        const res = await handleOfferPdfRequest(url("off-a"), "off-a", depsFor("user-a"));
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("Content-Type"), "application/pdf");
        assert.match(res.headers.get("Content-Disposition") ?? "", /^attachment; filename="Angebot-AN-1\.pdf"/);
        const body = Buffer.from(await res.arrayBuffer());
        assert.equal(body.subarray(0, 4).toString(), "%PDF");
    });

    it("shows the PDF inline for the preview", async () => {
        const { handleOfferPdfRequest } = await import("../src/lib/server/offerPdf");
        const res = await handleOfferPdfRequest(url("off-a", "?inline=1"), "off-a", depsFor("user-a"));
        assert.equal(res.status, 200);
        assert.match(res.headers.get("Content-Disposition") ?? "", /^inline;/);
    });

    it("hides other users' offers (404)", async () => {
        const { handleOfferPdfRequest } = await import("../src/lib/server/offerPdf");
        const res = await handleOfferPdfRequest(url("off-b"), "off-b", depsFor("user-a"));
        assert.equal(res.status, 404);
        assert.equal(res.headers.get("Content-Type")?.includes("application/pdf"), false);
    });

    it("returns 404 for unknown offers and 401 without a session", async () => {
        const { handleOfferPdfRequest } = await import("../src/lib/server/offerPdf");
        assert.equal((await handleOfferPdfRequest(url("nope"), "nope", depsFor("user-a"))).status, 404);
        assert.equal((await handleOfferPdfRequest(url("off-a"), "off-a", depsFor(null))).status, 401);
    });
});
