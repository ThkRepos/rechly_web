import { createExpenseFromInbox } from "@/lib/server/inbox";
import { inboxContext, inboxErrorResponse, inboxJson } from "@/lib/server/inboxHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Als Ausgabe übernehmen": creates one linked, pre-filled expense. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    try {
        return inboxJson(await createExpenseFromInbox(context.backend.databases, context.userId, (await params).id), 201);
    } catch (error) {
        return inboxErrorResponse(error);
    }
}
