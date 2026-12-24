import type { GtbClient } from "@/lib/gtb/client";
import { EInvoiceIntakeError } from "@/lib/einvoice/intake";
import type { SidecarFetch } from "@/lib/server/einvoiceValidator";
import { archiveIncomingFile, INBOX_COLLECTION, type InboxBackend } from "@/lib/server/inbox";
import { DATABASE_ID } from "@/lib/appwrite-server";

/** Documents opened in one call, so a full mailbox does not exceed the time of a request. */
export const GTB_FETCH_MAX = 10;

export interface GtbFetchResult {
    added: number;
    /** Refused by the intake, for example a PDF with a DTD in its XML. */
    refused: number;
    /** More documents are waiting; call again with this value as `after`. */
    next: string | null;
}

/**
 * Archives the invoices that other companies delivered to us through GTB. The GTB document number is
 * the ID of the inbox entry, so nothing is fetched or stored twice. Refused documents have no entry, `after` skips them.
 */
export async function fetchGtbInvoices(
    gtb: Pick<GtbClient, "documents" | "document">,
    backend: InboxBackend,
    userId: string,
    send: SidecarFetch | null,
    after: string | null = null,
): Promise<GtbFetchResult> {
    const received = (await gtb.documents()).filter((entry) => entry.right === "READ");
    const result: GtbFetchResult = { added: 0, refused: 0, next: null };
    let opened = 0;
    let last = after;
    for (const entry of received.slice(received.findIndex((known) => known.document === after) + 1)) {
        if (await exists(backend, entry.document)) continue;
        if (opened++ === GTB_FETCH_MAX) return { ...result, next: last };
        last = entry.document;
        const { number, pdf } = await gtb.document(entry.document);
        try {
            const { alreadyArchived } = await archiveIncomingFile(backend, userId, {
                bytes: new Uint8Array(pdf),
                fileName: `${number}.pdf`,
                source: "gtb",
                send,
                id: entry.document,
                note: `Über GTB signiert zugestellt von ${entry.partner}`,
            });
            if (!alreadyArchived) result.added++;
        } catch (error) {
            // Two open pages fetched the same invoice; the other one stored it.
            if ((error as { code?: unknown })?.code === 409) continue;
            if (!(error instanceof EInvoiceIntakeError)) throw error;
            result.refused++;
        }
    }
    return result;
}

async function exists(backend: InboxBackend, id: string): Promise<boolean> {
    try {
        await backend.databases.getDocument(DATABASE_ID, INBOX_COLLECTION, id);
        return true;
    } catch (error) {
        if ((error as { code?: unknown })?.code === 404) return false;
        throw error;
    }
}
