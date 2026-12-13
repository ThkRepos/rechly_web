import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";

// DELETE /api/invoice-templates/[id] — delete own template
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if (!isAppwriteId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    let account;
    try {
        const sessionClient = await createSessionClient();
        account = sessionClient.account;
    } catch {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    try {
        const { databases } = await createAdminClient();
        const user = await account.get();
        if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
        const doc = await databases.getDocument(DATABASE_ID, COLLECTIONS.INVOICE_TEMPLATES, id);
        if (doc.userId !== user.$id) return NextResponse.json({ error: "Not found" }, { status: 404 });
        await databases.deleteDocument(DATABASE_ID, COLLECTIONS.INVOICE_TEMPLATES, id);
        return NextResponse.json({ deleted: true });
    } catch (error) {
        if ((error as { code?: number }).code === 404) return NextResponse.json({ error: "Not found" }, { status: 404 });
        console.error("Error deleting invoice template:", error);
        return NextResponse.json({ error: "Template konnte nicht gelöscht werden." }, { status: 500 });
    }
}
