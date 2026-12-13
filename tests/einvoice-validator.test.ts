import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
    EINVOICE_MAX_BYTES,
    EInvoiceIntakeError,
    checkInvoiceXml,
    checkUpload,
    detectFormat,
    hasDtd,
    rootElementName,
    sniffKind,
} from "../src/lib/einvoice/intake";
import {
    cleanMessage,
    explainRule,
    overallStatus,
    parseKositReport,
    parseMustangReport,
    ruleCode,
    simplifyLocation,
} from "../src/lib/einvoice/validationReport";
import { validateEInvoice, validatorUrl, type SidecarFetch } from "../src/lib/server/einvoiceValidator";
import { VALIDATE_LIMITS, handleValidateEInvoice } from "../src/lib/server/einvoiceValidateHandler";
import { generateXRechnungXML } from "../src/lib/eRechnung/xrechnung";
import { complianceCases } from "./fixtures/compliance-cases";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", "einvoice", name), "utf8");
const bytes = (text: string) => new TextEncoder().encode(text);
const { invoice, company } = complianceCases().identifiers;
const xrechnung = generateXRechnungXML(invoice, company, "xrechnung");
const en16931 = generateXRechnungXML(invoice, company, "en16931");

const VALID_MUSTANG = `<?xml version="1.0"?><validation filename="upload.xml"><xml><info><profile>urn:cen.eu:en16931:2017</profile></info><messages></messages><summary status="valid"/></xml><messages></messages><summary status="valid"/></validation>`;
const VALID_KOSIT = `<?xml version="1.0"?><rep:report xmlns:rep="r" xmlns:s="s" valid="true"><rep:scenarioMatched><s:scenario><s:name>EN16931 XRechnung (CII)</s:name></s:scenario><rep:validationStepResult id="val-xsd" valid="true"/></rep:scenarioMatched><rep:assessment><rep:accept/></rep:assessment></rep:report>`;

function fakeSidecar(overrides: Partial<Record<"/kosit" | "/mustang", () => { ok: boolean; text: string }>> = {}) {
    const calls: Array<{ path: string; size: number }> = [];
    const send: SidecarFetch = async (path, body) => {
        calls.push({ path, size: body.length });
        const override = overrides[path];
        if (override) return override();
        return { ok: true, text: path === "/kosit" ? VALID_KOSIT : VALID_MUSTANG };
    };
    return { send, calls };
}

describe("e-invoice intake", () => {
    it("decides the type from the bytes, not from a name", () => {
        assert.equal(sniffKind(bytes("%PDF-1.7\n…")), "pdf");
        assert.equal(sniffKind(bytes('<?xml version="1.0"?><Invoice/>')), "xml");
        assert.equal(sniffKind(bytes("﻿  \n<rsm:CrossIndustryInvoice/>")), "xml");
        assert.equal(sniffKind(new Uint8Array([0xff, 0xfe, 0x3c, 0x00, 0x61, 0x00])), "xml"); // UTF-16 LE BOM
        assert.equal(sniffKind(bytes("PK\u0003\u0004 zip")), "unknown");
        assert.equal(sniffKind(bytes("MZ exe")), "unknown");
        assert.equal(sniffKind(bytes("{\"json\":true}")), "unknown");
        assert.equal(sniffKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), "unknown");
    });

    it("rejects empty, oversized and wrong-type uploads", () => {
        const code = (fn: () => unknown) => {
            try {
                fn();
                return "ok";
            } catch (error) {
                return error instanceof EInvoiceIntakeError ? `${error.code}:${error.status}` : "other";
            }
        };
        assert.equal(code(() => checkUpload(new Uint8Array())), "empty:400");
        assert.equal(code(() => checkUpload(new Uint8Array(EINVOICE_MAX_BYTES + 1).fill(0x20))), "too_large:413");
        assert.equal(code(() => checkUpload(bytes("GIF89a"))), "unsupported_type:415");
        assert.equal(checkUpload(bytes(xrechnung)), "xml");
    });

    it("refuses XML with a DTD or entity declaration (XXE, entity bombs)", () => {
        const xxe = xrechnung.replace("?>", '?>\n<!DOCTYPE x [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>');
        const bomb = '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><Invoice>&lol2;</Invoice>';
        assert.equal(hasDtd(xxe), true);
        assert.equal(hasDtd(bomb), true);
        assert.equal(hasDtd("<a><!entity x 'y'></a>"), true);
        assert.equal(hasDtd(xrechnung), false);
        for (const hostile of [xxe, bomb]) {
            assert.throws(() => checkInvoiceXml(bytes(hostile)), (e: unknown) => e instanceof EInvoiceIntakeError && e.code === "dtd_not_allowed");
        }
    });

    it("requires an invoice root element and valid encoding", () => {
        assert.equal(rootElementName('<?xml version="1.0"?><!-- c --><rsm:CrossIndustryInvoice xmlns:rsm="x"/>'), "CrossIndustryInvoice");
        assert.equal(rootElementName("<Invoice xmlns='urn:oasis'/>"), "Invoice");
        assert.throws(() => checkInvoiceXml(bytes("<html><body/></html>")), (e: unknown) => e instanceof EInvoiceIntakeError && e.code === "not_an_invoice");
        assert.throws(() => checkInvoiceXml(new Uint8Array([0x3c, 0x61, 0x3e, 0xff, 0xfe, 0xfd])), (e: unknown) => e instanceof EInvoiceIntakeError && e.code === "bad_encoding");
    });

    it("detects syntax and profile, and flags profiles that are not e-invoices", () => {
        const x = detectFormat(checkInvoiceXml(bytes(xrechnung)));
        assert.deepEqual([x.syntax, x.profile, x.isEInvoice, x.label], ["CII", "xrechnung", true, "XRechnung 3.0 (CII)"]);
        const e = detectFormat(checkInvoiceXml(bytes(en16931)));
        assert.deepEqual([e.profile, e.isEInvoice], ["en16931", true]);
        const cii = (id: string) => detectFormat(checkInvoiceXml(bytes(en16931.replace("urn:cen.eu:en16931:2017", id))));
        assert.deepEqual([cii("urn:factur-x.eu:1p0:minimum").profile, cii("urn:factur-x.eu:1p0:minimum").isEInvoice], ["minimum", false]);
        assert.deepEqual([cii("urn:factur-x.eu:1p0:basicwl").profile, cii("urn:factur-x.eu:1p0:basicwl").isEInvoice], ["basic_wl", false]);
        assert.deepEqual([cii("urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:basic").profile, cii("urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:basic").isEInvoice], ["basic", true]);
        assert.equal(cii("urn:cen.eu:en16931:2017#conformant#urn:factur-x.eu:1p0:extended").profile, "extended");
        // Early Factur-X 1.0 / ZUGFeRD 2.0 files name the profile at the end of the id.
        for (const id of [
            "urn:cen.eu:en16931:2017:compliant:factur-x.eu:1p0:en16931",
            "urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931",
            "urn:cen.eu:en16931:2017#compliant#urn:zugferd.de:2p0:comfort",
        ]) {
            assert.deepEqual([cii(id).profile, cii(id).isEInvoice], ["en16931", true], id);
        }
        // An id that only starts like EN 16931 is not taken for it.
        assert.equal(cii("urn:cen.eu:en16931:2017#compliant#urn:example.org:other:1p0").profile, "unknown");
        assert.equal(cii("urn:cen.eu:en16931:2017:compliant:factur-x.eu:1p0:basicwl").isEInvoice, false);
        const ubl = detectFormat(checkInvoiceXml(bytes('<ubl:CreditNote xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2" xmlns:cbc="c"><cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID></ubl:CreditNote>')));
        assert.deepEqual([ubl.syntax, ubl.documentType, ubl.label], ["UBL", "CreditNote", "XRechnung 3.0 (UBL CreditNote)"]);
    });
});

describe("validation reports", () => {
    it("reads a rejected KoSIT report with German explanations", () => {
        const report = parseKositReport(fixture("kosit-report-rejected.xml"));
        assert.equal(report.status, "invalid");
        assert.equal(report.detail, "EN16931 XRechnung (CII)");
        assert.deepEqual(report.findings.map((f) => f.code), ["BR-CO-15", "BR-CO-16", "BR-DE-15"]);
        assert.ok(report.findings.every((f) => f.severity === "error" && f.explanation));
        assert.match(report.findings[2].explanation!, /Käuferreferenz/);
        assert.equal(report.findings[0].location, "/CrossIndustryInvoice");
    });

    it("treats an unreadable document as invalid", () => {
        const report = parseKositReport(fixture("kosit-report-unreadable.xml"));
        assert.equal(report.status, "invalid");
        assert.match(report.findings[0].message, /DOCTYPE is disallowed/);
    });

    it("reads an invalid Mustang report and strips technical suffixes", () => {
        const report = parseMustangReport(fixture("mustang-report-invalid.xml"));
        assert.equal(report.status, "invalid");
        assert.equal(report.pdf, undefined);
        assert.deepEqual(report.findings.map((f) => f.code), ["BR-CO-15", "BR-CO-16", "BR-DE-15"]);
        assert.doesNotMatch(report.findings[2].message, /xslt|\[ID /);
        assert.match(report.profile ?? "", /xrechnung_3\.0/);
    });

    it("keeps notices as information and reports the PDF/A result", () => {
        const withNotice = parseMustangReport(readFileSync(join(__dirname, "..", "docs", "validation", "mustang-identifiers.xml"), "utf8"));
        assert.equal(withNotice.status, "valid");
        assert.equal(withNotice.pdf?.status, "valid");
        assert.deepEqual(withNotice.findings.map((f) => [f.severity, f.code]), [["info", "BR-DE-21"]]);
        const brokenPdf = parseMustangReport('<validation><pdf><error type="23">XMP Metadata: ConformanceLevel not found</error><summary status="invalid"/></pdf><summary status="invalid"/></validation>');
        assert.equal(brokenPdf.status, "invalid");
        assert.equal(brokenPdf.pdf?.findings[0].message, "XMP Metadata: ConformanceLevel not found");
    });

    it("explains rules and tidies messages and locations", () => {
        assert.equal(ruleCode("[BR-DE-15] Das Element …"), "BR-DE-15");
        assert.equal(ruleCode("text [ID BR-CO-10] from /xslt/x.xslt)"), "BR-CO-10");
        assert.equal(ruleCode("no rule here"), undefined);
        assert.equal(cleanMessage('A &quot;b&quot;  c [ID BR-1] from /xslt/a.xslt)'), 'A "b" c');
        assert.match(explainRule("BR-DE-1")!, /Zahlungsanweisungen/);
        assert.match(explainRule("BR-CL-23")!, /Codeliste/);
        assert.match(explainRule("BR-S-02")!, /Umsatzsteuer-Kategorie/);
        assert.equal(explainRule(undefined), undefined);
        assert.equal(simplifyLocation("/Q{urn:x}CrossIndustryInvoice[1]/*:Seller[namespace-uri()='urn:y'][1]"), "/CrossIndustryInvoice/Seller");
    });

    it("combines statuses: errors win, unavailable validators do not count", () => {
        const r = (status: "valid" | "warnings" | "invalid" | "unchecked", available = true, applicable = true) => ({ available, applicable, status, findings: [] });
        assert.equal(overallStatus([r("valid"), r("invalid")]), "invalid");
        assert.equal(overallStatus([r("valid"), r("warnings")]), "warnings");
        assert.equal(overallStatus([r("valid"), r("unchecked", true, false)]), "valid");
        assert.equal(overallStatus([r("unchecked", false), r("unchecked", false)]), "unchecked");
    });
});

describe("validateEInvoice", () => {
    it("runs KoSIT only for XRechnung and Mustang for everything", async () => {
        const a = fakeSidecar();
        const x = await validateEInvoice(bytes(xrechnung), a.send);
        assert.equal(x.status, "valid");
        assert.deepEqual(a.calls.map((c) => c.path).sort(), ["/kosit", "/mustang"]);
        assert.match(x.file.sha256, /^[0-9a-f]{64}$/);

        const b = fakeSidecar();
        const e = await validateEInvoice(bytes(en16931), b.send);
        assert.deepEqual(b.calls.map((c) => c.path), ["/mustang"]);
        assert.equal(e.kosit.applicable, false);
        assert.equal(e.status, "valid");
    });

    it("never sends a hostile XML to the sidecar", async () => {
        const sidecar = fakeSidecar();
        const xxe = xrechnung.replace("?>", '?>\n<!DOCTYPE x [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>');
        await assert.rejects(validateEInvoice(bytes(xxe), sidecar.send), (e: unknown) => e instanceof EInvoiceIntakeError && e.code === "dtd_not_allowed");
        assert.equal(sidecar.calls.length, 0);
    });

    it("survives a sidecar outage with status 'unchecked'", async () => {
        const down: SidecarFetch = async () => {
            throw new Error("ECONNREFUSED");
        };
        const result = await validateEInvoice(bytes(xrechnung), down);
        assert.equal(result.status, "unchecked");
        assert.equal(result.kosit.available, false);
        assert.equal(result.mustang.available, false);
        assert.equal((await validateEInvoice(bytes(xrechnung), null)).status, "unchecked");
        const garbage = fakeSidecar({ "/mustang": () => ({ ok: true, text: "not xml at all" }), "/kosit": () => ({ ok: false, text: "" }) });
        assert.equal((await validateEInvoice(bytes(xrechnung), garbage.send)).status, "unchecked");
    });

    it("marks a plain PDF as having no invoice data", async () => {
        const sidecar = fakeSidecar({ "/mustang": () => ({ ok: true, text: '<validation><pdf><summary status="invalid"/></pdf><summary status="invalid"/></validation>' }) });
        const result = await validateEInvoice(bytes("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"), sidecar.send);
        assert.equal(result.hasInvoiceData, false);
        assert.equal(result.format, null);
        assert.equal(result.kosit.applicable, false);
        assert.equal(result.status, "invalid");
    });

    it("reads the sidecar URL only when it is a http(s) URL", () => {
        assert.equal(validatorUrl({ EINVOICE_VALIDATOR_URL: " http://validator:8080/ " }), "http://validator:8080");
        assert.equal(validatorUrl({ EINVOICE_VALIDATOR_URL: "file:///etc" }), null);
        assert.equal(validatorUrl({}), null);
    });
});

describe("validator texts in the dashboard language", () => {
    it("explains every known rule in German and in English", async () => {
        const report = await import("../src/lib/einvoice/validationReport");
        for (const code of ["BR-02", "BR-CO-15", "BR-DE-15", "BR-DE-21", "BR-DE-23-a", "BR-CL-10", "BR-DEC-12", "BR-S-08", "PEPPOL-EN16931-R001", "BR-99"]) {
            const de = report.explainRule(code, "de");
            const en = report.explainRule(code, "en");
            assert.ok(de && en, code);
            assert.notEqual(de, en, code);
        }
        assert.equal(report.explainRule(undefined, "en"), undefined);
        assert.equal(report.explainRule("UNKNOWN-1", "en"), undefined);
    });

    it("turns stored German texts into English and leaves the tool's message alone", async () => {
        const report = await import("../src/lib/einvoice/validationReport");
        for (const entry of Object.values(report.VALIDATION_TEXT)) {
            assert.equal(report.localiseValidationText(entry.de, "en"), entry.en);
            assert.equal(report.localiseValidationText(entry.de, "de"), entry.de);
        }
        assert.equal(report.localiseValidationText("EN16931 (CII)", "en"), "EN16931 (CII)");
        const stored = { severity: "info" as const, code: "BR-DE-21", message: "[BR-DE-21] Das Element muss …", explanation: report.explainRule("BR-DE-21", "de") };
        const shown = report.localiseFinding(stored, "en");
        assert.equal(shown.explanation, report.explainRule("BR-DE-21", "en"));
        assert.equal(shown.message, stored.message);
        assert.deepEqual(report.localiseFinding(stored, "de"), stored);
        // Texts Rechly stores itself all come from VALIDATION_TEXT, so they can be translated.
        const own = report.parseKositReport('<rep:report xmlns:rep="http://www.xoev.de/de/validator/varl/1" valid="false"><rep:noScenarioMatched/></rep:report>');
        assert.equal(report.localiseValidationText(own.detail, "en"), report.VALIDATION_TEXT.noScenario.en);
    });
});

describe("POST /api/public/validate-einvoice", () => {
    let ipCounter = 0;
    const nextIp = () => `198.51.100.${++ipCounter}`;
    const upload = (content: Uint8Array | string, extraHeaders: Record<string, string> = {}) => {
        const form = new FormData();
        form.append("file", new Blob([content as BlobPart]), "whatever.txt");
        return new Request("http://localhost/api/public/validate-einvoice", { method: "POST", body: form, headers: extraHeaders });
    };

    it("validates an upload and stores nothing in the answer but the report", async () => {
        const sidecar = fakeSidecar();
        const res = await handleValidateEInvoice(upload(xrechnung), { send: sidecar.send, ip: nextIp() });
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("Cache-Control"), "no-store");
        const body = await res.json();
        assert.equal(body.status, "valid");
        assert.equal(body.format.label, "XRechnung 3.0 (CII)");
        assert.ok(!JSON.stringify(body).includes("Consulting"), "the answer must not echo invoice content");
    });

    it("rejects wrong types, hostile XML and oversized files before calling the sidecar", async () => {
        const sidecar = fakeSidecar();
        const deps = () => ({ send: sidecar.send, ip: nextIp() });
        assert.equal((await handleValidateEInvoice(upload("GIF89a…"), deps())).status, 415);
        assert.equal((await handleValidateEInvoice(upload('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/passwd">]><Invoice>&b;</Invoice>'), deps())).status, 422);
        assert.equal((await handleValidateEInvoice(upload("<notAnInvoice/>"), deps())).status, 422);
        assert.equal((await handleValidateEInvoice(upload(new Uint8Array(EINVOICE_MAX_BYTES + 1).fill(0x20)), deps())).status, 413);
        const declared = new Request("http://localhost/x", { method: "POST", body: "x", headers: { "content-type": "multipart/form-data; boundary=x", "content-length": String(50 * 1024 * 1024) } });
        assert.equal((await handleValidateEInvoice(declared, deps())).status, 413);
        const notMultipart = new Request("http://localhost/x", { method: "POST", body: xrechnung, headers: { "content-type": "application/xml" } });
        assert.equal((await handleValidateEInvoice(notMultipart, deps())).status, 400);
        assert.equal(sidecar.calls.length, 0);
    });

    it("answers 503 without a sidecar or when it is down", async () => {
        assert.equal((await handleValidateEInvoice(upload(xrechnung), { send: null, ip: nextIp() })).status, 503);
        const down: SidecarFetch = async () => {
            throw new Error("down");
        };
        assert.equal((await handleValidateEInvoice(upload(xrechnung), { send: down, ip: nextIp() })).status, 503);
    });

    it("refuses files that must not be processed even without a sidecar", async () => {
        const deps = () => ({ send: null, ip: nextIp() });
        const answer = async (content: Uint8Array | string) => {
            const res = await handleValidateEInvoice(upload(content), deps());
            return { status: res.status, body: (await res.json()) as { error: string; message: string } };
        };
        assert.equal((await answer("GIF89a…")).status, 415);
        const hostile = await answer('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/passwd">]><Invoice>&b;</Invoice>');
        assert.equal(hostile.status, 422);
        assert.equal(hostile.body.error, "dtd_not_allowed");
        assert.equal((await answer("<notAnInvoice/>")).status, 422);
        // A file that could be checked gets the "not set up" answer. That includes
        // XML that is not well-formed: reporting it is the validator's job.
        assert.equal((await answer("<Invoice><broken></Invoice>")).status, 503);
        const fine = await answer(xrechnung);
        assert.equal(fine.status, 503);
        assert.equal(fine.body.error, "validator_unavailable");
    });

    it("rate-limits per IP address", async () => {
        const sidecar = fakeSidecar();
        const ip = nextIp();
        for (let i = 0; i < VALIDATE_LIMITS.perTenMinutes; i++) {
            assert.equal((await handleValidateEInvoice(upload(xrechnung), { send: sidecar.send, ip })).status, 200);
        }
        const limited = await handleValidateEInvoice(upload(xrechnung), { send: sidecar.send, ip });
        assert.equal(limited.status, 429);
        assert.ok(Number(limited.headers.get("Retry-After")) > 0);
        assert.equal((await handleValidateEInvoice(upload(xrechnung), { send: sidecar.send, ip: nextIp() })).status, 200);
    });
});
