import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { createSessionClient, createAdminClient } from "@/lib/appwrite-server";
import { convertOfferToInvoice, OfferWriteError } from "@/lib/server/offerWrite";

export async function POST(
    _req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        if (!isAppwriteId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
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

        try {
            const { invoiceId } = await convertOfferToInvoice(databases, user.$id, id);
            return NextResponse.json({ invoiceId });
        } catch (writeError) {
            if (writeError instanceof OfferWriteError) {
                return NextResponse.json({ error: "Not found" }, { status: writeError.status });
            }
            throw writeError;
        }
    } catch (error) {
        console.error("Error converting offer:", error);
        return NextResponse.json(
            { error: "Failed to convert offer" },
            { status: 500 },
        );
    }
}
