import { createPublicKey, verify, type KeyObject } from "node:crypto";
import { SEAL_ID } from "./protocol";

/**
 * Orders from the shop of a company, signed with the key of the shop's GTB seal.
 *
 * GTB_SHOP_ORDERS lists `seal ID=account ID=public key`, separated by commas. The key is the public part in
 * base64url (SPKI), so the setting holds no secret. The format is described in docs/GTB.md.
 */

export interface ShopAccess {
    sealId: string;
    userId: string;
    key: KeyObject;
}

export interface ShopOrderItem {
    description: string;
    quantity: number;
    /** Gross, in cents. */
    unitPrice: number;
    taxRate: number;
}

export interface ShopOrder {
    /** Request ID of the GTB checkout. One purchase has one invoice. */
    request: string;
    number: string;
    date: string;
    /** UUID under which GTB shows the person to this company, or null while GTB has not answered yet. */
    customer: string | null;
    buyer: { name: string; street: string; postalCode: string; city: string };
    items: ShopOrderItem[];
    /** Gross, in cents. */
    total: number;
}

export type ShopRequestProblem = "forbidden" | "invalid";

export class ShopRequestError extends Error {
    constructor(readonly problem: ShopRequestProblem) {
        super(`Shop request ${problem}`);
        this.name = "ShopRequestError";
    }
}

export const SHOP_ORDER_TYPE = "gtb-shop-order+jws";
export const SHOP_ORDER_MAX_BYTES = 128 * 1024;

const ENTRY = /^(GS-[0-9A-Z-]+)=([A-Za-z0-9][A-Za-z0-9._-]{0,35})=([A-Za-z0-9_-]{80,200})$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_LIFETIME = 60;
const CLOCK_SKEW = 30;

/** A broken list throws, so an order never reaches the wrong account. */
export function shopAccesses(env: Record<string, string | undefined> = process.env): ShopAccess[] {
    if (env.RECHLY_DESKTOP === "1") return [];
    const shops = (env.GTB_SHOP_ORDERS ?? "").split(",").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
        const match = ENTRY.exec(entry);
        if (!match || !SEAL_ID.test(match[1])) throw new Error("GTB_SHOP_ORDERS must list seal ID=account ID=public key, separated by commas");
        const key = createPublicKey({ key: Buffer.from(match[3], "base64url"), format: "der", type: "spki" });
        if (key.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw new Error("GTB_SHOP_ORDERS needs keys on P-256");
        return { sealId: match[1], userId: match[2], key };
    });
    if (new Set(shops.map((shop) => shop.sealId)).size !== shops.length) throw new Error("GTB_SHOP_ORDERS names a seal twice");
    return shops;
}

type Json = Record<string, unknown>;

function object(value: unknown): Json {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new ShopRequestError("invalid");
    return value as Json;
}

function decode(part: string): Json {
    try {
        return object(JSON.parse(Buffer.from(part, "base64url").toString("utf8")));
    } catch {
        throw new ShopRequestError("invalid");
    }
}

/**
 * Checks signature, address and time. A request can be repeated within its minute, which does no harm because an order
 * creates its invoice only once.
 */
export function openShopRequest(
    token: string, audience: string, shops: ShopAccess[], now = Math.floor(Date.now() / 1000),
): { shop: ShopAccess; order: ShopOrder } {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) throw new ShopRequestError("invalid");
    const header = decode(parts[0]);
    const shop = shops.find((entry) => entry.sealId === header.kid);
    if (header.alg !== "ES256" || header.typ !== SHOP_ORDER_TYPE || !shop || !verify(
        "sha256", Buffer.from(`${parts[0]}.${parts[1]}`), { key: shop.key, dsaEncoding: "ieee-p1363" }, Buffer.from(parts[2], "base64url"),
    )) throw new ShopRequestError("forbidden");
    const claims = decode(parts[1]);
    const { iat, exp } = claims;
    if (claims.iss !== shop.sealId || claims.aud !== audience || claims.op !== "invoice"
        || !Number.isInteger(iat) || !Number.isInteger(exp) || (exp as number) - (iat as number) > MAX_LIFETIME
        || (iat as number) > now + CLOCK_SKEW || (exp as number) <= now - CLOCK_SKEW) throw new ShopRequestError("forbidden");
    return { shop, order: readOrder(object(claims.order)) };
}

function readOrder(order: Json): ShopOrder {
    const text = (value: unknown, max: number) => {
        const result = typeof value === "string" ? value.trim() : "";
        if (!result || result.length > max) throw new ShopRequestError("invalid");
        return result;
    };
    const cents = (value: unknown) => {
        if (!Number.isSafeInteger(value) || (value as number) < 0) throw new ShopRequestError("invalid");
        return value as number;
    };
    const uuid = (value: unknown) => {
        if (typeof value !== "string" || !UUID.test(value)) throw new ShopRequestError("invalid");
        return value;
    };
    const buyer = object(order.buyer);
    if (!Array.isArray(order.items) || order.items.length < 1 || order.items.length > 100) throw new ShopRequestError("invalid");
    const date = text(order.date, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new ShopRequestError("invalid");
    return {
        request: uuid(order.request),
        number: text(order.number, 40),
        date,
        customer: order.customer == null ? null : uuid(order.customer),
        buyer: {
            name: text(buyer.name, 128), street: text(buyer.street, 255),
            postalCode: text(buyer.postalCode, 32), city: text(buyer.city, 128),
        },
        items: order.items.map((entry) => {
            const item = object(entry);
            const { quantity, taxRate } = item;
            if (typeof quantity !== "number" || !(quantity > 0 && quantity <= 100_000)
                || typeof taxRate !== "number" || !(taxRate >= 0 && taxRate <= 100)) throw new ShopRequestError("invalid");
            return { description: text(item.description, 200), quantity, unitPrice: cents(item.unitPrice), taxRate };
        }),
        total: cents(order.total),
    };
}
