import { NextResponse } from "next/server";
import { type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { isCollectionNotFound } from "@/lib/appwrite-errors";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { getStats, listClients, listExpenses, listInvoices, listOffers } from "@/lib/mcp/queries";
import {
    AdvisorError,
    acceptInvitation,
    listClientsOfAdvisor,
    ownerLabel,
    readOnlyBackend,
    requireAdvisorAccess,
    type AdvisorDeps,
    type AdvisorDirectory,
    type ReadOnlyDatabases,
    type ReadOnlyStorage,
} from "@/lib/server/advisorAccess";
import { PackageError, buildAdvisorPackage, loadReceipt, parsePackageRange, type PackageBackend } from "@/lib/server/advisorPackage";
import { InboxError, downloadOriginal, listInbox } from "@/lib/server/inbox";
import { InvoicePdfError, generateInvoicePdf } from "@/lib/server/invoicePdf";
import { rateLimit } from "@/lib/server/security";
import { loadSmallBusinessReport } from "@/lib/server/smallBusinessMonitor";
import { loadTaxReport, parseTaxReportPart } from "@/lib/server/taxReportData";

/**
 * Request handlers of the read-only adviser role and of the
 * Steuerberater-Paket. They take the caller's identity and the data access
 * as arguments (the routes build them from the session), so the access
 * rules can be tested without HTTP.
 *
 * Every adviser handler calls requireAdvisorAccess() before it touches the
 * owner's data, and reads through readOnlyBackend().
 */

export const advisorJson = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", ...headers } });

export function advisorErrorResponse(error: unknown): Response {
    if (error instanceof AdvisorError || error instanceof PackageError || error instanceof InboxError) {
        return advisorJson({ error: error.code, message: error.message }, error.status);
    }
    if (error instanceof InvoicePdfError) {
        return advisorJson(
            { error: error.status === 404 ? "not_found" : "invoice_incomplete", message: error.status === 404 ? "Nicht gefunden." : "Die Rechnung ist unvollständig und kann nicht als PDF erzeugt werden." },
            error.status === 404 ? 404 : 422,
        );
    }
    // Do not log the error object: it could carry document content.
    console.error("Adviser request failed:", error instanceof Error ? error.name : "unknown");
    return advisorJson({ error: "failed", message: "Die Anfrage ist fehlgeschlagen." }, 500);
}

const limited = (key: string, max: number, windowMs: number): Response | null => {
    const limit = rateLimit(key, max, windowMs);
    return limit.ok
        ? null
        : advisorJson({ error: "rate_limited", message: "Zu viele Anfragen in kurzer Zeit. Bitte später erneut versuchen." }, 429, {
              "Retry-After": String(limit.retryAfterSec ?? 60),
          });
};

export interface AdvisorReadDeps {
    /** The signed-in user. Never taken from the request. */
    advisorUserId: string;
    databases: ReadOnlyDatabases;
    storage: ReadOnlyStorage;
    directory: Pick<AdvisorDirectory, "listTeamMemberships" | "listUserMemberships">;
    now: Date;
    inboxEnabled: boolean;
}

const attachment = (bytes: Uint8Array, fileName: string, contentType: string, extra: Record<string, string> = {}) => {
    const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
    return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
            "Content-Type": contentType,
            "Content-Length": String(bytes.length),
            "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
            ...extra,
        },
    });
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (value: string | null) => (value && DAY.test(value) ? value : undefined);

async function packageResponse(backend: PackageBackend, userId: string, url: string, now: Date, inboxEnabled: boolean): Promise<Response> {
    const params = new URL(url).searchParams;
    const range = parsePackageRange(params.get("from"), params.get("to"));
    const result = await buildAdvisorPackage(backend, userId, range, { now, includeInbox: inboxEnabled });
    return attachment(result.zip, result.fileName, "application/zip", { "X-Package-Notes": String(result.counts.notes) });
}

/** GET /api/reports/advisor-package?from&to — the owner's own package. */
export async function handleOwnerPackage(url: string, deps: { userId: string; databases: ReadOnlyDatabases; storage: ReadOnlyStorage; now: Date; inboxEnabled: boolean }): Promise<Response> {
    const blocked = limited(`advisor-package:${deps.userId}`, 6, 10 * 60_000);
    if (blocked) return blocked;
    try {
        return await packageResponse(readOnlyBackend(deps), deps.userId, url, deps.now, deps.inboxEnabled);
    } catch (error) {
        return advisorErrorResponse(error);
    }
}

/** GET /api/advisor/clients — the accounts the signed-in user may read. */
export async function handleAdvisorClients(deps: AdvisorReadDeps): Promise<Response> {
    try {
        return advisorJson({ clients: await listClientsOfAdvisor(deps, deps.advisorUserId, deps.now) });
    } catch (error) {
        return advisorErrorResponse(error);
    }
}

const DATA_TYPES = ["overview", "invoices", "offers", "expenses", "inbox", "clients", "reports"] as const;
type DataType = (typeof DATA_TYPES)[number];
const ROW_LIMIT = 500;

/** GET /api/advisor/[ownerId]/data?type=…&from=&to=&year=&part= */
export async function handleAdvisorData(url: string, ownerId: string, deps: AdvisorReadDeps): Promise<Response> {
    const blocked = limited(`advisor-data:${deps.advisorUserId}`, 120, 60_000);
    if (blocked) return blocked;
    try {
        await requireAdvisorAccess(deps, deps.advisorUserId, ownerId, deps.now);
        const { databases } = readOnlyBackend(deps);
        const params = new URL(url).searchParams;
        const type = params.get("type") as DataType;
        if (!DATA_TYPES.includes(type)) return advisorJson({ error: "invalid_type", message: "Unbekannte Ansicht." }, 400);
        const period = { from: day(params.get("from")), to: day(params.get("to")), limit: ROW_LIMIT, maxLimit: ROW_LIMIT };

        switch (type) {
            case "overview":
                return advisorJson({ owner: { id: ownerId, name: await ownerLabel(databases, ownerId) }, stats: await getStats(databases, ownerId) });
            case "invoices":
                return advisorJson({ rows: await listInvoices(databases, ownerId, period), limit: ROW_LIMIT });
            case "offers":
                return advisorJson({ rows: await listOffers(databases, ownerId, period), limit: ROW_LIMIT });
            case "expenses":
                return advisorJson({ rows: await listExpenses(databases, ownerId, period), limit: ROW_LIMIT });
            case "clients":
                return advisorJson({ rows: await listClients(databases, ownerId, { limit: 1000, maxLimit: 1000 }), limit: 1000 });
            case "inbox": {
                if (!deps.inboxEnabled) return advisorJson({ rows: [], enabled: false });
                try {
                    return advisorJson({ rows: await listInbox(databases, ownerId, { from: period.from, to: period.to }), enabled: true });
                } catch (error) {
                    if (isCollectionNotFound(error)) return advisorJson({ rows: [], enabled: false });
                    throw error;
                }
            }
            case "reports": {
                const year = Math.min(2100, Math.max(2000, Number(params.get("year")) || deps.now.getUTCFullYear()));
                const part = parseTaxReportPart(params.get("part"), `Q${Math.floor(deps.now.getUTCMonth() / 3) + 1}`);
                return advisorJson({
                    year,
                    part,
                    tax: await loadTaxReport(databases, ownerId, year, part),
                    smallBusiness: await loadSmallBusinessReport(databases, ownerId),
                });
            }
        }
    } catch (error) {
        return advisorErrorResponse(error);
    }
}

/** GET /api/advisor/[ownerId]/file?kind=invoice|inbox|receipt&id=… — one document as a download. */
export async function handleAdvisorFile(url: string, ownerId: string, deps: AdvisorReadDeps): Promise<Response> {
    const blocked = limited(`advisor-file:${deps.advisorUserId}`, 60, 60_000);
    if (blocked) return blocked;
    try {
        await requireAdvisorAccess(deps, deps.advisorUserId, ownerId, deps.now);
        const backend = readOnlyBackend(deps);
        const params = new URL(url).searchParams;
        const id = params.get("id") ?? "";
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(id)) throw new AdvisorError("not_found", "Nicht gefunden.", 404);

        switch (params.get("kind")) {
            case "invoice": {
                const { buffer, invoiceNumber } = await generateInvoicePdf(backend.databases, ownerId, id);
                return attachment(new Uint8Array(buffer), `Rechnung-${invoiceNumber}.pdf`, "application/pdf");
            }
            case "inbox": {
                if (!deps.inboxEnabled) throw new AdvisorError("not_found", "Nicht gefunden.", 404);
                const { item, bytes } = await downloadOriginal(backend, ownerId, id);
                return attachment(bytes, item.fileName, item.mimeType, { "X-Content-SHA256": item.sha256 });
            }
            case "receipt": {
                const expense = await ownedExpense(backend.databases, ownerId, id);
                const receipt = await loadReceipt(backend, ownerId, expense);
                return attachment(receipt.bytes, `Beleg-${String(expense.date ?? "")}-${id.slice(-8)}.${receipt.extension}`, receipt.mimeType);
            }
            default:
                return advisorJson({ error: "invalid_kind", message: "Unbekannte Dokumentart." }, 400);
        }
    } catch (error) {
        return advisorErrorResponse(error);
    }
}

async function ownedExpense(databases: Pick<Databases, "getDocument">, ownerId: string, id: string): Promise<Record<string, unknown>> {
    if (!isAppwriteId(id)) throw new AdvisorError("not_found", "Nicht gefunden.", 404);
    let doc;
    try {
        doc = await databases.getDocument(DATABASE_ID, COLLECTIONS.EXPENSES, id);
    } catch {
        throw new AdvisorError("not_found", "Nicht gefunden.", 404);
    }
    if (doc.userId !== ownerId) throw new AdvisorError("not_found", "Nicht gefunden.", 404);
    return doc as unknown as Record<string, unknown>;
}

/** GET /api/advisor/[ownerId]/package?from&to — the same package the owner can build. */
export async function handleAdvisorPackage(url: string, ownerId: string, deps: AdvisorReadDeps): Promise<Response> {
    const blocked = limited(`advisor-package:${deps.advisorUserId}`, 6, 10 * 60_000);
    if (blocked) return blocked;
    try {
        await requireAdvisorAccess(deps, deps.advisorUserId, ownerId, deps.now);
        return await packageResponse(readOnlyBackend(deps), ownerId, url, deps.now, deps.inboxEnabled);
    } catch (error) {
        return advisorErrorResponse(error);
    }
}

export interface AcceptDeps extends AdvisorDeps {
    now: Date;
    /** The user of the current session, if any. */
    currentUserId: string | null;
    /** Start a session for the invited user. Only called after the secret was verified in this request. */
    signIn: (userId: string) => Promise<void>;
}

/** POST /api/advisor/accept — accept the invitation from the e-mail link. */
export async function handleAdvisorAccept(body: unknown, ip: string, deps: AcceptDeps): Promise<Response> {
    const blocked = limited(`advisor-accept:${ip}`, 10, 10 * 60_000);
    if (blocked) return blocked;
    try {
        const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
        const result = await acceptInvitation(deps, { teamId: input.teamId, membershipId: input.membershipId, userId: input.userId, secret: input.secret }, deps.now);
        if (result.status === "already_accepted") return advisorJson({ status: "already_accepted", signedIn: false });
        let signedIn = deps.currentUserId === result.userId;
        if (!signedIn) {
            try {
                await deps.signIn(result.userId);
                signedIn = true;
            } catch {
                // The invitation is accepted either way; the person signs in the usual way.
                signedIn = false;
            }
        }
        return advisorJson({ status: "accepted", signedIn });
    } catch (error) {
        return advisorErrorResponse(error);
    }
}
