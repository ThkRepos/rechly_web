import { NextRequest, NextResponse } from "next/server";
import { Query } from "node-appwrite";
import { COLLECTIONS, createAdminClient, DATABASE_ID } from "@/lib/appwrite-server";
import { GtbError, gtbOrigin } from "@/lib/gtb/client";
import { companySite, type CompanySite } from "@/lib/gtb/sites";
import { loadGtbAccess } from "@/lib/server/gtbAccess";
import { GtbSignIn, openTicket, sealTicket, SESSION_SECONDS, SIGN_IN_COOKIE, SIGN_IN_SECONDS } from "@/lib/server/gtbSignIn";
import { clientIp, rateLimit } from "@/lib/server/security";
import { setSessionCookieOn } from "@/lib/server/sessionStart";

type Admin = Awaited<ReturnType<typeof createAdminClient>>;
type Context = { site: CompanySite; admin: Admin; gtb: GtbSignIn };

const json = (body: unknown, status = 200) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

const setTicket = (response: NextResponse, value: string) => response.cookies.set(SIGN_IN_COOKIE, value, {
    path: "/api/auth/gtb", httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production",
    maxAge: value ? SIGN_IN_SECONDS : 0,
});

/** Answers 404 on every address that does not belong to a company with a GTB seal. */
async function atCompany(request: NextRequest, run: (context: Context) => Promise<NextResponse>): Promise<NextResponse> {
    try {
        const site = companySite(request);
        const origin = site && gtbOrigin();
        if (!site || !origin) return json({ error: "not_enabled" }, 404);
        const admin = await createAdminClient();
        const access = await loadGtbAccess(admin.databases, site.userId);
        if (!access) return json({ error: "not_enabled" }, 404);
        return await run({ site, admin, gtb: new GtbSignIn(origin, access) });
    } catch (error) {
        if (error instanceof GtbError) return json({ error: `gtb_${error.code}` }, error.code === "unavailable" ? 503 : 502);
        // Neither the key nor the ticket may reach the log.
        console.error("GTB sign-in failed:", error instanceof Error ? error.name : "unknown");
        return json({ error: "internal" }, 500);
    }
}

/** Name of the company whose account opens here. */
export function GET(request: NextRequest) {
    return atCompany(request, async ({ site, admin }) => {
        const { documents } = await admin.databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
            Query.equal("userId", site.userId), Query.limit(1),
        ]);
        return json({ company: typeof documents[0]?.name === "string" ? documents[0].name : null });
    });
}

/** Starts a sign-in and returns its QR code. */
export function POST(request: NextRequest) {
    return atCompany(request, async ({ site, gtb }) => {
        const limit = rateLimit(`auth:gtb:${clientIp(request)}`, 10, 60_000);
        if (!limit.ok) return json({ error: "limited" }, 429);
        const opened = await gtb.open();
        const response = json({ state: "OPEN", qrPng: opened.qrPng, appLink: opened.appLink });
        setTicket(response, sealTicket(site, opened.request));
        return response;
    });
}

async function openAccount({ site, admin }: Context, response: NextResponse): Promise<void> {
    const session = await admin.users.createSession({ userId: site.userId });
    setSessionCookieOn(response, session.secret, SESSION_SECONDS);
}

const bodyOf = async (request: NextRequest): Promise<Record<string, unknown>> => {
    const body: unknown = await request.json().catch(() => null);
    return body && typeof body === "object" ? body as Record<string, unknown> : {};
};

/**
 * State of the sign-in this browser has started. The approval opens the account of the company. With a code the app has
 * come back to this phone. Without the ticket the code is worth nothing, so nobody approves for the browser of a stranger.
 */
export function PUT(request: NextRequest) {
    return atCompany(request, async (context) => {
        const { site, gtb } = context;
        const id = openTicket(site, request.cookies.get(SIGN_IN_COOKIE)?.value);
        if (!id) return json({ state: "EXPIRED" });
        const { code } = await bodyOf(request);
        // A code that was used already does no harm: the state decides.
        if (code !== undefined) await gtb.take("return", id, code);
        const state = await gtb.state(id);
        if (state === "OPEN" || state === "SCANNED" || state === "RETURN") return json({ state });
        const response = json({ state });
        if (state === "APPROVED") await openAccount(context, response);
        setTicket(response, "");
        return response;
    });
}

/** Ends a sign-in that began in the app. The page asks first, so a foreign link signs nobody in unnoticed. */
export function PATCH(request: NextRequest) {
    return atCompany(request, async (context) => {
        const limit = rateLimit(`auth:gtb:${clientIp(request)}`, 10, 60_000);
        if (!limit.ok) return json({ error: "limited" }, 429);
        const { request: id, code } = await bodyOf(request);
        if (!await context.gtb.take("enter", id, code) || await context.gtb.state(id as string) !== "APPROVED") return json({ state: "EXPIRED" });
        const response = json({ state: "APPROVED" });
        await openAccount(context, response);
        return response;
    });
}

export function DELETE(request: NextRequest) {
    return atCompany(request, async ({ site, gtb }) => {
        const id = openTicket(site, request.cookies.get(SIGN_IN_COOKIE)?.value);
        // Without an answer from GTB the request runs out there within minutes.
        if (id) await gtb.cancel(id).catch(() => undefined);
        const response = json({ state: "CANCELLED" });
        setTicket(response, "");
        return response;
    });
}
