import { exportInboxZip } from "@/lib/server/inbox";
import { inboxContext, inboxErrorResponse, inboxJson } from "@/lib/server/inboxHttp";
import { rateLimit } from "@/lib/server/security";
import { berlinToday } from "@/lib/server/smallBusinessMonitor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/inbox/export?status=&validation=&type=&q=&from=&to= — ZIP of the originals plus index.csv. */
export async function GET(request: Request) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    const limit = rateLimit(`inbox-export:${context.userId}`, 10, 10 * 60_000);
    if (!limit.ok) {
        return inboxJson({ error: "rate_limited", message: "Zu viele Exporte in kurzer Zeit." }, 429, {
            "Retry-After": String(limit.retryAfterSec ?? 60),
        });
    }
    try {
        const params = new URL(request.url).searchParams;
        const pick = (name: string) => params.get(name)?.slice(0, 200) || undefined;
        const { zip } = await exportInboxZip(context.backend, context.userId, {
            status: pick("status"),
            validation: pick("validation"),
            type: pick("type"),
            q: pick("q"),
            from: pick("from"),
            to: pick("to"),
        });
        return new Response(Buffer.from(zip), {
            status: 200,
            headers: {
                "Content-Type": "application/zip",
                "Content-Length": String(zip.length),
                "Content-Disposition": `attachment; filename="rechly-rechnungseingang-${berlinToday()}.zip"`,
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        return inboxErrorResponse(error);
    }
}
