import { NextRequest, NextResponse } from "next/server";
import { AppwriteException } from "node-appwrite";
import { createAdminClient, DATABASE_ID } from "@/lib/appwrite-server";
import { getSiteUrl } from "@/lib/env";
import { getFileSigningSecret } from "@/lib/mcp/fileLinks";
import { verifyWaitlistToken, waitlistDocumentId, WAITLIST_COLLECTION } from "@/lib/server/waitlist";

/** GET /api/waitlist/unsubscribe?token=... Removes the address from the list. */
export async function GET(request: NextRequest) {
    const done = (state: string) => NextResponse.redirect(`${getSiteUrl()}/register?waitlist=${state}`);
    const secret = getFileSigningSecret();
    const email = secret ? verifyWaitlistToken(secret, "unsubscribe", request.nextUrl.searchParams.get("token")) : null;
    if (!email) return done("invalid");
    try {
        const { databases } = await createAdminClient();
        await databases.deleteDocument(DATABASE_ID, WAITLIST_COLLECTION, waitlistDocumentId(email));
    } catch (error) {
        if (!(error instanceof AppwriteException && error.code === 404)) {
            console.error("Waitlist unsubscribe failed:", error instanceof Error ? error.message : "unknown");
            return done("error");
        }
    }
    return done("removed");
}
