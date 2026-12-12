import { deleteInboxItem, getInboxItem, updateInboxItem } from "@/lib/server/inbox";
import { inboxContext, inboxErrorResponse, inboxJson } from "@/lib/server/inboxHttp";
import { berlinToday } from "@/lib/server/smallBusinessMonitor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    try {
        return inboxJson({ item: await getInboxItem(context.backend.databases, context.userId, (await params).id) });
    } catch (error) {
        return inboxErrorResponse(error);
    }
}

/** PATCH { status?, note? } — the archived file and its metadata cannot be changed. */
export async function PATCH(request: Request, { params }: Params) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    try {
        const body = (await request.json().catch(() => null)) as { status?: unknown; note?: unknown } | null;
        if (!body || typeof body !== "object") return inboxJson({ error: "bad_request" }, 400);
        const item = await updateInboxItem(context.backend.databases, context.userId, (await params).id, {
            status: body.status,
            note: body.note,
        });
        return inboxJson({ item });
    } catch (error) {
        return inboxErrorResponse(error);
    }
}

/** DELETE is refused (409) until the retention period has ended. */
export async function DELETE(_request: Request, { params }: Params) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    try {
        await deleteInboxItem(context.backend, context.userId, (await params).id, berlinToday());
        return inboxJson({ ok: true });
    } catch (error) {
        return inboxErrorResponse(error);
    }
}
