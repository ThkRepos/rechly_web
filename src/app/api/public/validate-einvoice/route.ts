import { handleValidateEInvoice, validateDepsFor } from "@/lib/server/einvoiceValidateHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    return handleValidateEInvoice(request, validateDepsFor(request));
}
