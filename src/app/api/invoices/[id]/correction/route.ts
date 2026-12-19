import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { createSessionClient, createAdminClient } from "@/lib/appwrite-server";
import { CorrectionError, createCorrectionRecord } from "@/lib/server/invoiceCorrection";
import { IdempotencyKeyError, readIdempotencyKey } from "@/lib/server/idempotency";

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    if (!isAppwriteId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    try {
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 },
            );
        }

        const { databases } = await createAdminClient();
        const user = await account.get();
        const idempotencyKey = readIdempotencyKey(request);
        const body = await request.json();
        const type: "credit_note" | "correction" = body.type;

        if (type !== "credit_note" && type !== "correction") {
            return NextResponse.json(
                { error: "Invalid correction type" },
                { status: 400 },
            );
        }

        try {
            const created = await createCorrectionRecord(databases, user.$id, id, type, { idempotencyKey });
            return NextResponse.json({ invoiceId: created.invoiceId });
        } catch (writeError) {
            if (writeError instanceof CorrectionError) {
                return NextResponse.json({ error: "Not found" }, { status: writeError.status });
            }
            throw writeError;
        }
    } catch (error) {
        if (error instanceof IdempotencyKeyError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error("Error creating correction:", error);
        return NextResponse.json(
            { error: "Failed to create correction" },
            { status: 500 },
        );
    }
}
