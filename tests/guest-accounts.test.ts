import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { convertGuest, CONVERT_ERRORS, markMcpGuest, type GuestUsersApi } from "../src/lib/server/guestAccounts";
import { signAccountLink, verifyAccountLink, ACCOUNT_LINK_TTL_MS } from "../src/lib/mcp/accountLinks";

function fakeUsers(initial: Record<string, { email: string; prefs: Record<string, unknown> }>, takenEmails: string[] = []) {
    const db = new Map(Object.entries(initial).map(([id, u]) => [id, { $id: id, name: "", password: "", ...u }]));
    const api: GuestUsersApi = {
        async get(id) {
            const u = db.get(id);
            if (!u) throw Object.assign(new Error("nf"), { code: 404 });
            return u;
        },
        async updateEmail(id, email) {
            if (takenEmails.includes(email)) throw Object.assign(new Error("taken"), { code: 409 });
            db.get(id)!.email = email;
        },
        async updatePassword(id, password) { db.get(id)!.password = password; },
        async updateName(id, name) { db.get(id)!.name = name; },
        async updatePrefs(id, prefs) { db.get(id)!.prefs = prefs; },
    };
    return { api, db };
}

const good = { name: "Erika Muster", email: "Erika@Example.invalid", password: "geheim1234" };

describe("convertGuest", () => {
    it("turns the guest into a normal account under the same id", async () => {
        const { api, db } = fakeUsers({ g1: { email: "", prefs: { mcpGuestSince: "2026-12-16T10:00:00.000Z", theme: "dark" } } });
        const result = await convertGuest(api, "g1", good);
        assert.deepEqual(result, { ok: true, email: "erika@example.invalid" });
        const user = db.get("g1")!;
        assert.equal(user.email, "erika@example.invalid");
        assert.equal(user.name, "Erika Muster");
        assert.deepEqual(user.prefs, { theme: "dark" });
    });

    it("refuses an account that already has an email (link reuse)", async () => {
        const { api } = fakeUsers({ g1: { email: "x@example.invalid", prefs: {} } });
        assert.deepEqual(await convertGuest(api, "g1", good), { ok: false, status: 409, error: CONVERT_ERRORS.notGuest });
    });

    it("maps a taken email and leaves the guest unchanged", async () => {
        const { api, db } = fakeUsers({ g1: { email: "", prefs: {} } }, ["erika@example.invalid"]);
        assert.deepEqual(await convertGuest(api, "g1", good), { ok: false, status: 409, error: CONVERT_ERRORS.emailTaken });
        assert.equal(db.get("g1")!.email, "");
        assert.equal(db.get("g1")!.password, "");
    });

    it("validates input", async () => {
        const { api } = fakeUsers({ g1: { email: "", prefs: {} } });
        for (const bad of [{ ...good, name: " " }, { ...good, email: "nope" }, { ...good, password: "short" }]) {
            const r = await convertGuest(api, "g1", bad);
            assert.equal(r.ok, false);
        }
    });
});

describe("markMcpGuest", () => {
    it("stores the first connection time once, only for guests", async () => {
        const { api, db } = fakeUsers({ g1: { email: "", prefs: { a: 1 } }, u1: { email: "u@example.invalid", prefs: {} } });
        await markMcpGuest(api, "g1", new Date("2026-12-16T10:00:00.000Z"));
        await markMcpGuest(api, "g1", new Date("2026-12-17T10:00:00.000Z"));
        await markMcpGuest(api, "u1", new Date("2026-12-16T10:00:00.000Z"));
        assert.deepEqual(db.get("g1")!.prefs, { a: 1, mcpGuestSince: "2026-12-16T10:00:00.000Z" });
        assert.deepEqual(db.get("u1")!.prefs, {});
    });
});

describe("account links", () => {
    it("round-trips, expires and rejects tampering", () => {
        const now = Date.parse("2026-12-16T10:00:00.000Z");
        const token = signAccountLink("s3cret", "g1", now);
        assert.deepEqual(verifyAccountLink("s3cret", token, now + 1000), { userId: "g1" });
        assert.equal(verifyAccountLink("s3cret", token, now + ACCOUNT_LINK_TTL_MS + 1), null);
        assert.equal(verifyAccountLink("other", token, now), null);
        const [payload, sig] = token.split(".");
        const forged = Buffer.from(JSON.stringify({ u: "victim", e: now + 999999 })).toString("base64url");
        assert.equal(verifyAccountLink("s3cret", `${forged}.${sig}`, now), null);
        assert.equal(verifyAccountLink("s3cret", `${payload}`, now), null);
    });
});
