import { createHash } from "node:crypto";
import { strToU8, zipSync } from "fflate";
import { XMLValidator } from "fast-xml-parser";
import { ID, Permission, Query, Role, type Databases, type Storage } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { extractXmlFromPdf } from "@/lib/eInvoiceParser";
import {
    EInvoiceIntakeError,
    checkInvoiceXml,
    checkUpload,
    detectFormat,
    hasDtd,
    type EInvoiceFormat,
} from "@/lib/einvoice/intake";
import { extractInvoice, type ExtractedInvoice } from "@/lib/einvoice/extract";
import type { Finding, ValidationStatus, ValidatorResult } from "@/lib/einvoice/validationReport";
import { validateEInvoice, type SidecarFetch } from "@/lib/server/einvoiceValidator";
import { allDocuments } from "@/lib/server/pagination";
import { isAppwriteId } from "@/lib/server/appwriteId";

/**
 * E-invoice inbox and archive.
 *
 * The original file is stored byte for byte in Appwrite Storage together
 * with its SHA-256; every download re-checks that hash. Documents and files
 * carry a read permission for the owner only, so neither the owner nor a
 * client SDK can change or delete them; changes go through the functions
 * here, which never touch the stored file.
 */

const DATABASE_ID = "rechly-db";
export const INBOX_COLLECTION = "incoming_invoices";
export const INBOX_BUCKET = "incoming_invoices";
const EXPENSES_COLLECTION = "expenses";

/**
 * Retention period for received invoices in years: § 147 Abs. 3 AO and
 * § 14b Abs. 1 UStG (8 years since the Bürokratieentlastungsgesetz IV).
 * The period starts at the end of the calendar year of receipt
 * (§ 147 Abs. 4 AO). TODO(owner): have this reviewed; other documents the
 * user uploads here may have longer periods.
 */
export const INBOX_RETENTION_YEARS = 8;

export const INBOX_STATUSES = ["neu", "geprueft", "gebucht", "bezahlt", "abgelehnt"] as const;
export type InboxStatus = (typeof INBOX_STATUSES)[number];

/** Where a file came from. "gtb" was delivered through GTB, "imap" is reserved for mailbox polling later. */
export const INBOX_SOURCES = ["upload", "gtb", "imap"] as const;
export type InboxSource = (typeof INBOX_SOURCES)[number];

export const INBOX_MAX_FILES_PER_UPLOAD = 10;
export const INBOX_EXPORT_MAX_FILES = 500;
export const INBOX_EXPORT_MAX_BYTES = 200 * 1024 * 1024;
const MAX_JSON = 190_000;

export type InboxDatabases = Pick<Databases, "listDocuments" | "getDocument" | "createDocument" | "updateDocument" | "deleteDocument">;
export type InboxStorage = Pick<Storage, "createFile" | "getFileDownload" | "deleteFile">;
/** Enough to read the archive: list, show and download. */
export type InboxReadDatabases = Pick<Databases, "listDocuments" | "getDocument">;
export interface InboxReadBackend {
    databases: InboxReadDatabases;
    storage: Pick<Storage, "getFileDownload">;
}
export interface InboxBackend {
    databases: InboxDatabases;
    storage: InboxStorage;
}

export class InboxError extends Error {
    constructor(
        readonly code: string,
        message: string,
        readonly status: number,
        readonly extra: Record<string, unknown> = {},
    ) {
        super(message);
        this.name = "InboxError";
    }
}

export interface StoredValidation {
    status: ValidationStatus;
    checkedAt: string;
    kosit?: ValidatorResult;
    mustang?: ValidatorResult & { pdf?: { status: ValidationStatus; findings: Finding[] } };
}

export interface InboxItem {
    id: string;
    status: InboxStatus;
    source: InboxSource;
    receivedAt: string;
    retentionUntil: string;
    fileName: string;
    mimeType: "application/pdf" | "application/xml";
    sizeBytes: number;
    sha256: string;
    isEInvoice: boolean;
    /** False for plain PDFs: nothing to render and nothing to validate. */
    hasInvoiceData: boolean;
    formatLabel: string;
    profile: string | null;
    sellerName: string | null;
    buyerName: string | null;
    invoiceNumber: string | null;
    issueDate: string | null;
    dueDate: string | null;
    currency: string | null;
    totalNet: number | null;
    totalVat: number | null;
    totalGross: number | null;
    iban: string | null;
    paymentReference: string | null;
    validationStatus: ValidationStatus;
    /** The validators whose result counts for validationStatus (KoSIT only checks XRechnung). */
    validatedWith: Array<"kosit" | "mustang">;
    expenseId: string | null;
    duplicateOfId: string | null;
    note: string | null;
}

export interface InboxItemDetail extends InboxItem {
    details: ExtractedInvoice | null;
    validation: StoredValidation | null;
}

type Doc = Record<string, unknown> & { $id: string };

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const parseJson = <T>(value: unknown): T | null => {
    if (typeof value !== "string" || !value) return null;
    try {
        return JSON.parse(value) as T;
    } catch {
        return null;
    }
};

function validatedWith(validation: StoredValidation | null): InboxItem["validatedWith"] {
    if (!validation) return [];
    const counted = (result: ValidatorResult | undefined) => Boolean(result?.available && result.applicable);
    return [...(counted(validation.kosit) ? ["kosit" as const] : []), ...(counted(validation.mustang) ? ["mustang" as const] : [])];
}

function toItem(doc: Doc): InboxItem {
    return {
        id: doc.$id,
        status: (INBOX_STATUSES as readonly string[]).includes(String(doc.status)) ? (doc.status as InboxStatus) : "neu",
        source: (INBOX_SOURCES as readonly unknown[]).includes(doc.source) ? (doc.source as InboxSource) : "upload",
        receivedAt: String(doc.receivedAt ?? ""),
        retentionUntil: String(doc.retentionUntil ?? ""),
        fileName: String(doc.fileName ?? ""),
        mimeType: doc.mimeType === "application/pdf" ? "application/pdf" : "application/xml",
        sizeBytes: Number(doc.sizeBytes ?? 0),
        sha256: String(doc.sha256 ?? ""),
        isEInvoice: doc.isEInvoice === true,
        hasInvoiceData: text(doc.profile) !== null,
        formatLabel: String(doc.formatLabel ?? ""),
        profile: text(doc.profile),
        sellerName: text(doc.sellerName),
        buyerName: text(doc.buyerName),
        invoiceNumber: text(doc.invoiceNumber),
        issueDate: text(doc.issueDate),
        dueDate: text(doc.dueDate),
        currency: text(doc.currency),
        totalNet: number(doc.totalNet),
        totalVat: number(doc.totalVat),
        totalGross: number(doc.totalGross),
        iban: text(doc.iban),
        paymentReference: text(doc.paymentReference),
        validationStatus: (["valid", "warnings", "invalid", "unchecked"] as const).includes(doc.validationStatus as ValidationStatus)
            ? (doc.validationStatus as ValidationStatus)
            : "unchecked",
        validatedWith: validatedWith(parseJson<StoredValidation>(doc.validationJson)),
        expenseId: text(doc.expenseId),
        duplicateOfId: text(doc.duplicateOfId),
        note: text(doc.note),
    };
}

const toDetail = (doc: Doc): InboxItemDetail => ({
    ...toItem(doc),
    details: parseJson<ExtractedInvoice>(doc.detailsJson),
    validation: parseJson<StoredValidation>(doc.validationJson),
});

export const sha256Hex = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/**
 * Last day of the retention period: 31 December, eight years after the
 * year of receipt. The year is taken in German time, so a file received
 * in the first hour of 1 January is not counted for the old year.
 */
export function retentionUntil(receivedAt: string): string {
    const year = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric" }).format(new Date(receivedAt)));
    return `${year + INBOX_RETENTION_YEARS}-12-31`;
}

/** File name for display and download: no paths, no control characters. */
export function safeFileName(name: string | undefined, kind: "pdf" | "xml"): string {
    const base = (name ?? "")
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .split(/[\\/]/)
        .pop()!
        .trim()
        .slice(0, 200);
    const fallback = `eingangsrechnung.${kind}`;
    if (!base || base === "." || base === "..") return fallback;
    return new RegExp(`\\.${kind}$`, "i").test(base) ? base : `${base}.${kind}`;
}

function capJson(value: unknown): string {
    const json = JSON.stringify(value);
    return json.length <= MAX_JSON ? json : "";
}

/** Keep stored reports small: at most 100 findings per validator. */
function storedValidation(status: ValidationStatus, kosit?: ValidatorResult, mustang?: StoredValidation["mustang"]): StoredValidation {
    const trim = <T extends ValidatorResult>(result: T | undefined): T | undefined =>
        result ? { ...result, findings: result.findings.slice(0, 100) } : undefined;
    return { status, checkedAt: new Date().toISOString(), kosit: trim(kosit), mustang: trim(mustang) };
}

interface Parsed {
    format: EInvoiceFormat | null;
    details: ExtractedInvoice | null;
}

/** Parse the invoice data; refuses malformed XML and DTDs. */
function parseUpload(kind: "pdf" | "xml", bytes: Uint8Array): Parsed {
    let xmlBytes: Uint8Array | null = null;
    if (kind === "xml") {
        xmlBytes = bytes;
    } else {
        const embedded = extractXmlFromPdf(Buffer.from(bytes));
        if (embedded) {
            if (hasDtd(embedded)) {
                throw new EInvoiceIntakeError("dtd_not_allowed", "Die eingebettete XML-Datei enthält eine DOCTYPE- oder ENTITY-Deklaration und wird aus Sicherheitsgründen nicht verarbeitet.", 422);
            }
            xmlBytes = new TextEncoder().encode(embedded);
        }
    }
    if (!xmlBytes) return { format: null, details: null };

    let checked;
    try {
        checked = checkInvoiceXml(xmlBytes);
    } catch (error) {
        // A PDF whose attachment is not an invoice is archived as a plain PDF.
        if (kind === "pdf" && error instanceof EInvoiceIntakeError && error.code !== "dtd_not_allowed") return { format: null, details: null };
        throw error;
    }
    if (XMLValidator.validate(checked.xml) !== true) {
        if (kind === "pdf") return { format: null, details: null };
        throw new EInvoiceIntakeError("not_an_invoice", "Die XML-Datei ist nicht wohlgeformt und kann nicht gelesen werden.", 422);
    }
    const format = detectFormat(checked);
    try {
        return { format, details: extractInvoice(checked) };
    } catch {
        return { format, details: null };
    }
}

export interface ArchiveInput {
    bytes: Uint8Array;
    fileName?: string;
    source: InboxSource;
    /** null = validator sidecar not configured. */
    send: SidecarFetch | null;
    now?: Date;
    /** ID of the entry when the source has a stable one. A second entry with it is refused with 409. */
    id?: string;
    note?: string;
}

export interface ArchiveResult {
    item: InboxItem;
    /** The identical file (same SHA-256) is already archived; nothing new was stored. */
    alreadyArchived: boolean;
}

/**
 * Check, parse, validate and archive one incoming file. Used by the upload
 * route and for invoices delivered through GTB; a mailbox poller can call it with source "imap" later.
 */
export async function archiveIncomingFile(backend: InboxBackend, userId: string, input: ArchiveInput): Promise<ArchiveResult> {
    const { databases, storage } = backend;
    const kind = checkUpload(input.bytes);
    const sha256 = sha256Hex(input.bytes);

    const sameHash = await databases.listDocuments(DATABASE_ID, INBOX_COLLECTION, [
        Query.equal("userId", userId),
        Query.equal("sha256", sha256),
        Query.limit(1),
    ]);
    if (sameHash.documents[0]) return { item: toItem(sameHash.documents[0] as unknown as Doc), alreadyArchived: true };

    const { format, details } = parseUpload(kind, input.bytes);

    // A sidecar outage must never block archiving: the item is stored as "unchecked".
    // A plain PDF has no invoice data to validate and stays "unchecked" as well.
    let validation: StoredValidation = storedValidation("unchecked");
    if (format) {
        try {
            const result = await validateEInvoice(input.bytes, input.send);
            validation = storedValidation(result.status, result.kosit, result.mustang);
        } catch {
            validation = storedValidation("unchecked");
        }
    }

    const invoiceNumber = details?.invoiceNumber ?? null;
    const sellerName = details?.seller.name ?? null;
    let duplicateOfId: string | null = null;
    if (invoiceNumber && sellerName) {
        const sameNumber = await databases.listDocuments(DATABASE_ID, INBOX_COLLECTION, [
            Query.equal("userId", userId),
            Query.equal("invoiceNumber", invoiceNumber),
            Query.limit(25),
        ]);
        const match = sameNumber.documents.find(
            (doc) => String((doc as unknown as Doc).sellerName ?? "").trim().toLowerCase() === sellerName.trim().toLowerCase(),
        );
        duplicateOfId = match?.$id ?? null;
    }

    const receivedAt = (input.now ?? new Date()).toISOString();
    const fileName = safeFileName(input.fileName, kind);
    const fileId = ID.unique();
    const readOnly = [Permission.read(Role.user(userId))];
    await storage.createFile(INBOX_BUCKET, fileId, InputFile.fromBuffer(Buffer.from(input.bytes), fileName), readOnly);

    const hasData = format !== null;
    const data = {
        userId,
        status: "neu" satisfies InboxStatus,
        source: input.source,
        receivedAt,
        retentionUntil: retentionUntil(receivedAt),
        fileId,
        fileName,
        mimeType: kind === "pdf" ? "application/pdf" : "application/xml",
        sizeBytes: input.bytes.length,
        sha256,
        isEInvoice: format?.isEInvoice === true,
        formatLabel: hasData ? format.label : "PDF ohne Rechnungsdaten",
        profile: format?.profile ?? null,
        sellerName,
        sellerVatId: details?.seller.vatId ?? null,
        buyerName: details?.buyer.name ?? null,
        invoiceNumber,
        issueDate: details?.issueDate ?? null,
        dueDate: details?.dueDate ?? null,
        currency: details?.currency ?? null,
        totalNet: details?.totals.net ?? null,
        totalVat: details?.totals.vat ?? null,
        totalGross: details?.totals.gross ?? details?.totals.payable ?? null,
        iban: details?.payment.iban ?? null,
        paymentReference: details?.payment.reference ?? null,
        detailsJson: details ? capJson(details) || capJson({ ...details, lines: [], linesTruncated: true }) : "",
        validationStatus: validation.status,
        validationJson: capJson(validation),
        expenseId: null,
        duplicateOfId,
        note: input.note?.slice(0, 1000) ?? null,
    };
    try {
        const doc = await databases.createDocument(DATABASE_ID, INBOX_COLLECTION, input.id ?? ID.unique(), data, readOnly);
        return { item: toItem(doc as unknown as Doc), alreadyArchived: false };
    } catch (error) {
        // Our own half-finished write: remove the file again so nothing is orphaned.
        await storage.deleteFile(INBOX_BUCKET, fileId).catch(() => undefined);
        throw error;
    }
}

async function ownedDoc(databases: InboxReadDatabases, userId: string, id: string): Promise<Doc> {
    if (!isAppwriteId(id)) throw new InboxError("not_found", "Eingangsrechnung nicht gefunden.", 404);
    let doc: Doc;
    try {
        doc = (await databases.getDocument(DATABASE_ID, INBOX_COLLECTION, id)) as unknown as Doc;
    } catch {
        throw new InboxError("not_found", "Eingangsrechnung nicht gefunden.", 404);
    }
    // Another user's document reads as not found.
    if (doc.userId !== userId) throw new InboxError("not_found", "Eingangsrechnung nicht gefunden.", 404);
    return doc;
}

export interface InboxFilters {
    status?: string;
    validation?: string;
    /** "einvoice" | "other" */
    type?: string;
    q?: string;
    from?: string;
    to?: string;
}

/** All of the user's items, newest first, filtered in memory. */
export async function listInbox(databases: InboxReadDatabases, userId: string, filters: InboxFilters = {}): Promise<InboxItem[]> {
    const docs = await allDocuments(
        (queries) => databases.listDocuments(DATABASE_ID, INBOX_COLLECTION, queries),
        [Query.equal("userId", userId)],
    );
    const needle = filters.q?.trim().toLowerCase();
    return docs
        .map((doc) => toItem(doc as unknown as Doc))
        .filter((item) => !filters.status || item.status === filters.status)
        .filter((item) => !filters.validation || item.validationStatus === filters.validation)
        .filter((item) => !filters.type || (filters.type === "einvoice" ? item.isEInvoice : !item.isEInvoice))
        .filter((item) => !filters.from || item.receivedAt.slice(0, 10) >= filters.from)
        .filter((item) => !filters.to || item.receivedAt.slice(0, 10) <= filters.to)
        .filter(
            (item) =>
                !needle ||
                [item.sellerName, item.invoiceNumber, item.fileName, item.buyerName, item.paymentReference]
                    .some((value) => value?.toLowerCase().includes(needle)),
        )
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

export async function getInboxItem(databases: InboxReadDatabases, userId: string, id: string): Promise<InboxItemDetail> {
    return toDetail(await ownedDoc(databases, userId, id));
}

/** The original file. Fails loudly when the stored bytes no longer match the recorded hash. */
export async function downloadOriginal(backend: InboxReadBackend, userId: string, id: string): Promise<{ item: InboxItem; bytes: Uint8Array }> {
    const doc = await ownedDoc(backend.databases, userId, id);
    let bytes: Uint8Array;
    try {
        if (!isAppwriteId(doc.fileId)) throw new Error("no file");
        bytes = new Uint8Array(await backend.storage.getFileDownload(INBOX_BUCKET, doc.fileId));
    } catch {
        throw new InboxError("file_missing", "Die Originaldatei konnte nicht aus dem Archiv gelesen werden.", 500);
    }
    if (sha256Hex(bytes) !== doc.sha256) {
        throw new InboxError("integrity_error", "Die gespeicherte Datei stimmt nicht mehr mit ihrer Prüfsumme überein.", 500);
    }
    return { item: toItem(doc), bytes };
}

export async function updateInboxItem(
    databases: InboxDatabases,
    userId: string,
    id: string,
    change: { status?: unknown; note?: unknown },
): Promise<InboxItem> {
    const doc = await ownedDoc(databases, userId, id);
    const patch: Record<string, unknown> = {};
    if (change.status !== undefined) {
        if (!(INBOX_STATUSES as readonly unknown[]).includes(change.status)) {
            throw new InboxError("invalid_status", "Unbekannter Status.", 400);
        }
        patch.status = change.status;
    }
    if (change.note !== undefined) {
        if (change.note !== null && typeof change.note !== "string") throw new InboxError("invalid_note", "Ungültige Notiz.", 400);
        patch.note = typeof change.note === "string" ? change.note.trim().slice(0, 1000) || null : null;
    }
    if (Object.keys(patch).length === 0) throw new InboxError("nothing_to_change", "Keine Änderung angegeben.", 400);
    const updated = await databases.updateDocument(DATABASE_ID, INBOX_COLLECTION, doc.$id, patch);
    return toItem(updated as unknown as Doc);
}

/** Run the validators again, e.g. after the sidecar was unavailable. */
export async function revalidateInboxItem(backend: InboxBackend, userId: string, id: string, send: SidecarFetch | null): Promise<InboxItemDetail> {
    const { item, bytes } = await downloadOriginal(backend, userId, id);
    if (!item.hasInvoiceData) throw new InboxError("nothing_to_validate", "Diese Datei enthält keine Rechnungsdaten, die geprüft werden könnten.", 409);
    const result = await validateEInvoice(bytes, send);
    const validation = storedValidation(result.status, result.kosit, result.mustang);
    const updated = await backend.databases.updateDocument(DATABASE_ID, INBOX_COLLECTION, id, {
        validationStatus: validation.status,
        validationJson: capJson(validation),
    });
    return toDetail(updated as unknown as Doc);
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Create an expense pre-filled from the invoice and link it. One expense per item. */
export async function createExpenseFromInbox(databases: InboxDatabases, userId: string, id: string): Promise<{ expenseId: string; item: InboxItem }> {
    const doc = await ownedDoc(databases, userId, id);
    if (doc.expenseId) {
        throw new InboxError("already_linked", "Zu dieser Eingangsrechnung gibt es bereits eine Ausgabe.", 409, { expenseId: doc.expenseId });
    }
    const item = toDetail(doc);
    const gross = item.totalGross ?? 0;
    const vat = item.totalVat ?? 0;
    const net = item.totalNet ?? round2(gross - vat);
    const rates = [...new Set((item.details?.vatBreakdown ?? []).map((line) => line.ratePercent).filter((rate): rate is number => rate !== undefined))];
    const vatRatePercent = rates.length === 1 ? rates[0] : net > 0 ? round2((vat / net) * 100) : 0;

    const expenseId = ID.unique();
    await databases.createDocument(
        DATABASE_ID,
        EXPENSES_COLLECTION,
        expenseId,
        {
            userId,
            date: item.issueDate ?? item.receivedAt.slice(0, 10),
            vendorName: (item.sellerName ?? item.fileName).slice(0, 200),
            description: (item.invoiceNumber ? `Eingangsrechnung ${item.invoiceNumber}` : `Eingangsrechnung (${item.fileName})`).slice(0, 1000),
            amountNet: net,
            vatAmount: vat,
            amountGross: gross,
            vatRatePercent,
            category: "other",
            paymentMethod: "bank_transfer",
            receiptFileId: null,
            status: "pending",
        },
        [Permission.read(Role.user(userId)), Permission.update(Role.user(userId)), Permission.delete(Role.user(userId))],
    );
    const updated = await databases.updateDocument(DATABASE_ID, INBOX_COLLECTION, doc.$id, { expenseId, status: "gebucht" });
    return { expenseId, item: toItem(updated as unknown as Doc) };
}

/**
 * Deleting is refused until the retention period is over; within it an
 * item can only be marked "abgelehnt".
 */
export async function deleteInboxItem(backend: InboxBackend, userId: string, id: string, today: string): Promise<void> {
    const doc = await ownedDoc(backend.databases, userId, id);
    const until = String(doc.retentionUntil ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || today <= until) {
        throw new InboxError(
            "retention",
            `Eingangsrechnungen können innerhalb der Aufbewahrungsfrist nicht gelöscht werden (bis ${until.split("-").reverse().join(".")}). Setze den Status stattdessen auf „abgelehnt“.`,
            409,
            { retentionUntil: until },
        );
    }
    if (isAppwriteId(doc.fileId)) await backend.storage.deleteFile(INBOX_BUCKET, doc.fileId);
    await backend.databases.deleteDocument(DATABASE_ID, INBOX_COLLECTION, doc.$id);
}

// ---------------------------------------------------------------------------
// ZIP export
// ---------------------------------------------------------------------------

/** Neutralise spreadsheet formulas and quote the cell. */
export function csvCell(value: unknown): string {
    let cell = value === null || value === undefined ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
    return `"${cell.replace(/"/g, '""')}"`;
}

const slug = (value: string | null, fallback: string) =>
    (value ?? "")
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || fallback;

export const INBOX_INDEX_COLUMNS = [
    "Datei", "Eingang", "Quelle", "Originalname", "SHA-256", "Größe (Bytes)", "MIME-Typ", "Format", "E-Rechnung",
    "Aussteller", "Rechnungsnummer", "Rechnungsdatum", "Fällig", "Netto", "USt", "Brutto", "Währung", "Prüfung", "Status", "Ausgabe-ID", "ID",
] as const;

const VALIDATION_DE: Record<ValidationStatus, string> = { valid: "gültig", warnings: "mit Warnungen", invalid: "ungültig", unchecked: "nicht geprüft" };

/** Name of an original inside an export ZIP. */
export function exportFileName(item: InboxItem): string {
    const extension = item.mimeType === "application/pdf" ? "pdf" : "xml";
    return `${item.receivedAt.slice(0, 10)}_${slug(item.sellerName, "unbekannt")}_${slug(item.invoiceNumber, "ohne-nummer")}_${item.id.slice(-8)}.${extension}`;
}

export function indexRow(item: InboxItem, fileInZip: string): string {
    return [
        fileInZip, item.receivedAt, item.source, item.fileName, item.sha256, item.sizeBytes, item.mimeType, item.formatLabel,
        item.isEInvoice ? "ja" : "nein", item.sellerName, item.invoiceNumber, item.issueDate, item.dueDate,
        item.totalNet?.toFixed(2), item.totalVat?.toFixed(2), item.totalGross?.toFixed(2), item.currency,
        VALIDATION_DE[item.validationStatus], item.status, item.expenseId, item.id,
    ].map(csvCell).join(";");
}

/** Load the originals of the given items (hash-checked), within the export limits. */
export async function loadOriginals(backend: InboxReadBackend, userId: string, items: InboxItem[]): Promise<Array<{ item: InboxItem; name: string; bytes: Uint8Array }>> {
    if (items.length > INBOX_EXPORT_MAX_FILES) {
        throw new InboxError("too_many", `Der Export ist auf ${INBOX_EXPORT_MAX_FILES} Dateien begrenzt. Bitte den Zeitraum eingrenzen.`, 413);
    }
    if (items.reduce((sum, item) => sum + item.sizeBytes, 0) > INBOX_EXPORT_MAX_BYTES) {
        throw new InboxError("too_large", "Der Export ist zu groß. Bitte den Zeitraum eingrenzen.", 413);
    }
    const out = [];
    for (const item of items) {
        const { bytes } = await downloadOriginal(backend, userId, item.id);
        out.push({ item, name: exportFileName(item), bytes });
    }
    return out;
}

/** ZIP with every original, unchanged, plus index.csv (UTF-8 with BOM, semicolons). */
export async function exportInboxZip(backend: InboxBackend, userId: string, filters: InboxFilters = {}): Promise<{ zip: Uint8Array; count: number }> {
    const items = await listInbox(backend.databases, userId, filters);
    const originals = await loadOriginals(backend, userId, items);
    const files: Record<string, Uint8Array> = {};
    const rows = [INBOX_INDEX_COLUMNS.map(csvCell).join(";")];
    for (const { item, name, bytes } of originals) {
        files[`originale/${name}`] = bytes;
        rows.push(indexRow(item, `originale/${name}`));
    }
    files["index.csv"] = strToU8(`﻿${rows.join("\r\n")}\r\n`);
    // level 0: originals are stored, not recompressed.
    return { zip: zipSync(files, { level: 0 }), count: originals.length };
}
