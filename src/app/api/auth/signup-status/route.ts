import { NextResponse } from "next/server";
import { guestSignupBlocked, signupPauseMode } from "@/lib/server/signupPause";

/** GET /api/auth/signup-status: lets the sign-up screens show the pause notice. Public, no data. */
export const dynamic = "force-dynamic";

export function GET() {
    return NextResponse.json({ paused: signupPauseMode() !== "off", guestsPaused: guestSignupBlocked() }, { headers: { "Cache-Control": "no-store" } });
}
