import { NextResponse } from "next/server";
import type { Storage } from "node-appwrite";
import { createAdminClient, createSessionClient } from "@/lib/appwrite-server";
import { GtbClient, GtbError, gtbOrigin } from "@/lib/gtb/client";
import { loadGtbAccess } from "@/lib/server/gtbAccess";
import { GtbDeliveryError, type GtbDeliveryBackend } from "@/lib/server/gtbDelivery";
import { generateInvoicePdf, InvoicePdfError } from "@/lib/server/invoicePdf";

const json = (body: unknown, status = 200) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

const isMissingSchema = (error: unknown) =>
    ["collection_not_found", "table_not_found", "storage_bucket_not_found"].includes((error as { type?: string })?.type ?? "");

/** Signed-in user and server client. Answers 404 `not_enabled` when this instance has no GTB connection. */
export async function withGtbUser(
    run: (context: { userId: string; admin: Awaited<ReturnType<typeof createAdminClient>> }) => Promise<unknown>,
): Promise<Response> {
    if (!gtbOrigin()) return json({ error: "not_enabled" }, 404);
    let userId: string;
    try {
        userId = (await (await createSessionClient()).account.get()).$id;
    } catch {
        return json({ error: "Not authenticated" }, 401);
    }
    try {
        const result = await run({ userId, admin: await createAdminClient() });
        return result instanceof Response ? result : json(result);
    } catch (error) {
        if (error instanceof GtbDeliveryError) return json({ error: error.code }, error.status);
        if (error instanceof GtbError) return json({ error: `gtb_${error.code}` }, error.code === "unavailable" ? 503 : 502);
        if (error instanceof InvoicePdfError) {
            return json(error.errors ? { error: error.message, errors: error.errors } : { error: error.message }, error.status);
        }
        if (isMissingSchema(error)) return json({ error: "not_enabled" }, 404);
        // Neither the key nor the invoice may reach the log.
        console.error("GTB delivery failed:", error instanceof Error ? error.name : "unknown");
        return json({ error: "internal" }, 500);
    }
}

/** The same for a company whose GTB access is complete. */
export function withGtbDelivery(run: (backend: GtbDeliveryBackend, userId: string) => Promise<unknown>): Promise<Response> {
    return withGtbUser(async ({ userId, admin }) => {
        const access = await loadGtbAccess(admin.databases, userId);
        if (!access) return json({ error: "no_access" }, 409);
        const databases = admin.databases;
        return run({
            databases,
            storage: admin.storage as Storage,
            gtb: new GtbClient(gtbOrigin()!, access),
            renderPdf: (owner, invoiceId) => generateInvoicePdf(databases, owner, invoiceId),
        }, userId);
    });
}
