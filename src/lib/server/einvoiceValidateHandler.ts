import { NextResponse } from "next/server";
import { EINVOICE_MAX_BYTES, EInvoiceIntakeError } from "@/lib/einvoice/intake";
import { clientIp, rateLimit } from "@/lib/server/security";
import { sidecarFetch, validateEInvoice, validatorUrl, type SidecarFetch } from "@/lib/server/einvoiceValidator";

/** Public validator limits: per IP address. */
export const VALIDATE_LIMITS = {
    perTenMinutes: 10,
    perDay: 60,
} as const;

/** Multipart framing adds a little to the file size. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export interface ValidateDeps {
    /** null = no sidecar configured. */
    send: SidecarFetch | null;
    ip: string;
}

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/**
 * POST /api/public/validate-einvoice (multipart, field "file").
 * No login. The file is validated in memory and not stored; nothing about
 * it is logged. Size, type and rate limits apply before any processing.
 */
export async function handleValidateEInvoice(request: Request, deps: ValidateDeps): Promise<Response> {
    for (const [name, max, windowMs] of [
        ["10m", VALIDATE_LIMITS.perTenMinutes, 10 * 60_000],
        ["1d", VALIDATE_LIMITS.perDay, 24 * 60 * 60_000],
    ] as const) {
        const limit = rateLimit(`validate-einvoice:${name}:${deps.ip}`, max, windowMs);
        if (!limit.ok) {
            return json(
                { error: "rate_limited", message: "Zu viele Prüfungen in kurzer Zeit. Bitte später erneut versuchen." },
                429,
                { "Retry-After": String(limit.retryAfterSec ?? 60) },
            );
        }
    }

    const declared = Number(request.headers.get("content-length") ?? 0);
    if (declared > EINVOICE_MAX_BYTES + MULTIPART_OVERHEAD_BYTES) {
        return json({ error: "too_large", message: "Die Datei ist zu groß (maximal 10 MB)." }, 413);
    }
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
        return json({ error: "bad_request", message: "Bitte eine Datei hochladen." }, 400);
    }

    let bytes: Uint8Array;
    try {
        const form = await request.formData();
        const file = form.get("file");
        if (!(file instanceof Blob)) return json({ error: "bad_request", message: "Bitte eine Datei hochladen." }, 400);
        if (file.size > EINVOICE_MAX_BYTES) return json({ error: "too_large", message: "Die Datei ist zu groß (maximal 10 MB)." }, 413);
        bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
        return json({ error: "bad_request", message: "Die Datei konnte nicht gelesen werden." }, 400);
    }

    try {
        // Type, DTD and format are checked here, so a file that must not be
        // processed gets its own answer even when no validator is set up.
        const result = await validateEInvoice(bytes, deps.send);
        if (!deps.send) {
            return json({ error: "validator_unavailable", message: "Der Prüfdienst ist auf diesem Server nicht eingerichtet." }, 503);
        }
        if (!result.kosit.available && !result.mustang.available) {
            return json({ error: "validator_unavailable", message: "Der Prüfdienst ist gerade nicht erreichbar. Bitte später erneut versuchen." }, 503);
        }
        return json(result, 200);
    } catch (error) {
        if (error instanceof EInvoiceIntakeError) return json({ error: error.code, message: error.message }, error.status);
        // Do not log the error object: it could carry file content.
        console.error("E-invoice validation failed");
        return json({ error: "validation_failed", message: "Die Prüfung ist fehlgeschlagen." }, 500);
    }
}

/** Dependencies for the real route. */
export function validateDepsFor(request: Request): ValidateDeps {
    const url = validatorUrl();
    return { send: url ? sidecarFetch(url) : null, ip: clientIp(request) };
}
