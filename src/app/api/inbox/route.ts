import { EINVOICE_MAX_BYTES, EInvoiceIntakeError } from "@/lib/einvoice/intake";
import { sidecarFetch, validatorUrl } from "@/lib/server/einvoiceValidator";
import { INBOX_MAX_FILES_PER_UPLOAD, InboxError, archiveIncomingFile, listInbox } from "@/lib/server/inbox";
import { inboxContext, inboxErrorResponse, inboxJson } from "@/lib/server/inboxHttp";
import { rateLimit } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Uploads per user: requests in ten minutes. */
const UPLOAD_LIMIT = { max: 120, windowMs: 10 * 60_000 } as const;
const MULTIPART_OVERHEAD_BYTES = 256 * 1024;

/** GET /api/inbox?status=&validation=&type=&q=&from=&to= */
export async function GET(request: Request) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    try {
        const params = new URL(request.url).searchParams;
        const pick = (name: string) => params.get(name)?.slice(0, 200) || undefined;
        const items = await listInbox(context.backend.databases, context.userId, {
            status: pick("status"),
            validation: pick("validation"),
            type: pick("type"),
            q: pick("q"),
            from: pick("from"),
            to: pick("to"),
        });
        return inboxJson({ items });
    } catch (error) {
        return inboxErrorResponse(error);
    }
}

/**
 * POST /api/inbox (multipart, field "files": up to 10 files, 10 MB per
 * file and per request).
 * Each file is checked and archived on its own; one bad file does not
 * stop the others.
 */
export async function POST(request: Request) {
    const context = await inboxContext();
    if (context instanceof Response) return context;

    const limit = rateLimit(`inbox-upload:${context.userId}`, UPLOAD_LIMIT.max, UPLOAD_LIMIT.windowMs);
    if (!limit.ok) {
        return inboxJson(
            { error: "rate_limited", message: "Zu viele Uploads in kurzer Zeit. Bitte später erneut versuchen." },
            429,
            { "Retry-After": String(limit.retryAfterSec ?? 60) },
        );
    }
    const declared = Number(request.headers.get("content-length") ?? 0);
    // One request carries at most 10 MB in total (the server's body limit);
    // the dashboard sends one file per request.
    if (declared > EINVOICE_MAX_BYTES + MULTIPART_OVERHEAD_BYTES) {
        return inboxJson({ error: "too_large", message: "Der Upload ist zu groß (maximal 10 MB pro Anfrage)." }, 413);
    }
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
        return inboxJson({ error: "bad_request", message: "Bitte Dateien hochladen." }, 400);
    }

    let files: File[];
    try {
        const form = await request.formData();
        files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
    } catch {
        return inboxJson({ error: "bad_request", message: "Der Upload konnte nicht gelesen werden." }, 400);
    }
    if (files.length === 0) return inboxJson({ error: "bad_request", message: "Bitte Dateien hochladen." }, 400);
    if (files.length > INBOX_MAX_FILES_PER_UPLOAD) {
        return inboxJson({ error: "too_many", message: `Höchstens ${INBOX_MAX_FILES_PER_UPLOAD} Dateien pro Upload.` }, 413);
    }

    const url = validatorUrl();
    const send = url ? sidecarFetch(url) : null;
    const results = [];
    for (const file of files) {
        const fileName = file.name.slice(0, 200);
        try {
            if (file.size > EINVOICE_MAX_BYTES) {
                throw new EInvoiceIntakeError("too_large", "Die Datei ist zu groß (maximal 10 MB).", 413);
            }
            const bytes = new Uint8Array(await file.arrayBuffer());
            const { item, alreadyArchived } = await archiveIncomingFile(context.backend, context.userId, {
                bytes,
                fileName,
                source: "upload",
                send,
            });
            results.push({ fileName, ok: true, alreadyArchived, item });
        } catch (error) {
            if (error instanceof EInvoiceIntakeError || error instanceof InboxError) {
                results.push({ fileName, ok: false, error: error.code, message: error.message });
            } else if (files.length === 1) {
                return inboxErrorResponse(error);
            } else {
                console.error("Inbox upload failed:", error instanceof Error ? error.name : "unknown");
                results.push({ fileName, ok: false, error: "failed", message: "Die Datei konnte nicht archiviert werden." });
            }
        }
    }
    return inboxJson({ results }, results.some((result) => result.ok) ? 200 : 422);
}
