import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sidecarFetch, validateEInvoice, validatorUrl } from "../src/lib/server/einvoiceValidator";
import { generateXRechnungXML } from "../src/lib/eRechnung/xrechnung";
import { generateZUGFeRDPDF } from "../src/lib/eRechnung/zugferd";
import { complianceCases } from "./fixtures/compliance-cases";

/**
 * Live checks against a running validator sidecar (services/validator).
 * Skipped unless EINVOICE_VALIDATOR_URL is set, so `npm test` needs no Java.
 */
const url = validatorUrl();
const bytes = (text: string) => new TextEncoder().encode(text);

describe("validator sidecar (live)", { skip: url ? false : "EINVOICE_VALIDATOR_URL not set" }, () => {
    const send = url ? sidecarFetch(url) : null;

    it("accepts every Rechly compliance case as XRechnung and as ZUGFeRD PDF", async () => {
        for (const [name, { invoice, company }] of Object.entries(complianceCases())) {
            const xml = await validateEInvoice(bytes(generateXRechnungXML(invoice, company, "xrechnung")), send);
            assert.equal(xml.status, "valid", `${name} XRechnung: ${JSON.stringify([...xml.kosit.findings, ...xml.mustang.findings].slice(0, 3))}`);
            // Both validators must really have run: an unreachable one would not fail the status.
            assert.equal(xml.kosit.available && xml.kosit.applicable, true, `${name}: KoSIT did not run`);
            assert.equal(xml.mustang.available, true, `${name}: Mustang did not run`);
            assert.equal(xml.kosit.status, "valid", `${name} KoSIT`);
            if (name === "multipage") continue; // one PDF is enough for the slow case
            const pdf = await validateEInvoice(new Uint8Array(await generateZUGFeRDPDF(invoice, company)), send);
            assert.equal(pdf.status, "valid", `${name} PDF`);
            assert.equal(pdf.mustang.available, true, `${name}: Mustang did not run on the PDF`);
            assert.equal(pdf.mustang.pdf?.status, "valid", `${name} PDF/A`);
        }
    });

    it("accepts the UBL invoice and credit note used by the inbox tests", async () => {
        for (const name of ["ubl-invoice.xml", "ubl-creditnote.xml"]) {
            const result = await validateEInvoice(new Uint8Array(readFileSync(join(__dirname, "fixtures", "einvoice", name))), send);
            assert.equal(result.status, "valid", `${name}: ${JSON.stringify([...result.kosit.findings, ...result.mustang.findings].filter((f) => f.severity !== "info").slice(0, 3))}`);
            assert.equal(result.kosit.available && result.kosit.applicable, true, `${name}: KoSIT did not run`);
            assert.equal(result.kosit.status, "valid", name);
            assert.equal(result.mustang.available, true, `${name}: Mustang did not run`);
        }
    });

    it("finds the errors in a broken XRechnung", async () => {
        const { invoice, company } = complianceCases().identifiers;
        const broken = generateXRechnungXML(invoice, company, "xrechnung")
            .replace(/<ram:GrandTotalAmount>[^<]*<\/ram:GrandTotalAmount>/, "<ram:GrandTotalAmount>999.00</ram:GrandTotalAmount>")
            .replace(/<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/, "");
        const result = await validateEInvoice(bytes(broken), send);
        assert.equal(result.status, "invalid");
        const codes = new Set([...result.kosit.findings, ...result.mustang.findings].map((f) => f.code));
        assert.ok(codes.has("BR-CO-15") && codes.has("BR-DE-15"), [...codes].join(","));
    });
});
