import { NextResponse, type NextRequest } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { businessContext, authFail } from "../../../_lib";
import { TermineError } from "@/lib/termine/store";
import { createDraftFromAppointment } from "@/lib/termine/invoices";

function fail(error: unknown) {
    const auth = authFail(error);
    if (auth) return auth;
    if (error instanceof TermineError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Rechnungsentwurf konnte nicht erstellt werden." }, { status: 500 });
}

/** Convert a COMPLETED appointment into a draft invoice (idempotent). */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        if (!isAppwriteId(id)) throw new TermineError("Datensatz nicht gefunden.", 404);
        const { store } = await businessContext();
        const out = await createDraftFromAppointment(store, id);
        return NextResponse.json(out, { status: out.existed ? 200 : 201 });
    } catch (error) {
        return fail(error);
    }
}
