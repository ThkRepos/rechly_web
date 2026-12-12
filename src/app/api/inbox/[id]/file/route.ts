import { downloadOriginal } from "@/lib/server/inbox";
import { inboxContext, inboxErrorResponse } from "@/lib/server/inboxHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The original file, byte for byte. Always sent as a download, never rendered inline. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const context = await inboxContext();
    if (context instanceof Response) return context;
    try {
        const { item, bytes } = await downloadOriginal(context.backend, context.userId, (await params).id);
        const ascii = item.fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
        return new Response(Buffer.from(bytes), {
            status: 200,
            headers: {
                "Content-Type": item.mimeType,
                "Content-Length": String(bytes.length),
                "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(item.fileName)}`,
                "X-Content-Type-Options": "nosniff",
                "X-Content-SHA256": item.sha256,
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        return inboxErrorResponse(error);
    }
}
