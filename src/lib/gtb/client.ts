import type { JsonWebKey } from "node:crypto";
import { digest, sealInvoice, signRequest, type GtbTarget } from "./protocol";

export interface GtbAccess {
    sealId: string;
    privateKey: string;
}

/** The mapping service's UUID for one of our customers, valid for our company only. */
export interface GtbContact {
    contact: string;
    recipient: string;
    name: string;
}

export interface GtbOrderState {
    order: string;
    status: string;
    version: number;
    updatedAt: number;
    reason: string | null;
    document: string | null;
}

export interface GtbDocument {
    document: string;
    number: string;
    partner: string;
    /** OWN for the sender, READ for the recipient. */
    right: string;
}

export type GtbErrorCode = "unavailable" | "access" | "refused" | "conflict";

export class GtbError extends Error {
    constructor(readonly code: GtbErrorCode) {
        super(`GTB request failed: ${code}`);
        this.name = "GtbError";
    }
}

/** The number becomes an ID in our own database. */
const DOCUMENT = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const TIMEOUT_MS = 20_000;

/** Origin of GTB, or null when this instance is not connected to GTB. */
export function gtbOrigin(): string | null {
    const value = process.env.GTB_DELIVERY_ORIGIN?.trim();
    if (!value || process.env.RECHLY_DESKTOP === "1") return null;
    const url = new URL(value);
    const local = ["127.0.0.1", "localhost"].includes(url.hostname) && process.env.NODE_ENV !== "production";
    if ((url.protocol !== "https:" && !local) || url.origin !== value) {
        throw new Error("GTB_DELIVERY_ORIGIN must be an https origin without a path");
    }
    return url.origin;
}

export class GtbClient {
    constructor(
        private readonly origin: string,
        private readonly access: GtbAccess,
        private readonly request: typeof fetch = fetch,
    ) {}

    /** Without a recipient only an existing assignment is looked up. */
    async contact(customer: string, recipient?: string, replace = false): Promise<GtbContact | null> {
        try {
            return await this.call<GtbContact>("contact", recipient ? { customer, recipient, replace } : { customer });
        } catch (error) {
            if (error instanceof GtbError && error.code === "conflict") return null;
            throw error;
        }
    }

    /** Repeatable with the same order number and the same PDF. */
    async order(orderId: string, target: GtbTarget, invoice: { number: string; pdf: Buffer }): Promise<GtbOrderState> {
        const key = await this.call<JsonWebKey & { kid?: string }>("key", {});
        return this.call<GtbOrderState>("order", {
            order: orderId, ...target, digest: digest(invoice.pdf),
            content: sealInvoice(key, { sealId: this.access.sealId, orderId, target }, invoice),
        });
    }

    status(orderId: string): Promise<GtbOrderState> {
        return this.call<GtbOrderState>("status", { order: orderId });
    }

    /** Invoices of our company, sent and received. */
    async documents(): Promise<GtbDocument[]> {
        const { documents } = await this.call<{ documents: GtbDocument[] }>("documents", {});
        return documents.filter((entry) => DOCUMENT.test(entry.document));
    }

    /** The signed PDF as it was delivered. */
    async document(document: string): Promise<{ number: string; pdf: Buffer }> {
        const answer = await this.call<{ number: string; pdf: string }>("document", { document });
        return { number: answer.number, pdf: Buffer.from(answer.pdf, "base64") };
    }

    private call<T>(operation: string, claims: Record<string, unknown>): Promise<T> {
        return gtbCall<T>("delivery", this.origin, this.access, operation, claims, this.request);
    }
}

/** Both services check the same seal. Path and type keep a request for one from being valid at the other. */
export async function gtbCall<T>(
    service: "delivery" | "shop", origin: string, access: GtbAccess, operation: string,
    claims: Record<string, unknown>, request: typeof fetch,
): Promise<T> {
    let response: Response;
    try {
        response = await request(`${origin}/${service}/v1/${operation}`, {
            method: "POST",
            headers: { "Content-Type": "application/jose" },
            body: signRequest(access, origin, operation, claims, undefined, `gtb-${service}+jws`),
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return (await response.json()) as T;
    } catch {
        throw new GtbError("unavailable");
    }
    // GTB names no reason for 403: unknown or suspended seal, wrong key or a wrong clock.
    throw new GtbError(
        response.status === 403 ? "access" : response.status === 409 ? "conflict" : response.status === 400 ? "refused" : "unavailable",
    );
}
