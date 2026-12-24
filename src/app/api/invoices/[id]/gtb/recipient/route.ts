import { NextRequest, NextResponse } from "next/server";
import { SEAL_ID } from "@/lib/gtb/protocol";
import { assignGtbRecipient } from "@/lib/server/gtbDelivery";
import { withGtbDelivery } from "@/lib/server/gtbHttp";

/** Assigns the client of this invoice to a company in GTB and returns its registered name. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return withGtbDelivery(async (backend, userId) => {
        const body = (await request.json().catch(() => null)) as { seal?: unknown; replace?: unknown } | null;
        const seal = typeof body?.seal === "string" ? body.seal.trim().toUpperCase() : "";
        if (!SEAL_ID.test(seal)) return NextResponse.json({ error: "invalid_seal" }, { status: 400 });
        return assignGtbRecipient(backend, userId, id, seal, body?.replace === true);
    });
}
