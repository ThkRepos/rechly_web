import { NextResponse, type NextRequest } from "next/server";
import { getLoggedInUser } from "@/lib/appwrite-server";

/**
 * GET /api/auth/user
 * Returns the current logged-in user from SSR session cookie.
 * With `?optional=1` a missing session answers 200 with `null` instead of
 * 401, so the session check on public pages leaves no error in the console.
 */
export async function GET(request: NextRequest) {
    try {
        const user = await getLoggedInUser();

        if (!user) {
            if (request.nextUrl.searchParams.get("optional") === "1") {
                return NextResponse.json(null);
            }
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        return NextResponse.json(user);
    } catch (error) {
        console.error("Error getting user:", error);
        return NextResponse.json(
            { error: "Failed to get user" },
            { status: 500 }
        );
    }
}
