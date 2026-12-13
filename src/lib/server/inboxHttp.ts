import { NextResponse } from "next/server";
import { createAdminClient, createSessionClient } from "@/lib/appwrite-server";
import { isCollectionNotFound } from "@/lib/appwrite-errors";
import { EInvoiceIntakeError } from "@/lib/einvoice/intake";
import { isInboxEnabled } from "@/lib/features";
import { InboxError, type InboxBackend } from "@/lib/server/inbox";

export const inboxJson = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export interface InboxContext {
    userId: string;
    backend: InboxBackend;
}

/**
 * Identity from the session, data access with the server key. Every inbox
 * function takes the user id from here, never from the request.
 */
export async function inboxContext(): Promise<InboxContext | Response> {
    if (!isInboxEnabled()) return inboxJson({ error: "not_found" }, 404);
    let userId: string;
    try {
        const { account } = await createSessionClient();
        userId = (await account.get()).$id;
    } catch {
        return inboxJson({ error: "Not authenticated" }, 401);
    }
    const { databases, storage } = await createAdminClient();
    return { userId, backend: { databases, storage } };
}

export function inboxErrorResponse(error: unknown): Response {
    if (error instanceof InboxError) return inboxJson({ error: error.code, message: error.message, ...error.extra }, error.status);
    if (error instanceof EInvoiceIntakeError) return inboxJson({ error: error.code, message: error.message }, error.status);
    if (isCollectionNotFound(error)) {
        return inboxJson({ error: "not_set_up", message: "Das Rechnungseingangs-Archiv ist auf diesem Server noch nicht eingerichtet." }, 503);
    }
    // Do not log the error object: it could carry file content.
    console.error("Inbox request failed:", error instanceof Error ? error.name : "unknown");
    return inboxJson({ error: "failed", message: "Die Anfrage ist fehlgeschlagen." }, 500);
}
