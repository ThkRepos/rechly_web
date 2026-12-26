import { createHash, randomUUID } from "node:crypto";
import type { Databases, Storage } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { COLLECTIONS, DATABASE_ID, STORAGE } from "@/lib/appwrite-server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { GtbError, type GtbClient, type GtbContact, type GtbOrderState } from "@/lib/gtb/client";
import { digest, INVOICE_NUMBER, PDF_MAX_BYTES } from "@/lib/gtb/protocol";

/**
 * Add-on for "Über GTB zustellen", separate from the normal sending of an invoice.
 *
 * 1. The mapping service of GTB turns our customer ID into the UUID of the recipient.
 * 2. The finished PDF is stored, and exactly these bytes are sent, also when a step is repeated.
 * 3. The order goes encrypted into the queue of GTB, which checks, signs, delivers and reports.
 */

export type GtbDeliveryBackend = {
    databases: Pick<Databases, "getDocument" | "createDocument" | "updateDocument">;
    storage: Pick<Storage, "createFile" | "getFileDownload" | "deleteFile">;
    gtb: Pick<GtbClient, "contact" | "order" | "status" | "document">;
    renderPdf: (userId: string, invoiceId: string) => Promise<{ buffer: Buffer; invoiceNumber: string }>;
};

/** PREPARED is ours: the PDF is stored, but GTB has not confirmed the order yet. */
const PREPARED = "PREPARED";
const REPEATABLE = ["REJECTED", "FAILED"];
const ENDED = ["COMPLETED", ...REPEATABLE];
/**
 * Stands in the row instead of a seal when the recipient is the person behind a purchase. The contact is then the
 * request ID of the GTB checkout. GTB gives the signed PDF to this person and to the shop, not to Rechly.
 */
const PERSON = "PERSON";

export type GtbDeliveryErrorCode =
    | "not_found" | "not_final" | "no_client" | "recipient_required" | "recipient_refused"
    | "number_unsupported" | "too_large" | "not_delivered";

export class GtbDeliveryError extends Error {
    constructor(readonly code: GtbDeliveryErrorCode, readonly status: number) {
        super(code);
        this.name = "GtbDeliveryError";
    }
}

export interface GtbDeliveryView {
    status: string;
    reason: string | null;
    recipientName: string;
    /** Empty for a person. */
    recipientSeal: string;
    person: boolean;
    updatedAt: string;
}

/** Purchase of a person in the shop of our company, approved on the phone. */
export interface GtbPurchase {
    request: string;
    name: string;
}

type Stored = {
    userId: string; invoiceId: string; orderId: string; contact: string; recipientName: string; recipientSeal: string;
    invoiceNumber: string; fileId: string; digest: string; status: string; statusVersion: number;
    reason?: string | null; documentId?: string | null; statusAt: string;
};

const code = (error: unknown) => (error as { code?: number })?.code;

const view = (row: Stored): GtbDeliveryView => ({
    status: row.status, reason: row.reason ?? null, recipientName: row.recipientName,
    recipientSeal: row.recipientSeal === PERSON ? "" : row.recipientSeal, person: row.recipientSeal === PERSON, updatedAt: row.statusAt,
});

async function ownedInvoice(backend: GtbDeliveryBackend, userId: string, invoiceId: string) {
    if (!isAppwriteId(invoiceId)) throw new GtbDeliveryError("not_found", 404);
    const invoice = await backend.databases.getDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId).catch((error) => {
        if (code(error) === 404) return null;
        throw error;
    });
    if (!invoice || invoice.userId !== userId) throw new GtbDeliveryError("not_found", 404);
    return invoice as unknown as { status?: string; clientId?: string | null; invoiceNumber?: string };
}

/** One row per invoice, with the ID of the invoice, so a second click cannot start a second delivery. */
async function storedDelivery(backend: GtbDeliveryBackend, userId: string, invoiceId: string): Promise<Stored | null> {
    try {
        const row = await backend.databases.getDocument(DATABASE_ID, COLLECTIONS.GTB_DELIVERIES, invoiceId);
        return row.userId === userId ? (row as unknown as Stored) : null;
    } catch (error) {
        if (code(error) === 404) return null;
        throw error;
    }
}

/**
 * Writes the order together with its status. Appwrite has no conditional update, so a slow request can still put back
 * the previous order. That is harmless: the next attempt gets the same number again, see nextOrder.
 */
async function replace(backend: GtbDeliveryBackend, row: Stored): Promise<Stored> {
    const {
        userId, invoiceId, orderId, contact, recipientName, recipientSeal, invoiceNumber, fileId, digest, status, statusVersion,
        reason, documentId, statusAt,
    } = row;
    await backend.databases.updateDocument(DATABASE_ID, COLLECTIONS.GTB_DELIVERIES, invoiceId, {
        userId, invoiceId, orderId, contact, recipientName, recipientSeal, invoiceNumber, fileId, digest, status, statusVersion,
        reason, documentId, statusAt,
    });
    return row;
}

/** Order after a refused one. Always the same number, so attempts at the same time are one order for GTB. */
function nextOrder(previous: string): string {
    const hash = createHash("sha256").update(`rechly-gtb-next-order-v1:${previous}`).digest();
    hash[6] = (hash[6] & 0x0f) | 0x80;
    hash[8] = (hash[8] & 0x3f) | 0x80;
    return hash.toString("hex", 0, 16).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

async function report(backend: GtbDeliveryBackend, row: Stored, state: GtbOrderState): Promise<Stored> {
    // Answers can arrive out of order, also after a new attempt replaced this order.
    const current = await storedDelivery(backend, row.userId, row.invoiceId);
    if (!current || state.order !== current.orderId || state.version <= current.statusVersion) return current ?? row;
    const change = {
        status: state.status, statusVersion: state.version, reason: state.reason ?? null,
        documentId: state.document ?? null, statusAt: new Date(state.updatedAt * 1000).toISOString(),
    };
    return replace(backend, { ...current, ...change });
}

async function send(backend: GtbDeliveryBackend, row: Stored): Promise<Stored> {
    const pdf = Buffer.from(await backend.storage.getFileDownload(STORAGE.GTB_INVOICES, row.fileId));
    if (digest(pdf) !== row.digest) throw new Error("Stored GTB invoice was changed");
    const target = row.recipientSeal === PERSON ? { purchase: row.contact } : { contact: row.contact };
    return report(backend, row, await backend.gtb.order(row.orderId, target, { number: row.invoiceNumber, pdf }));
}

/** Current state for the invoice page. Also continues an order that never reached GTB. */
export async function gtbDeliveryState(backend: GtbDeliveryBackend, userId: string, invoiceId: string) {
    const invoice = await ownedInvoice(backend, userId, invoiceId);
    let row = await storedDelivery(backend, userId, invoiceId);
    if (row && !ENDED.includes(row.status)) {
        try {
            row = row.status === PREPARED ? await send(backend, row) : await report(backend, row, await backend.gtb.status(row.orderId));
        } catch (error) {
            // The last known state is still the best answer.
            if (!(error instanceof GtbError)) throw error;
        }
    }
    const delivery = row ? view(row) : null;
    if (delivery?.person) return { delivery, recipient: null };
    const open = !row || REPEATABLE.includes(row.status);
    const contact = open && isAppwriteId(invoice.clientId) ? await backend.gtb.contact(invoice.clientId) : null;
    return { delivery, recipient: contact ? { name: contact.name, seal: contact.recipient } : null };
}

/** Assigns the client of the invoice to a company in GTB, by its public seal ID. */
export async function assignGtbRecipient(
    backend: GtbDeliveryBackend, userId: string, invoiceId: string, seal: string, replace: boolean,
) {
    const invoice = await ownedInvoice(backend, userId, invoiceId);
    if (!isAppwriteId(invoice.clientId)) throw new GtbDeliveryError("no_client", 409);
    const contact = await backend.gtb.contact(invoice.clientId, seal, replace);
    if (!contact) throw new GtbDeliveryError("recipient_refused", 409);
    return { name: contact.name, seal: contact.recipient };
}

/** With a purchase the invoice goes to its buyer. A repeated delivery keeps the recipient of the first one. */
export async function deliverOverGtb(
    backend: GtbDeliveryBackend, userId: string, invoiceId: string, purchase?: GtbPurchase,
): Promise<GtbDeliveryView> {
    const invoice = await ownedInvoice(backend, userId, invoiceId);
    const known = await storedDelivery(backend, userId, invoiceId);
    if (known && !REPEATABLE.includes(known.status)) {
        return view(known.status === PREPARED ? await send(backend, known) : known);
    }
    // A draft can still change, a cancelled invoice must not go out.
    if (invoice.status !== "sent" && invoice.status !== "paid") throw new GtbDeliveryError("not_final", 409);
    if (!isAppwriteId(invoice.clientId)) throw new GtbDeliveryError("no_client", 409);
    if (!INVOICE_NUMBER.test(invoice.invoiceNumber ?? "")) throw new GtbDeliveryError("number_unsupported", 422);
    const buyer = known?.recipientSeal === PERSON ? { request: known.contact, name: known.recipientName } : purchase;
    const contact = buyer
        ? { contact: buyer.request, recipient: PERSON, name: buyer.name }
        : await backend.gtb.contact(invoice.clientId);
    if (!contact) throw new GtbDeliveryError("recipient_required", 409);
    return view(await send(backend, await prepare(backend, userId, invoiceId, contact, known)));
}

async function prepare(
    backend: GtbDeliveryBackend, userId: string, invoiceId: string, contact: GtbContact, previous: Stored | null,
): Promise<Stored> {
    const { buffer, invoiceNumber } = await backend.renderPdf(userId, invoiceId);
    if (buffer.length > PDF_MAX_BYTES) throw new GtbDeliveryError("too_large", 422);
    const orderId = previous ? nextOrder(previous.orderId) : randomUUID();
    const pdf = await store(backend, orderId, buffer, invoiceNumber);
    const row: Stored = {
        userId, invoiceId, orderId, contact: contact.contact, recipientName: contact.name, recipientSeal: contact.recipient,
        invoiceNumber, fileId: orderId, digest: digest(pdf), status: PREPARED, statusVersion: 0,
        reason: null, documentId: null, statusAt: new Date().toISOString(),
    };
    if (previous) {
        // Another attempt may already be further.
        const current = await storedDelivery(backend, userId, invoiceId);
        if (current && current.orderId !== previous.orderId) return current;
        await replace(backend, row);
        await discard(backend, previous.fileId);
        return row;
    }
    try {
        await backend.databases.createDocument(DATABASE_ID, COLLECTIONS.GTB_DELIVERIES, invoiceId, row, []);
        return row;
    } catch (error) {
        const winner = code(error) === 409 ? await storedDelivery(backend, userId, invoiceId) : null;
        await discard(backend, orderId);
        if (!winner) throw error;
        return winner;
    }
}

/** Stores the PDF of an order. Another attempt may have stored it already, then its bytes count. */
async function store(backend: GtbDeliveryBackend, orderId: string, pdf: Buffer, invoiceNumber: string): Promise<Buffer> {
    try {
        await backend.storage.createFile(STORAGE.GTB_INVOICES, orderId, InputFile.fromBuffer(pdf, `${invoiceNumber}.pdf`), []);
        return pdf;
    } catch (error) {
        if (code(error) !== 409) throw error;
        return Buffer.from(await backend.storage.getFileDownload(STORAGE.GTB_INVOICES, orderId));
    }
}

/** A PDF that was never delivered. A leftover file does no harm, so a failure is not an error. */
const discard = (backend: GtbDeliveryBackend, fileId: string) =>
    backend.storage.deleteFile(STORAGE.GTB_INVOICES, fileId).catch(() => undefined);

/** The PDF with the signature of GTB, as the recipient company has it. For a person only the shop can fetch it. */
export async function deliveredGtbInvoice(backend: GtbDeliveryBackend, userId: string, invoiceId: string) {
    await ownedInvoice(backend, userId, invoiceId);
    const row = await storedDelivery(backend, userId, invoiceId);
    if (row?.status !== "COMPLETED" || !row.documentId || row.recipientSeal === PERSON) throw new GtbDeliveryError("not_delivered", 409);
    return backend.gtb.document(row.documentId);
}
