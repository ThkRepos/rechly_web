import type { NextRequest } from "next/server";
import { buildAttachmentDisposition } from "@/lib/eRechnung/disposition";
import { deliveredGtbInvoice } from "@/lib/server/gtbDelivery";
import { withGtbDelivery } from "@/lib/server/gtbHttp";

/** The delivered PDF with its signature. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return withGtbDelivery(async (backend, userId) => {
        const { number, pdf } = await deliveredGtbInvoice(backend, userId, id);
        return new Response(new Uint8Array(pdf), {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": buildAttachmentDisposition("gtb", number, "pdf"),
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, no-store",
            },
        });
    });
}
