import { NextRequest, NextResponse } from "next/server";
import { proveGtbKey } from "@/lib/server/gtbAccess";
import { withGtbUser } from "@/lib/server/gtbHttp";

/** Proves to the GTB seal register that this company holds the private key. */
export function POST(request: NextRequest) {
    return withGtbUser(async ({ userId, admin }) => {
        const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
        const result = typeof body?.text === "string" ? await proveGtbKey(admin.databases, userId, body.text.trim()) : null;
        return result ?? NextResponse.json({ error: "invalid_challenge" }, { status: 400 });
    });
}
