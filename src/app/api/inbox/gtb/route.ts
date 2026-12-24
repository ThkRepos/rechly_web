import { NextResponse } from "next/server";
import { isInboxEnabled } from "@/lib/features";
import { GtbClient, gtbOrigin } from "@/lib/gtb/client";
import { sidecarFetch, validatorUrl } from "@/lib/server/einvoiceValidator";
import { loadGtbAccess } from "@/lib/server/gtbAccess";
import { withGtbUser } from "@/lib/server/gtbHttp";
import { fetchGtbInvoices } from "@/lib/server/gtbInbox";
import { rateLimit } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fetches invoices that other companies delivered through GTB into the inbox. `after` continues the previous call. */
export function POST(request: Request) {
    return withGtbUser(async ({ userId, admin }) => {
        if (!isInboxEnabled()) return NextResponse.json({ error: "not_enabled" }, { status: 404 });
        const access = await loadGtbAccess(admin.databases, userId);
        if (!access) return NextResponse.json({ error: "no_access" }, { status: 409 });
        const limit = rateLimit(`inbox-gtb:${userId}`, 60, 10 * 60_000);
        if (!limit.ok) {
            return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 60) } });
        }
        const after = (await request.json().catch(() => null))?.after;
        const url = validatorUrl();
        const { databases, storage } = admin;
        return fetchGtbInvoices(new GtbClient(gtbOrigin()!, access), { databases, storage }, userId, url ? sidecarFetch(url) : null,
            typeof after === "string" ? after : null);
    });
}
