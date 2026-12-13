import { sidecarFetch, validatorUrl } from "@/lib/server/einvoiceValidator";
import { revalidateInboxItem } from "@/lib/server/inbox";
import { inboxContext, inboxErrorResponse, inboxJson } from "@/lib/server/inboxHttp";
import { rateLimit } from "@/lib/server/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Run the validators again on the archived original. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    const limit = rateLimit(`inbox-validate:${context.userId}`, 60, 10 * 60_000);
    if (!limit.ok) {
        return inboxJson({ error: "rate_limited", message: "Zu viele Prüfungen in kurzer Zeit." }, 429, {
            "Retry-After": String(limit.retryAfterSec ?? 60),
        });
    }
    try {
        const url = validatorUrl();
        const item = await revalidateInboxItem(context.backend, context.userId, (await params).id, url ? sidecarFetch(url) : null);
        return inboxJson({ item });
    } catch (error) {
        return inboxErrorResponse(error);
    }
}
