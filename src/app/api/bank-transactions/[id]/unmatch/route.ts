import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { createSessionClient, createAdminClient } from "@/lib/appwrite-server";
import { unmatchTransaction } from "@/lib/server/bankUnmatch";

/** Takes back an assignment: the line is open again, see bankUnmatch.ts. */
export async function POST(
    _request: NextRequest,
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
        const result = await unmatchTransaction(databases, user.$id, id);
        if (result === "notFound") return NextResponse.json({ error: "Not found" }, { status: 404 });
        if (result === "notMatched") return NextResponse.json({ error: "Diese Buchung ist keiner Rechnung zugeordnet." }, { status: 409 });
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Unmatch error:", error);
        return NextResponse.json(
            { error: "Failed to unmatch transaction" },
            { status: 500 },
        );
    }
}
