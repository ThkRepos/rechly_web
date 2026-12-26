import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, verify } from "node:crypto";
import { NextRequest } from "next/server";
import { GtbError } from "../src/lib/gtb/client";
import { createSealKey } from "../src/lib/gtb/protocol";
import { companySite, companySites, siteUrlOf } from "../src/lib/gtb/sites";
import { appReturn } from "../src/lib/gtb/appReturn";
import { safeNext } from "../src/lib/safeNext";
import { GtbSignIn, openTicket, sealTicket, SIGN_IN_COOKIE, SIGN_IN_SECONDS } from "../src/lib/server/gtbSignIn";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT = "http://127.0.0.1:1/v1"; // replaced once the local server runs
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID = "test";
process.env.APPWRITE_API_KEY = "synthetic";
process.env.NEXT_PUBLIC_APP_URL = "https://rechly.example.test";
process.env.GTB_ACCESS_ENCRYPTION_SECRET = "synthetic-test-secret-with-32-characters";
process.env.GTB_DELIVERY_ORIGIN = "https://gtb.example.test";
process.env.GTB_SIGN_IN_SITES = "alfa.example.test=alfa, beta.example.test=beta";

const REQUEST = "11111111-2222-4333-8444-555555555555";
const APP_LINK = `gtb-lab://open?code=gtb-lab-owner%3Av1%3A${REQUEST}`;
const codes: Record<string, string> = { return: "r".repeat(43), enter: "e".repeat(43) };
const SEAL = "GS-0ABCD-1EFGH-2JKMN-3PQRS";
const key = createSealKey();
const [alfa, beta] = companySites();
const at = (host: string) => ({ headers: new Headers({ host }) });

describe("addresses of companies", () => {
    it("finds the company by the exact host", () => {
        assert.equal(companySite(at("ALFA.example.test"))?.userId, "alfa");
        for (const host of ["example.test", "x.alfa.example.test", "alfa.example.test.evil.test"]) assert.equal(companySite(at(host)), null);
    });
    it("puts only configured addresses into links", () => {
        assert.equal(siteUrlOf(at("beta.example.test")), "https://beta.example.test");
        assert.equal(siteUrlOf(at("evil.test")), "https://rechly.example.test");
    });
    it("rejects a broken or ambiguous list and stays off without one", () => {
        for (const list of ["alfa.example.test", "https://a.test=x", "a.test=x,a.test=y", "a.test=x y"]) {
            assert.throws(() => companySites({ GTB_SIGN_IN_SITES: list }), /GTB_SIGN_IN_SITES/);
        }
        assert.deepEqual(companySites({}), []);
        assert.deepEqual(companySites({ GTB_SIGN_IN_SITES: "a.test=x", RECHLY_DESKTOP: "1" }), []);
    });
});

describe("ticket of the browser", () => {
    it("opens only unchanged, in time and at the same address", () => {
        const now = Date.now();
        const ticket = sealTicket(alfa, REQUEST, now);
        assert.equal(openTicket(alfa, ticket, now), REQUEST);
        assert.equal(openTicket(alfa, ticket, now + SIGN_IN_SECONDS * 1000 + 1000), null);
        assert.equal(openTicket(beta, ticket, now), null);
        assert.equal(openTicket({ ...alfa, userId: "other" }, ticket, now), null);
        const [, expires, signature] = ticket.split(".");
        // The ID is in the QR code, so knowing it must not be enough.
        for (const forged of [REQUEST, `${REQUEST}.${expires}.`, `${REQUEST}.${Number(expires) + 60}.${signature}`, "", undefined]) {
            assert.equal(openTicket(alfa, forged, now), null);
        }
    });
});

describe("requests to GTB", () => {
    const client = (answers: Record<string, unknown>, seen: string[] = []) => new GtbSignIn("https://gtb.example.test", { sealId: SEAL, privateKey: key.privateKey },
        (async (url: string, init: RequestInit) => {
            const operation = url.replace("https://gtb.example.test/shop/v1/", "");
            const [head, body, signature] = String(init.body).split(".");
            assert.ok(verify("sha256", Buffer.from(`${head}.${body}`), { key: createPublicKey(key.publicKey), dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
            assert.deepEqual(JSON.parse(Buffer.from(head, "base64url").toString()), { alg: "ES256", typ: "gtb-shop+jws", kid: SEAL });
            const claims = JSON.parse(Buffer.from(body, "base64url").toString());
            assert.equal(claims.op, operation);
            assert.equal(claims.employees, operation === "open" ? true : undefined);
            assert.equal(claims.back, operation === "open" ? "/login" : undefined);
            assert.equal(operation === "open" ? claims.purpose : claims.request, operation === "open" ? "OWNER" : REQUEST);
            seen.push(operation);
            return Response.json(answers[operation]);
        }) as unknown as typeof fetch);

    it("asks for owner and employees and redeems only an approval", async () => {
        const seen: string[] = [];
        assert.deepEqual(await client({ open: { request: REQUEST, qrPng: "aGk=" } }, seen).open(), { request: REQUEST, qrPng: "aGk=", appLink: null });
        assert.equal(await client({ status: { state: "SCANNED" } }, seen).state(REQUEST), "SCANNED");
        assert.equal(await client({ status: { state: "APPROVED" }, redeem: { owner: true } }, seen).state(REQUEST), "APPROVED");
        assert.deepEqual(seen, ["open", "status", "status", "redeem"]);
        assert.equal(await client({ status: { state: "APPROVED" }, redeem: { employee: true } }).state(REQUEST), "APPROVED");
    });
    it("does not accept anything but a confirmed owner or employee", async () => {
        for (const redeem of [{}, { owner: false }, { owner: "true" }, { employee: 1 }, { adult: true }]) {
            await assert.rejects(client({ status: { state: "APPROVED" }, redeem }).state(REQUEST), GtbError);
        }
        await assert.rejects(client({ status: { state: "SOMETHING" } }).state(REQUEST), GtbError);
        await assert.rejects(client({ open: { request: "x", qrPng: "aGk=" } }).open(), GtbError);
    });
});

describe("routes", () => {
    let state: string;
    let sessions: string[];
    // Stands in for Appwrite.
    const appwrite = createServer(async (incoming, outgoing) => {
        const answer = (body: unknown, status = 200) => outgoing.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
        const path = incoming.url!.split("?")[0], method = incoming.method;
        if (path.endsWith("/gtb_access/documents/alfa")) {
            const { encryptKey } = await import("../src/lib/server/gtbAccess");
            return answer({ $id: "alfa", userId: "alfa", sealId: SEAL, encryptedKey: encryptKey("alfa", key.privateKey) });
        }
        if (path.includes("/gtb_access/")) return answer({ message: "not found", code: 404 }, 404);
        if (path.includes("/user_company/")) return answer({ total: 1, documents: [{ userId: "alfa", name: "Alfa GmbH" }] });
        if (path.endsWith("/sessions") && method === "POST") { sessions.push(path); return answer({ $id: "s2", userId: "alfa", secret: "secret-alfa" }, 201); }
        return answer({ message: `unexpected ${method} ${path}`, code: 500 }, 500);
    });
    const realFetch = globalThis.fetch;
    before(async () => {
        await new Promise<void>((resolve) => appwrite.listen(0, "127.0.0.1", resolve));
        process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT = `http://127.0.0.1:${(appwrite.address() as AddressInfo).port}/v1`;
        globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
            const url = String(input);
            if (!url.startsWith("https://gtb.example.test/shop/v1/")) return realFetch(input, init);
            if (url.endsWith("/open")) return Response.json({ request: REQUEST, qrPng: "aGk=", appLink: APP_LINK });
            // GTB waits for the code of the app, one kind for each operation.
            for (const kind of ["return", "enter"]) {
                if (!url.endsWith(`/${kind}`)) continue;
                const { code } = JSON.parse(Buffer.from(String(init!.body).split(".")[1], "base64url").toString());
                if (code !== codes[kind]) return new Response(null, { status: 409 });
                state = "APPROVED";
            }
            return Response.json(url.endsWith("/redeem") ? { owner: true } : { state });
        }) as typeof fetch;
    });
    after(() => { globalThis.fetch = realFetch; appwrite.closeAllConnections(); appwrite.close(); });
    beforeEach(() => { state = "OPEN"; sessions = []; });
    const request = (method: string, host: string, cookie?: string, path = "gtb", body?: unknown) => new NextRequest(`https://${host}/api/auth/${path}`, {
        method, headers: { host, ...(cookie ? { cookie: `${SIGN_IN_COOKIE}=${cookie}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        ...(path === "login" ? { body: JSON.stringify({ email: "a@example.test", password: "synthetic" }) } : {}),
    });

    it("opens the company's account after the approval, for one hour and only in the browser that started", async () => {
        const route = await import("../src/app/api/auth/gtb/route");
        assert.deepEqual(await (await route.GET(request("GET", alfa.host))).json(), { company: "Alfa GmbH" });
        const opened = await route.POST(request("POST", alfa.host));
        assert.deepEqual(await opened.json(), { state: "OPEN", qrPng: "aGk=", appLink: APP_LINK });
        const ticket = opened.cookies.get(SIGN_IN_COOKIE)!;
        assert.equal(ticket.httpOnly, true);

        const waiting = await route.PUT(request("PUT", alfa.host, ticket.value));
        assert.deepEqual(await waiting.json(), { state: "OPEN" });
        state = "APPROVED";
        const stranger = await route.PUT(request("PUT", alfa.host, REQUEST));
        assert.deepEqual(await stranger.json(), { state: "EXPIRED" });
        assert.deepEqual(sessions, []);

        const signedIn = await route.PUT(request("PUT", alfa.host, ticket.value));
        assert.deepEqual(await signedIn.json(), { state: "APPROVED" });
        assert.deepEqual(sessions, ["/v1/users/alfa/sessions"]);
        assert.equal(signedIn.cookies.get("appwrite-session")?.value, "secret-alfa");
        assert.equal(signedIn.cookies.get("appwrite-session")?.maxAge, 3600);
        assert.equal(signedIn.cookies.get(SIGN_IN_COOKIE)?.maxAge, 0);
    });
    it("takes the code of the app only in the browser that started", async () => {
        const route = await import("../src/app/api/auth/gtb/route");
        state = "RETURN";
        const put = async (cookie: string | undefined, body?: unknown) =>
            (await (await route.PUT(request("PUT", alfa.host, cookie, "gtb", body))).json()).state;
        const ticket = sealTicket(alfa, REQUEST);
        assert.equal(await put(undefined, { code: codes.return }), "EXPIRED");
        assert.equal(await put(ticket), "RETURN");
        for (const code of [codes.enter, "x", 1, null]) assert.equal(await put(ticket, { code }), "RETURN");
        assert.deepEqual(sessions, []);
        assert.equal(await put(ticket, { code: codes.return }), "APPROVED");
        assert.deepEqual(sessions, ["/v1/users/alfa/sessions"]);
    });
    it("lets in a sign-in that began in the app", async () => {
        const route = await import("../src/app/api/auth/gtb/route");
        state = "RETURN";
        const patch = (body: unknown) => route.PATCH(request("PATCH", alfa.host, undefined, "gtb", body));
        for (const body of [{ request: REQUEST, code: codes.return }, { request: "x", code: codes.enter }, { code: codes.enter }, {}]) {
            assert.deepEqual(await (await patch(body)).json(), { state: "EXPIRED" });
        }
        assert.deepEqual(sessions, []);
        const entered = await patch({ request: REQUEST, code: codes.enter });
        assert.deepEqual(await entered.json(), { state: "APPROVED" });
        assert.equal(entered.cookies.get("appwrite-session")?.maxAge, 3600);
    });
    it("reads only the forms the app writes into the address", () => {
        assert.deepEqual(appReturn(`#gtb-return=${codes.return}`), { kind: "return", code: codes.return });
        assert.deepEqual(appReturn(`#gtb-enter=${REQUEST}.${codes.enter}`), { kind: "enter", request: REQUEST, code: codes.enter });
        assert.deepEqual(appReturn("#gtb-back"), { kind: "back" });
        for (const hash of ["", "#", "#gtb-return=x", `#gtb-enter=${codes.enter}`]) assert.equal(appReturn(hash), null);
    });
    it("opens nothing after a refusal", async () => {
        const route = await import("../src/app/api/auth/gtb/route");
        state = "DECLINED";
        const answer = await route.PUT(request("PUT", alfa.host, sealTicket(alfa, REQUEST)));
        assert.deepEqual(await answer.json(), { state: "DECLINED" });
        assert.equal(answer.cookies.get("appwrite-session"), undefined);
        assert.deepEqual(sessions, []);
    });
    it("is hidden on the general address and without a seal", async () => {
        const route = await import("../src/app/api/auth/gtb/route");
        for (const host of ["rechly.example.test", beta.host]) assert.equal((await route.GET(request("GET", host))).status, 404);
    });
    it("offers no other way in, at no address of the installation", async () => {
        const post = await Promise.all(["login", "register", "anonymous", "convert-guest", "recovery", "recovery/confirm"]
            .map(async (path) => (await import(`../src/app/api/auth/${path}/route`)).POST));
        const get = await Promise.all(["google", "callback"].map(async (path) => (await import(`../src/app/api/auth/${path}/route`)).GET));
        for (const host of [alfa.host, "rechly.example.test"]) {
            for (const handler of post) assert.equal((await handler(request("POST", host, undefined, "login"))).status, 403);
            for (const handler of get) assert.equal((await handler(request("GET", host))).status, 403);
        }
        assert.deepEqual(sessions, []);
        const { otherSignInClosed } = await import("../src/lib/server/gtbSignIn");
        const sites = process.env.GTB_SIGN_IN_SITES;
        delete process.env.GTB_SIGN_IN_SITES;
        try {
            assert.equal(otherSignInClosed(), null);
        } finally {
            process.env.GTB_SIGN_IN_SITES = sites;
        }
    });
});

describe("page to open after the sign-in", () => {
    it("stays inside the app", () => {
        assert.equal(safeNext("/oauth/authorize?scope=a%20b&redirect_uri=https%3A%2F%2Fx.test"), "/oauth/authorize?scope=a%20b&redirect_uri=https%3A%2F%2Fx.test");
        for (const outside of [null, "", "https://evil.test", "//evil.test", "/\\evil.test"]) assert.equal(safeNext(outside), "/dashboard");
    });
});
