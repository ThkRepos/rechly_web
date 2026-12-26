import { before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    constants, createDecipheriv, createHash, createPublicKey, generateKeyPairSync, privateDecrypt, verify,
} from "node:crypto";
import { createSealKey, digest, proveKey, SEAL_ID, sealInvoice, signRequest, type GtbTarget } from "../src/lib/gtb/protocol";
import { GtbClient, GtbError, gtbOrigin, type GtbOrderState } from "../src/lib/gtb/client";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.GTB_ACCESS_ENCRYPTION_SECRET = "synthetic-test-secret-with-32-characters";

type Delivery = typeof import("../src/lib/server/gtbDelivery");
type Access = typeof import("../src/lib/server/gtbAccess");
let delivery: Delivery;
let access: Access;

const OWNER = "owner-1";
const INVOICE = "inv0000000000000001";
const CLIENT = "cli0000000000000001";
const SEAL = "GS-0ABCD-1EFGH-2JKMN-3PQRS";
const RECIPIENT = "GS-9ABCD-8EFGH-7JKMN-6PQRS";
const CONTACT = "11111111-2222-4333-8444-555555555555";
const parse = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
const failure = (code: number) => Object.assign(new Error("appwrite"), { code });

/** Rows and files in memory, with the conflict and not-found answers of Appwrite. */
class Backend {
    rows = new Map<string, Record<string, unknown>>();
    files = new Map<string, Buffer>();
    orders: { orderId: string; target: GtbTarget; pdf: Buffer }[] = [];
    contactFor: string | null = CONTACT;
    offline = false;
    renders = 0;
    state: Partial<GtbOrderState> = { status: "RECEIVED", version: 1 };

    databases = {
        getDocument: async (_db: string, table: string, id: string) => {
            const row = this.rows.get(`${table}/${id}`);
            if (!row) throw failure(404);
            return { ...row, $id: id };
        },
        createDocument: async (_db: string, table: string, id: string, data: Record<string, unknown>, permissions: string[]) => {
            assert.deepEqual(permissions, [], "server-only rows have no permissions");
            if (this.rows.has(`${table}/${id}`)) throw failure(409);
            this.rows.set(`${table}/${id}`, { ...data });
            return { $id: id };
        },
        updateDocument: async (_db: string, table: string, id: string, data: Record<string, unknown>) => {
            this.rows.set(`${table}/${id}`, { ...this.rows.get(`${table}/${id}`), ...data });
            return { $id: id };
        },
    };
    storage = {
        createFile: async (_bucket: string, id: string, file: { arrayBuffer?: () => Promise<ArrayBuffer> } & object, permissions: string[]) => {
            assert.deepEqual(permissions, []);
            const bytes = Buffer.from(await (file as Blob).arrayBuffer());
            if (this.files.has(id)) throw failure(409);
            this.files.set(id, bytes);
            return { $id: id };
        },
        getFileDownload: async (_bucket: string, id: string) => new Uint8Array(this.files.get(id)!).buffer,
        deleteFile: async (_bucket: string, id: string) => this.files.delete(id),
    };
    gtb = {
        contact: async (_customer: string, recipient?: string) => {
            if (this.offline) throw new GtbError("unavailable");
            if (recipient) this.contactFor = CONTACT;
            return this.contactFor ? { contact: this.contactFor, recipient: RECIPIENT, name: "Beispiel Empfaenger GmbH" } : null;
        },
        order: async (orderId: string, target: GtbTarget, invoice: { number: string; pdf: Buffer }) => {
            if (this.offline) throw new GtbError("unavailable");
            this.orders.push({ orderId, target, pdf: invoice.pdf });
            return this.answer(orderId);
        },
        status: async (orderId: string) => {
            if (this.offline) throw new GtbError("unavailable");
            return this.answer(orderId);
        },
        document: async (document: string) => ({ number: document, pdf: Buffer.from("signed") }),
    };
    renderPdf = async () => ({ buffer: Buffer.from(`%PDF-1.4 rendering ${++this.renders}`), invoiceNumber: "RE-2026-0001" });

    answer(order: string): GtbOrderState {
        return { order, status: "RECEIVED", version: 1, updatedAt: 1_790_000_000, reason: null, document: null, ...this.state };
    }
    invoice(over: Record<string, unknown> = {}) {
        this.rows.set(`invoices/${INVOICE}`, { userId: OWNER, status: "sent", clientId: CLIENT, invoiceNumber: "RE-2026-0001", ...over });
    }
    row() {
        return this.rows.get(`gtb_deliveries/${INVOICE}`)!;
    }
}

const refused = (code: string) => (error: unknown) => error instanceof delivery.GtbDeliveryError && error.code === code;

before(async () => {
    delivery = await import("../src/lib/server/gtbDelivery");
    access = await import("../src/lib/server/gtbAccess");
});

describe("GTB protocol", () => {
    it("signs a short-lived request for one operation", () => {
        const key = createSealKey();
        const [header, payload, signature] = signRequest(
            { sealId: SEAL, privateKey: key.privateKey }, "https://gtb.example", "status", { order: "o", iss: "other", op: "order" }, 1000,
        ).split(".");
        assert.deepEqual(parse(header), { alg: "ES256", typ: "gtb-delivery+jws", kid: SEAL });
        const { jti, ...claims } = parse(payload);
        assert.deepEqual(claims, { order: "o", iss: SEAL, aud: "https://gtb.example", op: "status", iat: 1000, exp: 1060 });
        assert.match(jti, /^[\w-]{22}$/);
        assert.ok(verify("sha256", Buffer.from(`${header}.${payload}`),
            { key: createPublicKey(key.publicKey), dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
    });

    it("encrypts the invoice so only GTB opens it, bound to sender, order and contact", () => {
        const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
        const jwk = { ...publicKey.export({ format: "jwk" }), kid: "gtb-ingress-1", alg: "RSA-OAEP-256" };
        const pdf = Buffer.from("%PDF-1.4 synthetic");
        const [header, wrapped, iv, content, tag] = sealInvoice(
            jwk, { sealId: SEAL, orderId: "order-1", target: { contact: CONTACT } }, { number: "RE-1", pdf },
        ).split(".");
        assert.deepEqual(parse(header), {
            alg: "RSA-OAEP-256", enc: "A256GCM", typ: "gtb-order+jwe", kid: "gtb-ingress-1", iss: SEAL, order: "order-1", contact: CONTACT,
        });
        const secret = privateDecrypt(
            { key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(wrapped, "base64url"));
        const open = (aad: string) => {
            const decipher = createDecipheriv("aes-256-gcm", secret, Buffer.from(iv, "base64url"));
            decipher.setAAD(Buffer.from(aad));
            decipher.setAuthTag(Buffer.from(tag, "base64url"));
            return Buffer.concat([decipher.update(Buffer.from(content, "base64url")), decipher.final()]).toString();
        };
        assert.deepEqual(JSON.parse(open(header)), { number: "RE-1", pdf: pdf.toString("base64") });
        assert.throws(() => open(`${header}x`));
        assert.throws(() => sealInvoice({ ...jwk, alg: "RSA1_5" }, { sealId: SEAL, orderId: "o", target: { contact: CONTACT } }, { number: "1", pdf }));
    });

    it("accepts only seal IDs of GTB", () => {
        assert.match(SEAL, SEAL_ID);
        for (const wrong of ["", "GS-ILOUX-1EFGH-2JKMN-3PQRS", "DE123456789", `${SEAL}-AAAAA`]) assert.doesNotMatch(wrong, SEAL_ID);
    });

    it("proves the key only for a challenge of the seal register", () => {
        const key = createSealKey();
        const challenge = `gtb-siegel-shop-key-v1:${SEAL}:${"a".repeat(43)}`;
        const result = proveKey(key.privateKey, challenge)!;
        assert.equal(result.sealId, SEAL);
        assert.ok(verify("sha256", Buffer.from(challenge), createPublicKey(key.publicKey), Buffer.from(result.proof, "base64")));
        for (const wrong of ["", "eyJhbGciOiJFUzI1NiJ9.e30", `${challenge}\n`, `x${challenge}`]) assert.equal(proveKey(key.privateKey, wrong), null);
    });

    it("names the cause of a refused request and never follows it elsewhere", async () => {
        const seal = { sealId: SEAL, privateKey: createSealKey().privateKey };
        const client = (status: number) => new GtbClient("https://gtb.example", seal, (async (url: string, init: RequestInit) => {
            assert.equal(url, "https://gtb.example/delivery/v1/status");
            assert.equal(init.redirect, "error");
            return new Response("{}", { status });
        }) as unknown as typeof fetch);
        for (const [status, code] of [[400, "refused"], [403, "access"], [409, "conflict"], [429, "unavailable"], [503, "unavailable"]] as const) {
            await assert.rejects(client(status).status("o"), (error) => error instanceof GtbError && error.code === code);
        }
    });

    it("is off without an origin and in the desktop app", () => {
        const origin = process.env.GTB_DELIVERY_ORIGIN;
        try {
            delete process.env.GTB_DELIVERY_ORIGIN;
            assert.equal(gtbOrigin(), null);
            process.env.GTB_DELIVERY_ORIGIN = "https://gtb.example";
            assert.equal(gtbOrigin(), "https://gtb.example");
            process.env.RECHLY_DESKTOP = "1";
            assert.equal(gtbOrigin(), null);
            delete process.env.RECHLY_DESKTOP;
            for (const wrong of ["http://gtb.example", "https://gtb.example/path"]) {
                process.env.GTB_DELIVERY_ORIGIN = wrong;
                assert.throws(gtbOrigin);
            }
        } finally {
            delete process.env.RECHLY_DESKTOP;
            if (origin === undefined) delete process.env.GTB_DELIVERY_ORIGIN;
            else process.env.GTB_DELIVERY_ORIGIN = origin;
        }
    });
});

describe("GTB access", () => {
    it("keeps the key encrypted, bound to the user, and creates it once", async () => {
        const backend = new Backend();
        const databases = backend.databases as never;
        const created = await access.ensureGtbKey(databases, OWNER);
        assert.match(created.publicKey!, /BEGIN PUBLIC KEY/);
        assert.equal(await access.loadGtbAccess(databases, OWNER), null, "no access without a seal ID");
        assert.deepEqual(await access.ensureGtbKey(databases, OWNER), created);
        await access.saveGtbSeal(databases, OWNER, SEAL);
        const row = backend.rows.get(`gtb_access/${OWNER}`)!;
        assert.ok(!JSON.stringify(row).includes("PRIVATE KEY"));
        assert.match((await access.loadGtbAccess(databases, OWNER))!.privateKey, /BEGIN PRIVATE KEY/);
        assert.ok(!JSON.stringify(await access.describeGtbAccess(databases, OWNER)).includes("PRIVATE"));
        assert.throws(() => access.decryptKey("owner-2", String(row.encryptedKey)));
    });
});

describe("GTB delivery add-on", () => {
    let backend: Backend;
    const deliver = (user = OWNER) => delivery.deliverOverGtb(backend as never, user, INVOICE);
    const state = () => delivery.gtbDeliveryState(backend as never, OWNER, INVOICE);

    beforeEach(() => {
        backend = new Backend();
        backend.invoice();
    });

    it("sends the stored PDF to the UUID of the client and reports until the end", async () => {
        const started = await deliver();
        assert.equal(started.status, "RECEIVED");
        assert.equal(started.recipientName, "Beispiel Empfaenger GmbH");
        const [order] = backend.orders;
        assert.deepEqual(order.target, { contact: CONTACT });
        assert.equal(createHash("sha256").update(order.pdf).digest("base64url"), backend.row().digest);
        assert.deepEqual(backend.files.get(String(backend.row().fileId)), order.pdf);
        await assert.rejects(delivery.deliveredGtbInvoice(backend as never, OWNER, INVOICE), refused("not_delivered"));

        backend.state = { status: "COMPLETED", version: 5, document: "doc-1" };
        assert.equal((await state()).delivery!.status, "COMPLETED");
        backend.state = { status: "PROCESSING", version: 4 };
        assert.equal((await state()).delivery!.status, "COMPLETED", "a late answer changes nothing");
        assert.equal((await delivery.deliveredGtbInvoice(backend as never, OWNER, INVOICE)).number, "doc-1");
    });

    it("never starts a second delivery", async () => {
        await Promise.all([deliver(), deliver()]);
        await deliver();
        assert.equal(new Set(backend.orders.map((order) => order.orderId)).size, 1);
        assert.equal(backend.files.size, 1);
        backend.state = { status: "COMPLETED", version: 5, document: "doc-1" };
        await state();
        const sent = backend.orders.length;
        assert.equal((await deliver()).status, "COMPLETED");
        assert.equal(backend.orders.length, sent);
    });

    it("continues after an outage with the same order and the same PDF", async () => {
        const order = backend.gtb.order;
        backend.gtb.order = async () => { throw new GtbError("unavailable"); };
        await assert.rejects(deliver(), GtbError);
        assert.equal(backend.row().status, "PREPARED");
        const { orderId, digest: stored } = backend.row();
        assert.equal((await state()).delivery!.status, "PREPARED");
        backend.gtb.order = order;
        assert.equal((await state()).delivery!.status, "RECEIVED");
        assert.equal(backend.orders[0].orderId, orderId);
        assert.equal(digest(backend.orders[0].pdf), stored);
        assert.equal(backend.renders, 1);
    });

    it("allows a new order after a refusal", async () => {
        await deliver();
        backend.state = { status: "REJECTED", version: 3, reason: "RECIPIENT_NOT_VALID" };
        const refusedState = await state();
        assert.equal(refusedState.delivery!.reason, "RECIPIENT_NOT_VALID");
        assert.equal(refusedState.recipient!.seal, RECIPIENT);
        backend.state = {};
        assert.equal((await deliver()).status, "RECEIVED");
        assert.notEqual(backend.orders[0].orderId, backend.orders[1].orderId);
        assert.equal(backend.files.size, 1);
    });

    it("sends one new order when two retries run at the same time", async () => {
        await deliver();
        backend.state = { status: "REJECTED", version: 3 };
        await state();
        backend.state = {};
        await Promise.all([deliver(), deliver()]);
        const retries = backend.orders.slice(1);
        assert.equal(new Set(retries.map((order) => order.orderId)).size, 1);
        assert.equal(new Set(retries.map((order) => digest(order.pdf))).size, 1);
        assert.match(retries[0].orderId, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        assert.equal(backend.files.size, 1);
    });

    it("ignores a late refusal of the previous order", async () => {
        await deliver();
        const first = String(backend.row().orderId);
        let release = () => {};
        const waiting = new Promise<void>((resolve) => { release = resolve; });
        const ask = backend.gtb.status;
        backend.gtb.status = async (orderId) => {
            await waiting;
            return { ...backend.answer(orderId), status: "REJECTED", version: 3 };
        };
        const late = state();
        await new Promise((resolve) => setImmediate(resolve));
        backend.gtb.status = ask;
        backend.state = { status: "REJECTED", version: 3 };
        await state();
        backend.state = {};
        await deliver();
        const second = backend.row().orderId;
        release();
        assert.equal((await late).delivery!.status, "RECEIVED");
        assert.equal(backend.row().orderId, second);
        assert.equal(backend.row().status, "RECEIVED");

        // Even if a slow request put the refused order back, the next attempt is the same order again.
        backend.rows.set(`gtb_deliveries/${INVOICE}`, { ...backend.row(), orderId: first, fileId: first, status: "REJECTED", statusVersion: 3 });
        await deliver();
        assert.equal(backend.row().orderId, second);
        assert.equal(new Set(backend.orders.map((order) => order.orderId)).size, 2);
    });

    it("asks for the recipient first", async () => {
        backend.contactFor = null;
        assert.equal((await state()).recipient, null);
        await assert.rejects(deliver(), refused("recipient_required"));
        assert.equal(backend.files.size, 0);
        await delivery.assignGtbRecipient(backend as never, OWNER, INVOICE, RECIPIENT, false);
        assert.equal((await deliver()).status, "RECEIVED");
    });

    it("sends the invoice of a purchase to its buyer, also when it is repeated", async () => {
        const purchase = { request: "99999999-2222-4333-8444-555555555555", name: "Petra Muster" };
        backend.contactFor = null;
        const started = await delivery.deliverOverGtb(backend as never, OWNER, INVOICE, purchase);
        assert.deepEqual([started.person, started.recipientName, started.recipientSeal], [true, "Petra Muster", ""]);
        assert.deepEqual(backend.orders[0].target, { purchase: purchase.request });
        backend.state = { status: "REJECTED", version: 3, reason: "QUOTA_EXHAUSTED" };
        const refusedState = await state();
        assert.equal(refusedState.recipient, null);
        assert.equal(refusedState.delivery!.reason, "QUOTA_EXHAUSTED");

        backend.state = {};
        await deliver();
        assert.deepEqual(backend.orders[1].target, { purchase: purchase.request });
        backend.state = { status: "COMPLETED", version: 5, document: "doc-1" };
        await state();
        await assert.rejects(delivery.deliveredGtbInvoice(backend as never, OWNER, INVOICE), refused("not_delivered"));
    });

    it("refuses foreign, unfinished and unsuitable invoices", async () => {
        await assert.rejects(deliver("owner-2"), refused("not_found"));
        for (const [over, code] of [
            [{ status: "draft" }, "not_final"], [{ status: "cancelled" }, "not_final"],
            [{ clientId: null }, "no_client"], [{ invoiceNumber: "RE/2026/1" }, "number_unsupported"],
        ] as const) {
            backend.invoice(over);
            await assert.rejects(deliver(), refused(code));
        }
        backend.invoice();
        backend.renderPdf = async () => ({ buffer: Buffer.alloc(2 * 1024 * 1024 + 1), invoiceNumber: "RE-1" });
        await assert.rejects(deliver(), refused("too_large"));
        assert.equal(backend.orders.length, 0);
    });
});
