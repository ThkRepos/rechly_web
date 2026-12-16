import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { Query } from "node-appwrite";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";
import { createDunningNotice, DunningError, mapNotice } from "@/lib/server/dunningWrite";

/**
 * Mahnwesen: dunning notices for one invoice.
 * Level 1 = Zahlungserinnerung, 2 = 1. Mahnung, 3 = 2. Mahnung.
 */


export async function GET(
    _req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        if (!isAppwriteId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
        let account;
        try {
            ({ account } = await createSessionClient());
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }
        const user = await account.get();
        const { databases } = await createAdminClient();

        const res = await databases.listDocuments(
            DATABASE_ID,
            COLLECTIONS.DUNNING_NOTICES,
            [
                Query.equal("userId", user.$id),
                Query.equal("invoiceId", id),
                Query.orderAsc("level"),
                Query.limit(100),
            ]
        );
        return NextResponse.json(res.documents.map(mapNotice));
    } catch (error) {
        console.error("Error listing dunning notices:", error);
        return NextResponse.json(
            { error: "Failed to list dunning notices" },
            { status: 500 }
        );
    }
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        if (!isAppwriteId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
        let account;
        try {
            ({ account } = await createSessionClient());
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }
        const user = await account.get();
        const { databases } = await createAdminClient();
        const body = await request.json();

        try {
            return NextResponse.json(await createDunningNotice(databases, user.$id, id, body));
        } catch (writeError) {
            if (writeError instanceof DunningError) {
                const error = writeError.status === 404 ? "Not found" : writeError.message;
                return NextResponse.json({ error }, { status: writeError.status });
            }
            throw writeError;
        }
    } catch (error) {
        console.error("Error creating dunning notice:", error);
        return NextResponse.json(
            { error: "Failed to create dunning notice" },
            { status: 500 }
        );
    }
}
