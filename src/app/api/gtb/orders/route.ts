import { type NextRequest, NextResponse } from "next/server";
import type { Storage } from "node-appwrite";
import { createAdminClient } from "@/lib/appwrite-server";
import { GtbClient, gtbOrigin } from "@/lib/gtb/client";
import { openShopRequest, SHOP_ORDER_MAX_BYTES, shopAccesses, ShopRequestError } from "@/lib/gtb/shopOrder";
import { siteUrlOf } from "@/lib/gtb/sites";
import { loadGtbAccess } from "@/lib/server/gtbAccess";
import { receiveShopOrder, ShopOrderError } from "@/lib/server/gtbShopOrders";
import { generateInvoicePdf } from "@/lib/server/invoicePdf";
import { InvoiceWriteError } from "@/lib/server/invoiceWrite";
import { rateLimit } from "@/lib/server/security";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Order from the shop of a company (docs/GTB.md). The signature of the shop replaces the session. */
export async function POST(request: NextRequest) {
    const origin = gtbOrigin();
    const shops = origin ? shopAccesses() : [];
    if (!origin || !shops.length) return json({ error: "not_enabled" }, 404);
    try {
        if (Number(request.headers.get("content-length") ?? 0) > SHOP_ORDER_MAX_BYTES) return json({ error: "invalid" }, 413);
        const { shop, order } = openShopRequest(await request.text(), new URL(siteUrlOf(request)).origin, shops);
        const limit = rateLimit(`gtb:orders:${shop.sealId}`, 300, 60_000);
        if (!limit.ok) return json({ error: "busy" }, 429);
        const admin = await createAdminClient();
        const access = await loadGtbAccess(admin.databases, shop.userId);
        // No invoice before its delivery is possible.
        if (!access) return json({ error: "no_access" }, 503);
        return json(await receiveShopOrder(admin.databases, {
            databases: admin.databases,
            storage: admin.storage as Storage,
            gtb: new GtbClient(origin, access),
            renderPdf: (owner, invoiceId) => generateInvoicePdf(admin.databases, owner, invoiceId),
        }, shop.userId, order));
    } catch (error) {
        if (error instanceof ShopRequestError) return json({ error: error.problem }, error.problem === "forbidden" ? 403 : 400);
        if (error instanceof ShopOrderError) return json({ error: error.code }, error.status);
        if (error instanceof InvoiceWriteError) return json({ error: "refused" }, 422);
        // Neither the buyer nor the order may reach the log.
        console.error("GTB shop order failed:", error instanceof Error ? error.name : "unknown");
        return json({ error: "internal" }, 500);
    }
}
