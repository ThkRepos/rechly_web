import { NextRequest, NextResponse } from "next/server";
import { AppwriteException } from "node-appwrite";
import { createAdminClient, DATABASE_ID } from "@/lib/appwrite-server";
import { getSiteUrl } from "@/lib/env";
import { getFileSigningSecret } from "@/lib/mcp/fileLinks";
import { verifyWaitlistToken, waitlistDocumentId, WAITLIST_COLLECTION } from "@/lib/server/waitlist";

/** GET /api/waitlist/confirm?token=... Step 2 of the double opt-in: stores the confirmed address. */
export async function GET(request: NextRequest) {
    const done = (state: string) => NextResponse.redirect(`${getSiteUrl()}/register?waitlist=${state}`);
    const secret = getFileSigningSecret();
    const email = secret ? verifyWaitlistToken(secret, "confirm", request.nextUrl.searchParams.get("token")) : null;
    if (!email) return done("invalid");
    try {
        const { databases } = await createAdminClient();
        await databases.createDocument(DATABASE_ID, WAITLIST_COLLECTION, waitlistDocumentId(email), {
            email,
            confirmedAt: new Date().toISOString(),
        });
    } catch (error) {
        // 409: already on the list. Anything else is a real failure.
        if (!(error instanceof AppwriteException && error.code === 409)) {
            console.error("Waitlist confirm failed:", error instanceof Error ? error.message : "unknown");
            return done("error");
        }
    }
    return done("confirmed");
}
