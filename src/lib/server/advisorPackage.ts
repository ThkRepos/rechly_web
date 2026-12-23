import { createHash } from "node:crypto";
import { strToU8, zipSync } from "fflate";
import { Permission, Query, Role, type Databases, type Storage } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID, STORAGE } from "@/lib/appwrite-server";
import { isCollectionNotFound } from "@/lib/appwrite-errors";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { PACKAGE_MAX_DAYS, rangeProblem } from "@/lib/advisorPackageRange";
import { loadDatevExport } from "@/lib/server/datevExportData";
import { generateInvoicePdfAndXml } from "@/lib/server/invoicePdf";
import {
    INBOX_EXPORT_MAX_BYTES,
    INBOX_INDEX_COLUMNS,
    InboxError,
    csvCell,
    downloadOriginal,
    exportFileName,
    indexRow,
    listInbox,
    type InboxItem,
} from "@/lib/server/inbox";
import { allDocuments } from "@/lib/server/pagination";
import { skontoFromDoc } from "@/lib/skonto";
import { formatCurrency } from "@/lib/currencyUtils";

/**
 * "Steuerberater-Paket": one ZIP for a month or a date range with
 * - the DATEV EXTF posting batch (the existing export, unchanged),
 * - every issued outgoing invoice as ZUGFeRD PDF plus its EN 16931 XML,
 * - the archived incoming originals (when the inbox is switched on),
 * - the receipts of the expenses,
 * - index.csv listing every document, and LIESMICH.txt.
 *
 * It only reads. The same builder serves the owner and the read-only
 * adviser, so both get the same package.
 */

export { PACKAGE_MAX_DAYS };
export const PACKAGE_MAX_INVOICES = 300;
export const PACKAGE_MAX_EXPENSES = 1000;
export const PACKAGE_MAX_INCOMING = 500;
export const PACKAGE_MAX_BYTES = INBOX_EXPORT_MAX_BYTES;
/** Invoices that count as issued. Drafts are never part of the package. */
const ISSUED_STATUSES = ["sent", "paid", "cancelled"];
/** Same rule as the UStVA/EÜR report: drafts and cancelled invoices are not revenue. */
export const PACKAGE_DATEV_STATUSES = ["sent", "paid"];

/** "Mit Skonto bezahlt: 23,80 € abgezogen", for a paid invoice whose customer deducted it. */
function skontoNote(doc: Record<string, unknown>): string {
    const taken = doc.status === "paid" ? skontoFromDoc(doc).skonto_taken : null;
    return taken ? `Mit Skonto bezahlt: ${formatCurrency(taken)} abgezogen.` : "";
}

export class PackageError extends Error {
    constructor(
        readonly code: string,
        message: string,
        readonly status: number,
    ) {
        super(message);
        this.name = "PackageError";
    }
}

export interface PackageBackend {
    databases: Pick<Databases, "listDocuments" | "getDocument">;
    storage: Pick<Storage, "getFileDownload" | "getFile">;
}

export interface PackageRange {
    from: string;
    to: string;
}

/** Inclusive range of calendar days, at most PACKAGE_MAX_DAYS long. */
export function parsePackageRange(from: unknown, to: unknown): PackageRange {
    const problem = rangeProblem(from, to);
    if (problem === "invalid") throw new PackageError("invalid_range", "Bitte einen gültigen Zeitraum angeben (JJJJ-MM-TT).", 400);
    if (problem === "end_before_start") throw new PackageError("end_before_start", "Das Enddatum liegt vor dem Startdatum.", 400);
    if (problem === "too_long") throw new PackageError("range_too_long", "Der Zeitraum darf höchstens ein Jahr umfassen.", 400);
    return { from: from as string, to: to as string };
}

/** First and last day of a month given as "YYYY-MM". */
export function monthRange(month: string): PackageRange {
    const match = /^(\d{4})-(\d{2})$/.exec(month);
    const monthNumber = match ? Number(match[2]) : 0;
    if (!match || monthNumber < 1 || monthNumber > 12) {
        throw new PackageError("invalid_range", "Bitte einen gültigen Monat angeben (JJJJ-MM).", 400);
    }
    const lastDay = new Date(Date.UTC(Number(match[1]), monthNumber, 0)).getUTCDate();
    return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}

export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

const slug = (value: unknown, fallback: string) =>
    String(value ?? "")
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || fallback;

/** File type by content, never by the name or the type the uploader claimed. */
export function receiptExtension(bytes: Uint8Array): string | null {
    const ascii = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
    if (ascii(0, 5) === "%PDF-") return "pdf";
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
    if (bytes[0] === 0x89 && ascii(1, 3) === "PNG") return "png";
    if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "webp";
    if (ascii(4, 4) === "ftyp" && /^(heic|heix|hevc|mif1|msf1)$/.test(ascii(8, 4))) return "heic";
    return null;
}

const RECEIPT_MIME: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    heic: "image/heic",
};

/**
 * The receipt of one expense of `userId`. The file reference on an expense
 * is user input, and this code reads with the server key, so the file is
 * only returned when Appwrite lists read access for this very user on it.
 */
export async function loadReceipt(
    backend: PackageBackend,
    userId: string,
    expense: Record<string, unknown>,
    maxBytes = PACKAGE_MAX_BYTES,
): Promise<{ bytes: Uint8Array; extension: string; mimeType: string }> {
    const missing = () => new PackageError("no_receipt", "Kein Beleg vorhanden.", 404);
    const fileId = expense.receiptFileId;
    if (expense.userId !== userId || !isAppwriteId(fileId)) throw missing();
    let meta;
    try {
        meta = await backend.storage.getFile(STORAGE.RECEIPTS, fileId);
    } catch {
        throw missing();
    }
    if (!Array.isArray(meta.$permissions) || !meta.$permissions.includes(Permission.read(Role.user(userId)))) throw missing();
    if (Number(meta.sizeOriginal ?? 0) > maxBytes) {
        throw new PackageError("too_large", "Das Paket ist zu groß. Bitte den Zeitraum eingrenzen.", 413);
    }
    const bytes = new Uint8Array(await backend.storage.getFileDownload(STORAGE.RECEIPTS, fileId));
    const extension = receiptExtension(bytes);
    if (!extension) throw new PackageError("unsupported_type", "Der Beleg hat kein unterstütztes Dateiformat.", 415);
    return { bytes, extension, mimeType: RECEIPT_MIME[extension] };
}

const STATUS_DE: Record<string, string> = {
    draft: "Entwurf",
    sent: "Versendet",
    paid: "Bezahlt",
    cancelled: "Storniert",
    pending: "Offen",
    approved: "Freigegeben",
    neu: "Neu",
    geprueft: "Geprüft",
    gebucht: "Gebucht",
    bezahlt: "Bezahlt",
    abgelehnt: "Abgelehnt",
};

export const PACKAGE_INDEX_COLUMNS = [
    "Art", "Datum", "Nummer", "Geschäftspartner", "Netto", "USt", "Brutto", "Währung", "Status", "Dateien", "SHA-256", "Hinweis", "ID",
] as const;

interface IndexEntry {
    kind: "Ausgangsrechnung" | "Eingangsrechnung" | "Ausgabe";
    date: string;
    number: string;
    partner: string;
    net: number | null;
    vat: number | null;
    gross: number | null;
    currency: string;
    status: string;
    files: string[];
    sha256: string;
    note: string;
    id: string;
}

const amount = (value: number | null) => (value === null || !Number.isFinite(value) ? "" : value.toFixed(2));
const toNumber = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

const indexLine = (entry: IndexEntry) =>
    [
        entry.kind, entry.date, entry.number, entry.partner, amount(entry.net), amount(entry.vat), amount(entry.gross), entry.currency,
        STATUS_DE[entry.status] ?? entry.status, entry.files.join(" | "), entry.sha256, entry.note, entry.id,
    ].map(csvCell).join(";");

export interface PackageCounts {
    outgoingInvoices: number;
    outgoingFiles: number;
    incoming: number;
    expenses: number;
    receipts: number;
    datevPostings: number;
    notes: number;
}

export interface PackageResult {
    zip: Uint8Array;
    fileName: string;
    counts: PackageCounts;
    /** Paths inside the ZIP, for tests and the summary. */
    entries: string[];
}

type Doc = { $id: string } & Record<string, unknown>;

export interface PackageOptions {
    now: Date;
    /** Include the archived incoming originals (the inbox is opt-in per instance). */
    includeInbox: boolean;
}

export async function buildAdvisorPackage(backend: PackageBackend, userId: string, range: PackageRange, options: PackageOptions): Promise<PackageResult> {
    const { databases, storage } = backend;
    const { from, to } = parsePackageRange(range.from, range.to);

    const files: Record<string, Uint8Array> = {};
    const index: IndexEntry[] = [];
    const problems: string[] = [];
    let totalBytes = 0;

    const add = (path: string, bytes: Uint8Array) => {
        totalBytes += bytes.byteLength;
        if (totalBytes > PACKAGE_MAX_BYTES) {
            throw new PackageError("too_large", "Das Paket ist zu groß. Bitte den Zeitraum eingrenzen.", 413);
        }
        let name = path;
        for (let counter = 2; files[name]; counter += 1) name = path.replace(/(\.[A-Za-z0-9]+)$/, `-${counter}$1`);
        files[name] = bytes;
        return name;
    };

    // --- Outgoing invoices -------------------------------------------------
    const invoiceDocs = (
        await allDocuments<Doc>(
            (queries) => databases.listDocuments(DATABASE_ID, COLLECTIONS.INVOICES, queries) as unknown as Promise<{ documents: Doc[] }>,
            [Query.equal("userId", userId), Query.greaterThanEqual("issueDate", from), Query.lessThanEqual("issueDate", to)],
        )
    )
        .filter((doc) => doc.userId === userId && ISSUED_STATUSES.includes(String(doc.status)))
        .sort((a, b) => `${a.issueDate}|${a.invoiceNumber}`.localeCompare(`${b.issueDate}|${b.invoiceNumber}`));
    if (invoiceDocs.length > PACKAGE_MAX_INVOICES) {
        throw new PackageError("too_many", `Das Paket ist auf ${PACKAGE_MAX_INVOICES} Ausgangsrechnungen begrenzt. Bitte den Zeitraum eingrenzen.`, 413);
    }

    const clientNames = new Map<string, string>();
    if (invoiceDocs.length > 0) {
        const clients = await allDocuments<Doc>(
            (queries) => databases.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, queries) as unknown as Promise<{ documents: Doc[] }>,
            [Query.equal("userId", userId)],
        );
        for (const client of clients) clientNames.set(client.$id, String(client.name ?? ""));
    }

    let outgoingFiles = 0;
    for (const doc of invoiceDocs) {
        const base = `ausgangsrechnungen/${slug(doc.invoiceNumber, doc.$id)}`;
        const entry: IndexEntry = {
            kind: "Ausgangsrechnung",
            date: String(doc.issueDate ?? ""),
            number: String(doc.invoiceNumber ?? ""),
            partner: clientNames.get(String(doc.clientId)) ?? "",
            net: toNumber(doc.subtotal),
            vat: toNumber(doc.totalVat),
            gross: toNumber(doc.totalGross),
            currency: "EUR",
            status: String(doc.status ?? ""),
            files: [],
            sha256: "",
            // The DATEV file holds the invoices, not their payments, so a deducted Skonto is named here.
            note: skontoNote(doc),
            id: doc.$id,
        };
        try {
            const { pdf, xml } = await generateInvoicePdfAndXml(databases, userId, doc.$id);
            const pdfBytes = new Uint8Array(pdf);
            entry.files.push(add(`${base}.pdf`, pdfBytes), add(`${base}.xml`, strToU8(xml)));
            entry.sha256 = sha256(pdfBytes);
            outgoingFiles += 2;
        } catch (error) {
            if (error instanceof PackageError) throw error;
            const problem = "PDF und XML konnten nicht erzeugt werden (Pflichtangaben prüfen).";
            entry.note = [problem, entry.note].filter(Boolean).join(" ");
            problems.push(`Ausgangsrechnung ${entry.number || entry.id}: ${problem}`);
        }
        index.push(entry);
    }

    // --- DATEV EXTF (existing export, unchanged) ---------------------------
    const datev = await loadDatevExport(databases, userId, { startDate: from, endDate: to, statuses: PACKAGE_DATEV_STATUSES });
    add(`datev/EXTF_Buchungsstapel_${from}_${to}.csv`, strToU8(datev.csv));

    // --- Incoming originals ------------------------------------------------
    let incoming: InboxItem[] = [];
    const linkedExpenses = new Map<string, string>();
    if (options.includeInbox) {
        try {
            incoming = (await listInbox(databases, userId, { from, to })).reverse();
        } catch (error) {
            if (!isCollectionNotFound(error)) throw error;
        }
        if (incoming.length > PACKAGE_MAX_INCOMING) {
            throw new PackageError("too_many", `Das Paket ist auf ${PACKAGE_MAX_INCOMING} Eingangsrechnungen begrenzt. Bitte den Zeitraum eingrenzen.`, 413);
        }
        const inboxRows = [INBOX_INDEX_COLUMNS.map(csvCell).join(";")];
        for (const item of incoming) {
            const entry: IndexEntry = {
                kind: "Eingangsrechnung",
                date: item.issueDate ?? item.receivedAt.slice(0, 10),
                number: item.invoiceNumber ?? "",
                partner: item.sellerName ?? "",
                net: item.totalNet,
                vat: item.totalVat,
                gross: item.totalGross,
                currency: item.currency ?? "",
                status: item.status,
                files: [],
                sha256: item.sha256,
                note: "",
                id: item.id,
            };
            try {
                // Hash-checked: a file that no longer matches its recorded checksum is left out and reported.
                const { bytes } = await downloadOriginal({ databases, storage }, userId, item.id);
                const name = add(`eingangsrechnungen/${exportFileName(item)}`, bytes);
                entry.files.push(name);
                inboxRows.push(indexRow(item, name));
                if (item.expenseId) linkedExpenses.set(item.expenseId, name);
            } catch (error) {
                if (error instanceof PackageError) throw error;
                entry.note =
                    error instanceof InboxError && error.code === "integrity_error"
                        ? "Nicht enthalten: Die gespeicherte Datei stimmt nicht mehr mit ihrer Prüfsumme überein."
                        : "Nicht enthalten: Die Originaldatei konnte nicht gelesen werden.";
                problems.push(`Eingangsrechnung ${entry.number || item.fileName}: ${entry.note}`);
            }
            index.push(entry);
        }
        if (incoming.length > 0) add("eingangsrechnungen/index.csv", strToU8(`﻿${inboxRows.join("\r\n")}\r\n`));
    }

    // --- Expenses and their receipts ---------------------------------------
    const expenseDocs = (
        await allDocuments<Doc>(
            (queries) => databases.listDocuments(DATABASE_ID, COLLECTIONS.EXPENSES, queries) as unknown as Promise<{ documents: Doc[] }>,
            [Query.equal("userId", userId), Query.greaterThanEqual("date", from), Query.lessThanEqual("date", to)],
        )
    )
        .filter((doc) => doc.userId === userId)
        .sort((a, b) => `${a.date}|${a.$id}`.localeCompare(`${b.date}|${b.$id}`));
    if (expenseDocs.length > PACKAGE_MAX_EXPENSES) {
        throw new PackageError("too_many", `Das Paket ist auf ${PACKAGE_MAX_EXPENSES} Ausgaben begrenzt. Bitte den Zeitraum eingrenzen.`, 413);
    }

    let receipts = 0;
    for (const doc of expenseDocs) {
        const entry: IndexEntry = {
            kind: "Ausgabe",
            date: String(doc.date ?? ""),
            number: "",
            partner: String(doc.vendorName ?? ""),
            net: toNumber(doc.amountNet),
            vat: toNumber(doc.vatAmount),
            gross: toNumber(doc.amountGross),
            currency: "EUR",
            status: String(doc.status ?? "pending"),
            files: [],
            sha256: "",
            note: "",
            id: doc.$id,
        };
        const fileId = typeof doc.receiptFileId === "string" ? doc.receiptFileId : "";
        const inboxFile = linkedExpenses.get(doc.$id);
        if (fileId) {
            try {
                const receipt = await loadReceipt(backend, userId, doc, PACKAGE_MAX_BYTES - totalBytes);
                const name = add(`belege/${entry.date}_${slug(doc.vendorName, "beleg")}_${doc.$id.slice(-8)}.${receipt.extension}`, receipt.bytes);
                entry.files.push(name);
                entry.sha256 = sha256(receipt.bytes);
                receipts += 1;
            } catch (error) {
                if (error instanceof PackageError && error.code === "too_large") throw error;
                entry.note = "Beleg nicht enthalten: Die Datei konnte nicht gelesen werden.";
                problems.push(`Ausgabe ${entry.date} ${entry.partner}: ${entry.note}`);
            }
        } else if (inboxFile) {
            entry.note = `Beleg im Rechnungseingang: ${inboxFile}`;
        } else {
            entry.note = "Kein Beleg hinterlegt.";
        }
        index.push(entry);
    }

    // --- Index and read-me --------------------------------------------------
    const counts: PackageCounts = {
        outgoingInvoices: invoiceDocs.length,
        outgoingFiles,
        incoming: incoming.length,
        expenses: expenseDocs.length,
        receipts,
        datevPostings: datev.invoiceCount,
        notes: problems.length,
    };
    add("index.csv", strToU8(`﻿${[PACKAGE_INDEX_COLUMNS.map(csvCell).join(";"), ...index.map(indexLine)].join("\r\n")}\r\n`));
    add("LIESMICH.txt", strToU8(readMe({ from, to }, counts, problems, options)));

    return {
        zip: zipSync(files, { level: 0 }),
        fileName: `Steuerberater-Paket_${from}_${to}.zip`,
        counts,
        entries: Object.keys(files).sort(),
    };
}

function readMe(range: PackageRange, counts: PackageCounts, problems: string[], options: PackageOptions): string {
    const lines = [
        "Steuerberater-Paket aus Rechly",
        "==============================",
        "",
        `Zeitraum: ${range.from} bis ${range.to}`,
        `Erstellt: ${options.now.toISOString()}`,
        "",
        "Inhalt",
        "------",
        `datev/                DATEV-Buchungsstapel (EXTF) der Ausgangsrechnungen, ${counts.datevPostings} Rechnung(en).`,
        "                      Enthalten sind versendete und bezahlte Rechnungen, keine Entwürfe und keine stornierten Rechnungen.",
        `ausgangsrechnungen/   ${counts.outgoingInvoices} Ausgangsrechnung(en) nach Rechnungsdatum, je als ZUGFeRD-PDF und als XML (EN 16931).`,
        "                      Die XML-Datei entspricht der in das PDF eingebetteten XML-Datei. Entwürfe sind nicht enthalten.",
        options.includeInbox
            ? `eingangsrechnungen/   ${counts.incoming} archivierte Eingangsrechnung(en) nach Eingangsdatum, unverändert im Original, mit eigener index.csv.`
            : "eingangsrechnungen/   Nicht enthalten: Der Rechnungseingang ist auf diesem Server nicht aktiviert.",
        `belege/               ${counts.receipts} Beleg(e) zu ${counts.expenses} Ausgabe(n) nach Ausgabedatum.`,
        "index.csv             Liste aller Dokumente mit Beträgen, Dateinamen und SHA-256-Prüfsummen (UTF-8, Semikolon als Trennzeichen).",
        "",
        "Hinweise",
        "--------",
        ...(problems.length > 0 ? problems.map((problem) => `- ${problem}`) : ["Keine."]),
        "",
        "Dieses Paket wurde automatisch aus den in Rechly gespeicherten Daten erstellt.",
        "Bitte Vollständigkeit und Richtigkeit prüfen. Keine Steuer- oder Rechtsberatung.",
        "",
    ];
    return lines.join("\r\n");
}
