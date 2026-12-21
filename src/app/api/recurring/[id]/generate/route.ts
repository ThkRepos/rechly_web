import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { createSessionClient, createAdminClient } from "@/lib/appwrite-server";
import { IdempotencyKeyError, readIdempotencyKey } from "@/lib/server/idempotency";
import { generateFromRecurring } from "@/lib/server/recurringWrite";

/**
 * Makes the next invoice of a recurring invoice as a draft. With an
 * Idempotency-Key a repeated request returns the invoice of the first attempt
 * instead of making a second one (see recurringWrite.ts).
 */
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
        const made = await generateFromRecurring(databases, user.$id, id, { idempotencyKey });
        if (!made) return NextResponse.json({ error: "Not found" }, { status: 404 });
        return NextResponse.json({ invoiceId: made.invoiceId });
    } catch (error) {
        if (error instanceof IdempotencyKeyError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error(
            "Error generating invoice from recurring template:",
            error,
        );
        return NextResponse.json(
            { error: "Failed to generate invoice" },
            { status: 500 },
        );
    }
}
