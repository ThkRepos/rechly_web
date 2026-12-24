import { NextRequest, NextResponse } from "next/server";
import { SEAL_ID } from "@/lib/gtb/protocol";
import { describeGtbAccess, ensureGtbKey, saveGtbSeal } from "@/lib/server/gtbAccess";
import { withGtbUser } from "@/lib/server/gtbHttp";

/** Seal ID and public key of the own company. The private key is never returned. */
export function GET() {
    return withGtbUser(({ userId, admin }) => describeGtbAccess(admin.databases, userId));
}

/** Creates the key pair, once. */
export function POST() {
    return withGtbUser(({ userId, admin }) => ensureGtbKey(admin.databases, userId));
}

export function PUT(request: NextRequest) {
    return withGtbUser(async ({ userId, admin }) => {
        const body = (await request.json().catch(() => null)) as { sealId?: unknown } | null;
        const sealId = typeof body?.sealId === "string" ? body.sealId.trim().toUpperCase() : "";
        if (!SEAL_ID.test(sealId)) return NextResponse.json({ error: "invalid_seal" }, { status: 400 });
        await ensureGtbKey(admin.databases, userId);
        return saveGtbSeal(admin.databases, userId, sealId);
    });
}
