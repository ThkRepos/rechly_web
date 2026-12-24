import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { Permission, Role } from "node-appwrite";
import { EINVOICE_MAX_BYTES, EInvoiceIntakeError, checkInvoiceXml } from "../src/lib/einvoice/intake";
import { extractInvoice } from "../src/lib/einvoice/extract";
import { generateXRechnungXML } from "../src/lib/eRechnung/xrechnung";
import { generateZUGFeRDPDF } from "../src/lib/eRechnung/zugferd";
import type { SidecarFetch } from "../src/lib/server/einvoiceValidator";
import type { InboxBackend } from "../src/lib/server/inbox";
import { complianceCases } from "./fixtures/compliance-cases";

const dataDir = mkdtempSync(join(tmpdir(), "rechly-inbox-"));
process.env.RECHLY_DESKTOP = "1";
process.env.RECHLY_DATA_DIR = dataDir;
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

type Inbox = typeof import("../src/lib/server/inbox");
let inbox: Inbox;
let backend: InboxBackend;

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", "einvoice", name));
const bytes = (text: string) => new TextEncoder().encode(text);
const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const { invoice, company } = complianceCases().identifiers;
const xrechnung = generateXRechnungXML(invoice, company, "xrechnung");

/** Smallest thing that is a PDF by content: no invoice data inside. */
const PLAIN_PDF = bytes("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
const pdfWithAttachment = (xml: string) => bytes(`%PDF-1.4\n1 0 obj\n<< /Length ${xml.length} >>\nstream\n${xml}\nendstream\nendobj\n%%EOF\n`);

const VALID_MUSTANG = `<?xml version="1.0"?><validation filename="upload.xml"><xml><info><profile>urn:cen.eu:en16931:2017</profile></info><messages></messages><summary status="valid"/></xml><messages></messages><summary status="valid"/></validation>`;
const VALID_KOSIT = `<?xml version="1.0"?><rep:report xmlns:rep="r" xmlns:s="s" valid="true"><rep:scenarioMatched><s:scenario><s:name>EN16931 XRechnung (CII)</s:name></s:scenario><rep:validationStepResult id="val-xsd" valid="true"/></rep:scenarioMatched><rep:assessment><rep:accept/></rep:assessment></rep:report>`;
const validSidecar: SidecarFetch = async (path) => ({ ok: true, text: path === "/kosit" ? VALID_KOSIT : VALID_MUSTANG });
const deadSidecar: SidecarFetch = async () => {
    throw new Error("ECONNREFUSED");
};

const archive = (userId: string, data: Uint8Array, fileName?: string, send: SidecarFetch | null = null) =>
    inbox.archiveIncomingFile(backend, userId, { bytes: data, fileName, source: "upload", send });

async function rejected(run: () => Promise<unknown>): Promise<{ code: string; status: number }> {
    try {
        await run();
    } catch (error) {
        if (error instanceof EInvoiceIntakeError || error instanceof inbox.InboxError) return { code: error.code, status: error.status };
        throw error;
    }
    throw new Error("expected a rejection");
}

const storedFiles = () => {
    const dir = join(dataDir, "receipts", inbox.INBOX_BUCKET);
    const alt = join(dataDir, inbox.INBOX_BUCKET);
    return [dir, alt].filter(existsSync).flatMap((path) => readdirSync(path));
};

describe("e-invoice inbox and archive", () => {
    before(async () => {
        inbox = await import("../src/lib/server/inbox");
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        const clients = getDesktopClients();
        backend = { databases: clients.databases, storage: clients.storage } as unknown as InboxBackend;
    });

    describe("extraction", () => {
        it("reads a CII invoice exactly", () => {
            const data = extractInvoice(checkInvoiceXml(bytes(xrechnung)));
            assert.equal(data.invoiceNumber, "TEST-2026-001");
            assert.equal(data.typeCode, "380");
            assert.equal(data.issueDate, "2026-10-27");
            assert.equal(data.dueDate, "2026-11-10");
            assert.equal(data.currency, "EUR");
            assert.equal(data.seller.name, "Rechly Test GmbH");
            assert.equal(data.seller.vatId, "DE123456789");
            assert.equal(data.buyer.name, "Buyer & Co");
            assert.deepEqual(data.totals, { net: 100, vat: 19, gross: 119, payable: 119 });
            assert.deepEqual(data.vatBreakdown, [{ category: "S", ratePercent: 19, basis: 100, amount: 19 }]);
            assert.equal(data.payment.iban, "DE89370400440532013000");
            assert.equal(data.lines.length, 1);
            assert.equal(data.lines[0].description.startsWith("Consulting"), true);
            assert.equal(data.lines[0].netAmount, 100);
        });

        it("reads a UBL invoice exactly", () => {
            const data = extractInvoice(checkInvoiceXml(fixture("ubl-invoice.xml")));
            assert.equal(data.invoiceNumber, "UBL-2026-0042");
            assert.equal(data.typeCode, "380");
            assert.equal(data.issueDate, "2026-11-30");
            assert.equal(data.dueDate, "2026-12-14");
            assert.equal(data.seller.name, "Lieferant Beispiel GmbH & Co. KG");
            assert.equal(data.seller.vatId, "DE123456789");
            assert.equal(data.buyer.name, "Kunde Beispiel e.K.");
            assert.equal(data.buyer.reference, "04011000-12345-06");
            assert.deepEqual(data.totals, { net: 307.14, vat: 45.5, gross: 352.64, payable: 352.64 });
            assert.deepEqual(data.vatBreakdown, [
                { category: "S", ratePercent: 19, basis: 200, amount: 38 },
                { category: "S", ratePercent: 7, basis: 107.14, amount: 7.5 },
            ]);
            assert.deepEqual(data.payment, {
                iban: "DE02120300000000202051",
                bic: "BYLADEM1001",
                accountName: "Lieferant Beispiel GmbH & Co. KG",
                reference: "UBL-2026-0042",
                terms: "Zahlbar innerhalb von 14 Tagen ohne Abzug.",
            });
            assert.deepEqual(data.lines.map((line) => [line.id, line.description, line.quantity, line.unit, line.unitPrice, line.netAmount, line.vatRatePercent]), [
                ["1", "Beratung", 2, "HUR", 100, 200, 19],
                ["2", "Fachbuch", 1, "C62", 107.14, 107.14, 7],
            ]);
        });

        it("reads a UBL credit note", () => {
            const data = extractInvoice(checkInvoiceXml(fixture("ubl-creditnote.xml")));
            assert.equal(data.invoiceNumber, "UBL-GS-2026-0007");
            assert.equal(data.typeCode, "381");
            assert.equal(data.totals.gross, 119);
            assert.equal(data.lines[0].quantity, 1);
            assert.equal(data.dueDate, undefined);
        });

        it("leaves missing fields empty instead of guessing", () => {
            const data = extractInvoice(checkInvoiceXml(bytes('<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"><ID>X-1</ID></Invoice>')));
            assert.equal(data.invoiceNumber, "X-1");
            assert.equal(data.seller.name, undefined);
            assert.equal(data.issueDate, undefined);
            assert.deepEqual(data.totals, { net: undefined, vat: undefined, gross: undefined, payable: undefined });
            assert.deepEqual(data.lines, []);
        });
    });

    describe("archiving", () => {
        it("round-trips every file of the validation corpus with an identical hash", async () => {
            const corpus: Array<{ name: string; data: Uint8Array; gross?: number; number?: string; pdf?: boolean }> = [];
            for (const [name, sample] of Object.entries(complianceCases())) {
                corpus.push({ name: `${name}-xrechnung.xml`, data: bytes(generateXRechnungXML(sample.invoice, sample.company, "xrechnung")), gross: sample.invoice.total_gross, number: sample.invoice.invoice_number });
                corpus.push({ name: `${name}-en16931.xml`, data: bytes(generateXRechnungXML(sample.invoice, sample.company, "en16931")), gross: sample.invoice.total_gross, number: sample.invoice.invoice_number });
                corpus.push({ name: `${name}.pdf`, data: new Uint8Array(await generateZUGFeRDPDF(sample.invoice, sample.company)), gross: sample.invoice.total_gross, number: sample.invoice.invoice_number, pdf: true });
            }
            corpus.push({ name: "ubl-invoice.xml", data: new Uint8Array(fixture("ubl-invoice.xml")), gross: 352.64, number: "UBL-2026-0042" });
            corpus.push({ name: "ubl-creditnote.xml", data: new Uint8Array(fixture("ubl-creditnote.xml")), gross: 119, number: "UBL-GS-2026-0007" });
            corpus.push({ name: "plain.pdf", data: PLAIN_PDF, pdf: true });
            assert.ok(corpus.length >= 25, `corpus has ${corpus.length} files`);

            for (const [index, sample] of corpus.entries()) {
                const userId = `corpus-${index}`;
                const expected = sha256(sample.data);
                const { item, alreadyArchived } = await archive(userId, sample.data, sample.name);
                assert.equal(alreadyArchived, false, sample.name);
                assert.equal(item.sha256, expected, `${sample.name}: recorded hash`);
                assert.equal(item.sizeBytes, sample.data.length, sample.name);
                assert.equal(item.mimeType, sample.pdf ? "application/pdf" : "application/xml", sample.name);
                assert.equal(item.source, "upload");
                assert.equal(item.status, "neu");
                assert.equal(item.validationStatus, "unchecked");
                assert.equal(item.fileName, sample.name);
                if (sample.number) {
                    assert.equal(item.invoiceNumber, sample.number, sample.name);
                    assert.equal(item.totalGross, sample.gross, sample.name);
                    assert.equal(item.isEInvoice, true, sample.name);
                }
                const { bytes: stored } = await inbox.downloadOriginal(backend, userId, item.id);
                assert.equal(stored.length, sample.data.length, `${sample.name}: size`);
                assert.equal(sha256(stored), expected, `${sample.name}: stored bytes`);
                assert.deepEqual(Buffer.from(stored), Buffer.from(sample.data), `${sample.name}: byte for byte`);
            }
        });

        it("stores a plain PDF but labels it as not an e-invoice", async () => {
            // Even with the validators up: there is no invoice data to check.
            const { item } = await archive("plain", PLAIN_PDF, "scan.pdf", async () => {
                throw new Error("the validator must not be called for a plain PDF");
            });
            assert.equal(item.isEInvoice, false);
            assert.equal(item.hasInvoiceData, false);
            assert.equal(item.validationStatus, "unchecked");
            assert.deepEqual(await rejected(() => inbox.revalidateInboxItem(backend, "plain", item.id, validSidecar)), { code: "nothing_to_validate", status: 409 });
            assert.equal(item.formatLabel, "PDF ohne Rechnungsdaten");
            assert.equal(item.invoiceNumber, null);
            assert.equal(item.totalGross, null);
        });

        it("flags MINIMUM and BASIC WL: data is read, but it is not an e-invoice", async () => {
            const en16931 = generateXRechnungXML(invoice, company, "en16931");
            for (const [profile, id] of [["minimum", "urn:factur-x.eu:1p0:minimum"], ["basic_wl", "urn:factur-x.eu:1p0:basicwl"]] as const) {
                const xml = en16931.replace(/(<ram:GuidelineSpecifiedDocumentContextParameter>\s*<ram:ID>)[^<]*/, `$1${id}`);
                assert.ok(xml.includes(id));
                const { item } = await archive(`profile-${profile}`, bytes(xml), `${profile}.xml`);
                assert.equal(item.profile, profile);
                assert.equal(item.isEInvoice, false);
                assert.equal(item.invoiceNumber, "TEST-2026-001");
            }
        });

        it("records received-at, source, retention end and owner-read-only permissions", async () => {
            const seen: Array<{ kind: string; permissions: unknown }> = [];
            const spy: InboxBackend = {
                databases: {
                    ...backend.databases,
                    listDocuments: backend.databases.listDocuments.bind(backend.databases),
                    createDocument: ((...args: unknown[]) => {
                        seen.push({ kind: "document", permissions: args[4] });
                        return (backend.databases.createDocument as (...a: unknown[]) => unknown)(...args);
                    }) as InboxBackend["databases"]["createDocument"],
                } as InboxBackend["databases"],
                storage: {
                    ...backend.storage,
                    createFile: ((...args: unknown[]) => {
                        seen.push({ kind: "file", permissions: args[3] });
                        return (backend.storage.createFile as (...a: unknown[]) => unknown)(...args);
                    }) as InboxBackend["storage"]["createFile"],
                } as InboxBackend["storage"],
            };
            const now = new Date("2026-12-12T09:30:00.000Z");
            const { item } = await inbox.archiveIncomingFile(spy, "meta", { bytes: bytes(xrechnung), fileName: "a.xml", source: "upload", send: null, now });
            assert.equal(item.receivedAt, "2026-12-12T09:30:00.000Z");
            assert.equal(item.retentionUntil, "2034-12-31");
            assert.equal(inbox.INBOX_RETENTION_YEARS, 8);
            const ownerReadOnly = [Permission.read(Role.user("meta"))];
            assert.deepEqual(seen, [
                { kind: "file", permissions: ownerReadOnly },
                { kind: "document", permissions: ownerReadOnly },
            ]);
        });

        it("does not store the identical file twice", async () => {
            const first = await archive("dupe", bytes(xrechnung), "one.xml");
            const second = await archive("dupe", bytes(xrechnung), "renamed.xml");
            assert.equal(second.alreadyArchived, true);
            assert.equal(second.item.id, first.item.id);
            assert.equal((await inbox.listInbox(backend.databases, "dupe")).length, 1);
        });

        it("warns when seller and invoice number are already there", async () => {
            const first = await archive("dupe2", bytes(xrechnung), "one.xml");
            const changed = await archive("dupe2", bytes(xrechnung.replace("</rsm:CrossIndustryInvoice>", "</rsm:CrossIndustryInvoice>\n")), "two.xml");
            assert.equal(changed.alreadyArchived, false);
            assert.equal(changed.item.duplicateOfId, first.item.id);
            assert.equal(first.item.duplicateOfId, null);
            // Same number from another seller is not a duplicate.
            const other = await archive("dupe2", bytes(xrechnung.replace("Rechly Test GmbH", "Andere Firma AG")), "three.xml");
            assert.equal(other.item.duplicateOfId, null);
        });

        it("archives even when the validator is down, and stores the report when it is up", async () => {
            const down = await archive("sidecar-down", bytes(xrechnung), "a.xml", deadSidecar);
            assert.equal(down.item.validationStatus, "unchecked");
            assert.deepEqual(down.item.validatedWith, []);
            assert.equal(sha256((await inbox.downloadOriginal(backend, "sidecar-down", down.item.id)).bytes), sha256(bytes(xrechnung)));

            const up = await archive("sidecar-up", bytes(xrechnung), "a.xml", validSidecar);
            assert.equal(up.item.validationStatus, "valid");
            // The list says which validators the status stands for.
            assert.deepEqual((await inbox.listInbox(backend.databases, "sidecar-up"))[0].validatedWith, ["kosit", "mustang"]);
            const detail = await inbox.getInboxItem(backend.databases, "sidecar-up", up.item.id);
            assert.equal(detail.validation?.status, "valid");
            assert.equal(detail.validation?.kosit?.status, "valid");
            assert.equal(detail.details?.invoiceNumber, "TEST-2026-001");

            const later = await inbox.revalidateInboxItem(backend, "sidecar-down", down.item.id, validSidecar);
            assert.equal(later.validationStatus, "valid");
        });

        it("cleans the file name", () => {
            assert.equal(inbox.safeFileName("../../etc/passwd", "xml"), "passwd.xml");
            assert.equal(inbox.safeFileName("C:\\Users\\x\\Rechnung 12.PDF", "pdf"), "Rechnung 12.PDF");
            assert.equal(inbox.safeFileName("", "pdf"), "eingangsrechnung.pdf");
            assert.equal(inbox.safeFileName("..", "xml"), "eingangsrechnung.xml");
            assert.equal(inbox.safeFileName("rechnung.exe", "xml"), "rechnung.exe.xml");
            assert.equal(inbox.safeFileName("a\u0000b\n.xml", "xml"), "ab.xml");
        });
    });

    describe("unsafe files", () => {
        const cases: Array<[string, () => Uint8Array, string, number]> = [
            ["malformed XML", () => bytes(xrechnung.replace("</rsm:ExchangedDocument>", "")), "not_an_invoice", 422],
            ["truncated XML", () => bytes(xrechnung.slice(0, 900)), "not_an_invoice", 422],
            ["XML that is not an invoice", () => bytes('<?xml version="1.0"?><html><body/></html>'), "not_an_invoice", 422],
            ["XXE with an external entity", () => bytes(`<?xml version="1.0"?><!DOCTYPE x [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>${xrechnung.replace(/^<\?xml[^>]*\?>/, "").replace("TEST-2026-001", "&xxe;")}`), "dtd_not_allowed", 422],
            ["entity expansion (billion laughs)", () => bytes(`<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]><Invoice>&lol2;</Invoice>`), "dtd_not_allowed", 422],
            ["PDF whose embedded XML has a DTD", () => pdfWithAttachment(`<?xml version="1.0"?><!DOCTYPE x [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100">&xxe;</rsm:CrossIndustryInvoice>`), "dtd_not_allowed", 422],
            ["oversized file", () => { const big = new Uint8Array(EINVOICE_MAX_BYTES + 1); big.set(bytes("%PDF-1.7\n")); return big; }, "too_large", 413],
            ["empty file", () => new Uint8Array(), "empty", 400],
            ["PNG image", () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), "unsupported_type", 415],
            ["ZIP archive named .xml", () => bytes("PK\u0003\u0004 not really xml"), "unsupported_type", 415],
            ["Windows executable named .pdf", () => bytes("MZ\u0090\u0000 not a pdf"), "unsupported_type", 415],
            ["HTML page", () => bytes("<!DOCTYPE html><html><script>alert(1)</script></html>"), "unsupported_type", 415],
        ];

        for (const [label, make, code, status] of cases) {
            it(`rejects ${label} and stores nothing`, async () => {
                const userId = `unsafe-${label}`;
                const filesBefore = storedFiles().length;
                assert.deepEqual(await rejected(() => archive(userId, make(), "upload.xml")), { code, status });
                assert.equal((await inbox.listInbox(backend.databases, userId)).length, 0);
                assert.equal(storedFiles().length, filesBefore);
            });
        }

        it("never resolves an entity into extracted data", () => {
            // The parser is configured without entity processing; a reference stays literal text.
            const data = extractInvoice({ xml: '<Invoice><ID>&xxe;</ID></Invoice>', root: "Invoice" });
            assert.equal(data.invoiceNumber, "&xxe;");
        });
    });

    describe("permissions (server side)", () => {
        let id: string;
        before(async () => {
            id = (await archive("alice", bytes(xrechnung), "alice.xml")).item.id;
        });

        it("another user cannot read, download, change, book, re-validate or delete an item", async () => {
            const notFound = { code: "not_found", status: 404 };
            assert.deepEqual(await rejected(() => inbox.getInboxItem(backend.databases, "mallory", id)), notFound);
            assert.deepEqual(await rejected(() => inbox.downloadOriginal(backend, "mallory", id)), notFound);
            assert.deepEqual(await rejected(() => inbox.updateInboxItem(backend.databases, "mallory", id, { status: "abgelehnt" })), notFound);
            assert.deepEqual(await rejected(() => inbox.createExpenseFromInbox(backend.databases, "mallory", id)), notFound);
            assert.deepEqual(await rejected(() => inbox.revalidateInboxItem(backend, "mallory", id, validSidecar)), notFound);
            assert.deepEqual(await rejected(() => inbox.deleteInboxItem(backend, "mallory", id, "2099-01-01")), notFound);
            assert.equal((await inbox.listInbox(backend.databases, "mallory")).length, 0);
            const { zip, count } = await inbox.exportInboxZip(backend, "mallory");
            assert.equal(count, 0);
            assert.deepEqual(Object.keys(unzipSync(zip)), ["index.csv"]);
            // Untouched for the owner.
            const mine = await inbox.getInboxItem(backend.databases, "alice", id);
            assert.equal(mine.status, "neu");
            assert.equal(mine.expenseId, null);
        });

        it("an unknown id reads as not found", async () => {
            assert.deepEqual(await rejected(() => inbox.getInboxItem(backend.databases, "alice", "does-not-exist")), { code: "not_found", status: 404 });
        });

        it("the same file from two users is two separate archive entries", async () => {
            const bob = await archive("bob", bytes(xrechnung), "bob.xml");
            assert.equal(bob.alreadyArchived, false);
            assert.notEqual(bob.item.id, id);
            assert.equal(bob.item.duplicateOfId, null);
        });
    });

    describe("status, retention and expense", () => {
        it("accepts the five statuses and nothing else", async () => {
            const { item } = await archive("status", bytes(xrechnung), "s.xml");
            for (const status of ["geprueft", "gebucht", "bezahlt", "abgelehnt", "neu"] as const) {
                assert.equal((await inbox.updateInboxItem(backend.databases, "status", item.id, { status })).status, status);
            }
            assert.deepEqual(await rejected(() => inbox.updateInboxItem(backend.databases, "status", item.id, { status: "geloescht" })), { code: "invalid_status", status: 400 });
            assert.deepEqual(await rejected(() => inbox.updateInboxItem(backend.databases, "status", item.id, {})), { code: "nothing_to_change", status: 400 });
            const noted = await inbox.updateInboxItem(backend.databases, "status", item.id, { note: "  Rückfrage beim Lieferanten  " });
            assert.equal(noted.note, "Rückfrage beim Lieferanten");
        });

        it("a status or note change never touches the archived file or its metadata", async () => {
            const { item } = await archive("immutable", bytes(xrechnung), "i.xml");
            const after = await inbox.updateInboxItem(backend.databases, "immutable", item.id, { status: "abgelehnt", note: "falscher Empfänger" });
            assert.equal(after.sha256, item.sha256);
            assert.equal(after.receivedAt, item.receivedAt);
            assert.equal(after.retentionUntil, item.retentionUntil);
            assert.equal(sha256((await inbox.downloadOriginal(backend, "immutable", item.id)).bytes), item.sha256);
        });

        it("refuses deletion within the retention period, also for rejected items", async () => {
            const now = new Date("2026-12-12T10:00:00.000Z");
            const { item } = await inbox.archiveIncomingFile(backend, "retention", { bytes: bytes(xrechnung), source: "upload", send: null, now });
            await inbox.updateInboxItem(backend.databases, "retention", item.id, { status: "abgelehnt" });
            for (const today of ["2026-12-12", "2030-06-01", "2034-12-31"]) {
                assert.deepEqual(await rejected(() => inbox.deleteInboxItem(backend, "retention", item.id, today)), { code: "retention", status: 409 }, today);
            }
            assert.equal(sha256((await inbox.downloadOriginal(backend, "retention", item.id)).bytes), item.sha256);
            await inbox.deleteInboxItem(backend, "retention", item.id, "2035-01-01");
            assert.deepEqual(await rejected(() => inbox.getInboxItem(backend.databases, "retention", item.id)), { code: "not_found", status: 404 });
        });

        it("computes the retention end from the year of receipt", () => {
            assert.equal(inbox.retentionUntil("2026-01-01T00:00:00.000Z"), "2034-12-31");
            assert.equal(inbox.retentionUntil("2027-12-31T22:59:59.000Z"), "2035-12-31");
            // 23:30 UTC on New Year's Eve is already 1 January in Germany.
            assert.equal(inbox.retentionUntil("2027-12-31T23:30:00.000Z"), "2036-12-31");
        });

        it("detects a file that was changed in storage", async () => {
            const { item } = await archive("tamper", bytes(xrechnung), "t.xml");
            const tampering: InboxBackend = {
                databases: backend.databases,
                storage: { ...backend.storage, getFileDownload: (async () => bytes(xrechnung.replace("119.00", "999.00")).buffer) as unknown as InboxBackend["storage"]["getFileDownload"] } as InboxBackend["storage"],
            };
            assert.deepEqual(await rejected(() => inbox.downloadOriginal(tampering, "tamper", item.id)), { code: "integrity_error", status: 500 });
        });

        it("creates one linked, pre-filled expense", async () => {
            const { item } = await archive("expense", new Uint8Array(fixture("ubl-invoice.xml")), "ubl.xml");
            const { expenseId, item: linked } = await inbox.createExpenseFromInbox(backend.databases, "expense", item.id);
            assert.equal(linked.expenseId, expenseId);
            assert.equal(linked.status, "gebucht");
            const expense = await backend.databases.getDocument("rechly-db", "expenses", expenseId) as unknown as Record<string, unknown>;
            assert.equal(expense.userId, "expense");
            assert.equal(expense.date, "2026-11-30");
            assert.equal(expense.vendorName, "Lieferant Beispiel GmbH & Co. KG");
            assert.equal(expense.description, "Eingangsrechnung UBL-2026-0042");
            assert.equal(expense.amountNet, 307.14);
            assert.equal(expense.vatAmount, 45.5);
            assert.equal(expense.amountGross, 352.64);
            assert.equal(expense.status, "pending");
            assert.deepEqual(await rejected(() => inbox.createExpenseFromInbox(backend.databases, "expense", item.id)), { code: "already_linked", status: 409 });
        });

        it("uses the single VAT rate when there is only one", async () => {
            const { item } = await archive("expense-rate", bytes(xrechnung), "x.xml");
            const { expenseId } = await inbox.createExpenseFromInbox(backend.databases, "expense-rate", item.id);
            const expense = await backend.databases.getDocument("rechly-db", "expenses", expenseId) as unknown as Record<string, unknown>;
            assert.equal(expense.vatRatePercent, 19);
            assert.equal(expense.amountGross, 119);
        });
    });

    describe("list and export", () => {
        before(async () => {
            await archive("list", bytes(xrechnung), "eins.xml", validSidecar);
            await archive("list", new Uint8Array(fixture("ubl-invoice.xml")), "zwei.xml");
            await archive("list", PLAIN_PDF, "scan.pdf");
        });

        it("filters by status, validation, type and search text", async () => {
            const all = await inbox.listInbox(backend.databases, "list");
            assert.equal(all.length, 3);
            assert.equal((await inbox.listInbox(backend.databases, "list", { type: "einvoice" })).length, 2);
            assert.deepEqual((await inbox.listInbox(backend.databases, "list", { type: "other" })).map((item) => item.fileName), ["scan.pdf"]);
            assert.deepEqual((await inbox.listInbox(backend.databases, "list", { validation: "valid" })).map((item) => item.fileName), ["eins.xml"]);
            assert.deepEqual((await inbox.listInbox(backend.databases, "list", { q: "lieferant beispiel" })).map((item) => item.fileName), ["zwei.xml"]);
            assert.deepEqual((await inbox.listInbox(backend.databases, "list", { q: "UBL-2026" })).map((item) => item.invoiceNumber), ["UBL-2026-0042"]);
            assert.equal((await inbox.listInbox(backend.databases, "list", { status: "bezahlt" })).length, 0);
            assert.equal((await inbox.listInbox(backend.databases, "list", { from: "2099-01-01" })).length, 0);
        });

        it("exports the originals unchanged with an index", async () => {
            const { zip, count } = await inbox.exportInboxZip(backend, "list");
            assert.equal(count, 3);
            const files = unzipSync(zip);
            const names = Object.keys(files);
            assert.equal(names.filter((name) => name.startsWith("originale/")).length, 3);
            const index = strFromU8(files["index.csv"]);
            // UTF-8 byte order mark so that Excel reads the umlauts; the decoder strips it.
            assert.deepEqual([...files["index.csv"].slice(0, 3)], [0xef, 0xbb, 0xbf]);
            assert.ok(index.startsWith("\"Datei\";\"Eingang\""));
            const rows = index.trim().split("\r\n");
            assert.equal(rows.length, 4);
            for (const item of await inbox.listInbox(backend.databases, "list")) {
                const name = `originale/${inbox.exportFileName(item)}`;
                assert.ok(files[name], name);
                assert.equal(sha256(files[name]), item.sha256, name);
                assert.ok(rows.some((row) => row.includes(item.sha256) && row.includes(name)), `index row for ${name}`);
            }
        });

        it("neutralises spreadsheet formulas in the index", () => {
            assert.equal(inbox.csvCell("=HYPERLINK(\"http://x\")"), "\"'=HYPERLINK(\"\"http://x\"\")\"");
            assert.equal(inbox.csvCell("+49 30"), "\"'+49 30\"");
            assert.equal(inbox.csvCell("-5"), "\"'-5\"");
            assert.equal(inbox.csvCell("@cmd"), "\"'@cmd\"");
            assert.equal(inbox.csvCell("Müller; Söhne"), "\"Müller; Söhne\"");
            assert.equal(inbox.csvCell(null), "\"\"");
        });

        it("keeps path characters out of file names inside the ZIP", async () => {
            const evil = xrechnung.replace("Rechly Test GmbH", "../../evil/..\\Firma").replace("TEST-2026-001", "../../RE/1");
            const { item } = await archive("zip-path", bytes(evil), "x.xml");
            const name = inbox.exportFileName(item);
            assert.match(name, /^\d{4}-\d{2}-\d{2}_evil-Firma_RE-1_[A-Za-z0-9]+\.xml$/);
        });
    });

    describe("API routes", () => {
        const upload = async (files: Array<[string, Uint8Array]>) => {
            const { POST } = await import("../src/app/api/inbox/route");
            const form = new FormData();
            for (const [name, data] of files) form.append("files", new File([Buffer.from(data)], name));
            return POST(new Request("http://localhost/api/inbox", { method: "POST", body: form }));
        };

        it("is switched off unless the operator enables it", async () => {
            delete process.env.NEXT_PUBLIC_RECHLY_INBOX_ENABLED;
            const { GET } = await import("../src/app/api/inbox/route");
            assert.equal((await GET(new Request("http://localhost/api/inbox"))).status, 404);
            assert.equal((await upload([["a.xml", bytes(xrechnung)]])).status, 404);
        });

        it("archives good files and reports bad ones per file", async () => {
            process.env.NEXT_PUBLIC_RECHLY_INBOX_ENABLED = "1";
            const response = await upload([
                ["gut.xml", bytes(xrechnung)],
                ["bild.xml", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
                ["xxe.xml", bytes(`<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><Invoice>&e;</Invoice>`)],
            ]);
            assert.equal(response.status, 200);
            const { results } = (await response.json()) as { results: Array<{ fileName: string; ok: boolean; error?: string; item?: { id: string; sha256: string } }> };
            assert.deepEqual(results.map((result) => [result.fileName, result.ok, result.error]), [
                ["gut.xml", true, undefined],
                ["bild.xml", false, "unsupported_type"],
                ["xxe.xml", false, "dtd_not_allowed"],
            ]);

            const id = results[0].item!.id;
            const file = await (await import("../src/app/api/inbox/[id]/file/route")).GET(new Request("http://localhost/x"), { params: Promise.resolve({ id }) });
            assert.equal(file.status, 200);
            assert.equal(file.headers.get("content-disposition")?.startsWith("attachment;"), true);
            assert.equal(file.headers.get("x-content-type-options"), "nosniff");
            assert.equal(sha256(new Uint8Array(await file.arrayBuffer())), sha256(bytes(xrechnung)));

            const item = await import("../src/app/api/inbox/[id]/route");
            const removed = await item.DELETE(new Request("http://localhost/x", { method: "DELETE" }), { params: Promise.resolve({ id }) });
            assert.equal(removed.status, 409);
            assert.equal(((await removed.json()) as { error: string }).error, "retention");
            const patched = await item.PATCH(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify({ status: "abgelehnt", sha256: "0".repeat(64), userId: "someone-else" }) }), { params: Promise.resolve({ id }) });
            assert.equal(patched.status, 200);
            const body = (await patched.json()) as { item: { status: string; sha256: string } };
            assert.equal(body.item.status, "abgelehnt");
            assert.equal(body.item.sha256, sha256(bytes(xrechnung)));
        });

        it("answers 422 when no file could be archived and 413 for too many files", async () => {
            process.env.NEXT_PUBLIC_RECHLY_INBOX_ENABLED = "1";
            assert.equal((await upload([["a.txt", bytes("hello")]])).status, 422);
            const many = Array.from({ length: inbox.INBOX_MAX_FILES_PER_UPLOAD + 1 }, (_, index) => [`f${index}.xml`, bytes("x")] as [string, Uint8Array]);
            assert.equal((await upload(many)).status, 413);
        });
    });
});

describe("invoices delivered through GTB", () => {
    const document = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    /** GTB as the recipient sees it. */
    const gtb = (files: Array<{ id: string; right?: string; pdf: Uint8Array }>) => {
        const opened: string[] = [];
        return {
            opened,
            documents: async () => files.map(({ id, right }) => ({ document: id, number: "RE-1", partner: "Absender Test GmbH", right: right ?? "READ" })),
            document: async (id: string) => {
                opened.push(id);
                return { number: "RE-1", pdf: Buffer.from(files.find((file) => file.id === id)!.pdf) };
            },
        };
    };

    it("archives received invoices once, with sender and invoice data", async () => {
        const { fetchGtbInvoices } = await import("../src/lib/server/gtbInbox");
        const user = "gtb-recipient";
        const source = gtb([{ id: document(1), pdf: pdfWithAttachment(xrechnung) }, { id: document(2), right: "OWN", pdf: PLAIN_PDF }]);
        assert.deepEqual(await fetchGtbInvoices(source, backend, user, null), { added: 1, refused: 0, next: null });
        assert.deepEqual(await fetchGtbInvoices(source, backend, user, null), { added: 0, refused: 0, next: null });
        assert.deepEqual(source.opened, [document(1)], "own invoices and archived ones are not opened");
        const [item, ...others] = await inbox.listInbox(backend.databases, user);
        assert.equal(others.length, 0);
        assert.equal(item.source, "gtb");
        assert.equal(item.invoiceNumber, "TEST-2026-001");
        assert.equal(item.totalGross, 119);
        assert.equal(item.note, "Über GTB signiert zugestellt von Absender Test GmbH");
        const original = await inbox.downloadOriginal(backend, user, item.id);
        assert.deepEqual(Buffer.from(original.bytes), Buffer.from(pdfWithAttachment(xrechnung)));
    });

    it("gets past unreadable files, a limited number per call", async () => {
        const { fetchGtbInvoices, GTB_FETCH_MAX } = await import("../src/lib/server/gtbInbox");
        const user = "gtb-many";
        const many = Array.from({ length: GTB_FETCH_MAX + 2 }, (_, n) => ({ id: document(100 + n), pdf: new Uint8Array([...PLAIN_PDF, n + 65]) }));
        for (let n = 0; n < GTB_FETCH_MAX; n++) many[n].pdf = bytes("no pdf");
        const source = gtb(many);
        const first = await fetchGtbInvoices(source, backend, user, null);
        assert.deepEqual(first, { added: 0, refused: GTB_FETCH_MAX, next: document(100 + GTB_FETCH_MAX - 1) });
        assert.equal(source.opened.length, GTB_FETCH_MAX);
        assert.deepEqual(await fetchGtbInvoices(source, backend, user, null, first.next), { added: 2, refused: 0, next: null });
    });
});
