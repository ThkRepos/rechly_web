import { createHash } from "node:crypto";
import { extractXmlFromPdf } from "@/lib/eInvoiceParser";
import {
    checkInvoiceXml,
    checkUpload,
    detectFormat,
    hasDtd,
    EInvoiceIntakeError,
    type EInvoiceFormat,
} from "@/lib/einvoice/intake";
import {
    overallStatus,
    parseKositReport,
    parseMustangReport,
    type MustangReport,
    type ValidationStatus,
    type ValidatorResult,
} from "@/lib/einvoice/validationReport";

/**
 * Validation of an e-invoice with the KoSIT validator and Mustang, both
 * running in the validator sidecar (services/validator). The file is held
 * in memory only; nothing is written here.
 *
 * EINVOICE_VALIDATOR_URL  base URL of the sidecar, e.g. http://validator:8080
 */

export interface EInvoiceValidation {
    status: ValidationStatus;
    file: { kind: "pdf" | "xml"; sizeBytes: number; sha256: string };
    /** Null when a PDF has no readable embedded invoice XML. */
    format: EInvoiceFormat | null;
    /** False for plain PDFs without embedded invoice data. */
    hasInvoiceData: boolean;
    kosit: ValidatorResult;
    mustang: MustangReport;
    checkedAt: string;
}

export type SidecarFetch = (path: "/kosit" | "/mustang", body: Uint8Array) => Promise<{ ok: boolean; text: string }>;

const UNAVAILABLE: ValidatorResult = { available: false, applicable: true, status: "unchecked", findings: [] };

export function validatorUrl(env: Record<string, string | undefined> = process.env): string | null {
    const url = env.EINVOICE_VALIDATOR_URL?.trim().replace(/\/+$/, "");
    return url && /^https?:\/\//.test(url) ? url : null;
}

/** Default transport: plain HTTP to the sidecar, with a timeout. */
export function sidecarFetch(baseUrl: string, timeoutMs = 60_000): SidecarFetch {
    return async (path, body) => {
        const response = await fetch(`${baseUrl}${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: Buffer.from(body),
            signal: AbortSignal.timeout(timeoutMs),
            cache: "no-store",
        });
        return { ok: response.ok, text: await response.text() };
    };
}

async function run<T extends ValidatorResult>(call: () => Promise<{ ok: boolean; text: string }>, parse: (xml: string) => T): Promise<T | ValidatorResult> {
    try {
        const response = await call();
        if (!response.ok) return UNAVAILABLE;
        return parse(response.text);
    } catch {
        // Outage, timeout or an unreadable report: the result is "not checked".
        return UNAVAILABLE;
    }
}

/**
 * Check type and size, refuse DTDs, then run both validators. Throws
 * EInvoiceIntakeError for files that must not be processed. A sidecar
 * that is down gives status "unchecked" instead of an error.
 */
export async function validateEInvoice(bytes: Uint8Array, send: SidecarFetch | null): Promise<EInvoiceValidation> {
    const kind = checkUpload(bytes);
    const file = { kind, sizeBytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };

    let format: EInvoiceFormat | null = null;
    let xmlBytes: Uint8Array | null = null;
    if (kind === "xml") {
        format = detectFormat(checkInvoiceXml(bytes));
        xmlBytes = bytes;
    } else {
        const embedded = extractXmlFromPdf(Buffer.from(bytes));
        if (embedded) {
            if (hasDtd(embedded)) {
                throw new EInvoiceIntakeError("dtd_not_allowed", "Die eingebettete XML-Datei enthält eine DOCTYPE- oder ENTITY-Deklaration und wird aus Sicherheitsgründen nicht verarbeitet.", 422);
            }
            const embeddedBytes = new TextEncoder().encode(embedded);
            try {
                format = detectFormat(checkInvoiceXml(embeddedBytes));
                xmlBytes = embeddedBytes;
            } catch {
                format = null;
            }
        }
    }

    const notApplicable = (detail: string): ValidatorResult => ({ available: true, applicable: false, status: "unchecked", detail, findings: [] });
    const [kosit, mustang] = await Promise.all([
        !send
            ? Promise.resolve(UNAVAILABLE)
            : !xmlBytes
              ? Promise.resolve(notApplicable("Keine eingebettete Rechnungs-XML gefunden."))
              : format?.profile !== "xrechnung"
                ? Promise.resolve(notApplicable("Das Dokument ist keine XRechnung. Die KoSIT-Prüfung gilt nur für XRechnung."))
                : run(() => send("/kosit", xmlBytes!), parseKositReport),
        !send ? Promise.resolve(UNAVAILABLE) : run(() => send("/mustang", bytes), parseMustangReport),
    ]);

    return {
        status: overallStatus([kosit, mustang]),
        file,
        format,
        hasInvoiceData: xmlBytes !== null,
        kosit,
        mustang: mustang as MustangReport,
        checkedAt: new Date().toISOString(),
    };
}
