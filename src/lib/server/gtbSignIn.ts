import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { type GtbAccess, GtbError, gtbCall } from "@/lib/gtb/client";
import { gtbSignInOnly, type CompanySite } from "@/lib/gtb/sites";

/**
 * Sign-in without a password at the address of a company. GTB shows the request on the paired phone
 * of the person behind the company's seal, or of an employee this person has allowed to sign in, and reports the
 * approval. Everybody else is turned away by GTB.
 */

/** The answer of every other way to a session or a password, or null where they stay open. */
export function otherSignInClosed(): NextResponse | null {
    return gtbSignInOnly() ? NextResponse.json({ error: "This installation is opened with the GTB phone only" }, { status: 403 }) : null;
}

export const SIGN_IN_COOKIE = "rechly_gtb_sign_in";
/** 60 seconds to scan and three minutes to approve, plus some time to fetch the result. */
export const SIGN_IN_SECONDS = 300;
/** The phone promises one hour before the approval. */
export const SESSION_SECONDS = 3600;

/** RETURN: approved on this phone, but the browser has not brought the one-time code of the app yet. */
export type SignInState = "OPEN" | "SCANNED" | "RETURN" | "DECLINED" | "EXPIRED" | "CANCELLED";

/** Where the app returns on the same phone. */
const BACK = "/login";
const APP_LINK = /^gtb-lab:\/\/open\?code=[A-Za-z0-9%-]{1,200}$/;
const CODE = /^[A-Za-z0-9_-]{43}$/;

const REQUEST = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * The QR code shows the request ID to everybody who sees the screen. The browser that started the
 * sign-in therefore holds a sealed ticket, and the ID alone opens nothing.
 */
function mac(site: CompanySite, request: string, expires: number): string {
    const secret = process.env.GTB_ACCESS_ENCRYPTION_SECRET?.trim();
    if (!secret || secret.length < 32) throw new Error("GTB_ACCESS_ENCRYPTION_SECRET needs at least 32 characters");
    return createHmac("sha256", secret).update(["gtb-sign-in-v1", site.host, site.userId, request, expires].join("\n")).digest("base64url");
}

export function sealTicket(site: CompanySite, request: string, now = Date.now()): string {
    const expires = Math.floor(now / 1000) + SIGN_IN_SECONDS;
    return `${request}.${expires}.${mac(site, request, expires)}`;
}

/** The request ID, or null for a ticket that is forged, expired or from another address. */
export function openTicket(site: CompanySite, ticket: string | undefined, now = Date.now()): string | null {
    const [request, expires, signature, ...rest] = (ticket ?? "").split(".");
    if (!REQUEST.test(request) || !/^\d{1,12}$/.test(expires ?? "") || !signature || rest.length) return null;
    const expected = Buffer.from(mac(site, request, Number(expires)));
    const given = Buffer.from(signature);
    return given.length === expected.length && timingSafeEqual(given, expected) && Number(expires) * 1000 > now ? request : null;
}

export class GtbSignIn {
    constructor(
        private readonly origin: string,
        private readonly access: GtbAccess,
        private readonly request: typeof fetch = fetch,
    ) {}

    /** The link is null as long as GTB does not know the return to the same phone. */
    async open(): Promise<{ request: string; qrPng: string; appLink: string | null }> {
        const opened = await this.call<{ request?: unknown; qrPng?: unknown; appLink?: unknown }>("open",
            { purpose: "OWNER", employees: true, back: BACK });
        if (typeof opened.request !== "string" || !REQUEST.test(opened.request)
            || typeof opened.qrPng !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(opened.qrPng)) {
            throw new GtbError("unavailable");
        }
        const appLink = typeof opened.appLink === "string" && APP_LINK.test(opened.appLink) ? opened.appLink : null;
        return { request: opened.request, qrPng: opened.qrPng, appLink };
    }

    /** `APPROVED` only after GTB has confirmed that the owner or an admitted employee approved. */
    async state(request: string): Promise<SignInState | "APPROVED"> {
        const { state } = await this.call<{ state?: unknown }>("status", { request });
        if (state === "APPROVED") {
            const result = await this.call<{ owner?: unknown; employee?: unknown }>("redeem", { request });
            if (result.owner !== true && result.employee !== true) throw new GtbError("refused");
            return "APPROVED";
        }
        if (state === "OPEN" || state === "SCANNED" || state === "RETURN" || state === "DECLINED" || state === "EXPIRED" || state === "CANCELLED") return state;
        throw new GtbError("unavailable");
    }

    /**
     * Hands over the one-time code of the app. `return` ends a sign-in that this browser has started, so the request must
     * come from its ticket. `enter` ends one that began in the app. GTB refuses the code of one kind for the other.
     */
    async take(operation: "return" | "enter", request: unknown, code: unknown): Promise<boolean> {
        if (typeof request !== "string" || !REQUEST.test(request) || typeof code !== "string" || !CODE.test(code)) return false;
        try {
            await this.call(operation, { request, code });
            return true;
        } catch (error) {
            if (error instanceof GtbError && error.code === "conflict") return false;
            throw error;
        }
    }

    async cancel(request: string): Promise<void> {
        await this.call("cancel", { request });
    }

    private call<T>(operation: string, claims: Record<string, unknown>): Promise<T> {
        return gtbCall<T>("shop", this.origin, this.access, operation, claims, this.request);
    }
}
