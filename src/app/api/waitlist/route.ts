import { NextRequest, NextResponse } from "next/server";
import { getSiteUrl } from "@/lib/env";
import { clientIp, rateLimit } from "@/lib/server/security";
import { getFileSigningSecret } from "@/lib/mcp/fileLinks";
import { resendSender } from "@/lib/termine/notify";
import {
    CONFIRM_TTL_MS,
    normalizeWaitlistEmail,
    signWaitlistToken,
    waitlistConfirmationEmail,
} from "@/lib/server/waitlist";

/**
 * POST /api/waitlist { email, consent: true }
 * Step 1 of the double opt-in: sends a confirmation e-mail. Nothing is stored
 * until the link in it is opened (/api/waitlist/confirm). The answer is the
 * same for every valid address, so it cannot be used to find out who is on the list.
 */
export async function POST(request: NextRequest) {
    const ip = rateLimit(`waitlist:ip:${clientIp(request)}`, 5, 60_000);
    if (!ip.ok) {
        return NextResponse.json({ error: "Zu viele Versuche. Bitte eine Minute warten." }, { status: 429, headers: { "Retry-After": String(ip.retryAfterSec ?? 60) } });
    }

    let body: { email?: unknown; consent?: unknown };
    try {
        body = (await request.json()) as typeof body;
    } catch {
        return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
    }
    const email = normalizeWaitlistEmail(body.email);
    if (!email) return NextResponse.json({ error: "Bitte eine gültige E-Mail-Adresse angeben." }, { status: 400 });
    if (body.consent !== true) return NextResponse.json({ error: "Bitte stimme der Benachrichtigung zu." }, { status: 400 });

    // Nobody can fill a stranger's inbox with confirmation mails.
    const perAddress = rateLimit(`waitlist:email:${email}`, 2, 60 * 60_000);
    if (!perAddress.ok) return NextResponse.json({ ok: true });

    const secret = getFileSigningSecret();
    if (!secret) return NextResponse.json({ error: "Die Anmeldung ist gerade nicht möglich." }, { status: 503 });

    const token = signWaitlistToken(secret, "confirm", email, Date.now() + CONFIRM_TTL_MS);
    const link = `${getSiteUrl()}/api/waitlist/confirm?token=${encodeURIComponent(token)}`;
    try {
        await resendSender(process.env.RESEND_API_KEY, process.env.RESEND_FROM_EMAIL || "Rechly <no-reply@rechly.de>").send(
            waitlistConfirmationEmail(email, link),
        );
    } catch (error) {
        console.error("Waitlist confirmation mail failed:", error instanceof Error ? error.message : "unknown");
        return NextResponse.json({ error: "Die E-Mail konnte nicht gesendet werden. Bitte später erneut versuchen." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
}
