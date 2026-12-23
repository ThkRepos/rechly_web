import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    accountSignupBlocked,
    emailMayRegisterWhilePaused,
    guestSignupBlocked,
    isFreshRegistration,
    signupPauseMode,
} from "../src/lib/server/signupPause";

describe("signup pause", () => {
    it("is off by default and for unknown values", () => {
        for (const value of [undefined, "", "0", "false", "no", "banana"]) {
            assert.equal(signupPauseMode({ SIGNUPS_PAUSED: value }), "off");
            assert.equal(accountSignupBlocked("a@b.de", { SIGNUPS_PAUSED: value }), false);
            assert.equal(guestSignupBlocked({ SIGNUPS_PAUSED: value }), false);
        }
    });

    it("pauses accounts but keeps guest trials with 1 / true / accounts", () => {
        for (const value of ["1", "true", "TRUE", " accounts "]) {
            assert.equal(signupPauseMode({ SIGNUPS_PAUSED: value }), "accounts");
            assert.equal(accountSignupBlocked("a@b.de", { SIGNUPS_PAUSED: value }), true);
            assert.equal(guestSignupBlocked({ SIGNUPS_PAUSED: value }), false);
        }
    });

    it("also pauses guest trials with all", () => {
        assert.equal(guestSignupBlocked({ SIGNUPS_PAUSED: "all" }), true);
        assert.equal(accountSignupBlocked("a@b.de", { SIGNUPS_PAUSED: "all" }), true);
    });

    it("lets allow-listed e-mails through, ignoring case and spaces", () => {
        const env = { SIGNUPS_PAUSED: "1", SIGNUPS_ALLOWED_EMAILS: " Reviewer@Store.com , other@x.de" };
        assert.equal(accountSignupBlocked("reviewer@store.com", env), false);
        assert.equal(accountSignupBlocked(" OTHER@x.de ", env), false);
        assert.equal(accountSignupBlocked("someone@else.de", env), true);
        assert.equal(accountSignupBlocked(undefined, env), true);
        assert.equal(emailMayRegisterWhilePaused("", env), false);
    });

    it("tells a brand-new OAuth user from an existing one", () => {
        const now = Date.parse("2026-12-24T10:00:00Z");
        assert.equal(isFreshRegistration("2026-12-24T09:59:00Z", now), true);
        assert.equal(isFreshRegistration("2026-12-20T09:59:00Z", now), false);
        assert.equal(isFreshRegistration(undefined, now), false);
        assert.equal(isFreshRegistration("garbage", now), false);
    });
});

import {
    normalizeWaitlistEmail,
    signWaitlistToken,
    verifyWaitlistToken,
    waitlistDocumentId,
    waitlistConfirmationEmail,
} from "../src/lib/server/waitlist";

describe("waitlist tokens", () => {
    const secret = "test-secret";
    const now = 1_000_000;

    it("normalizes e-mail addresses", () => {
        assert.equal(normalizeWaitlistEmail("  Max@Example.DE "), "max@example.de");
        assert.equal(normalizeWaitlistEmail("nope"), null);
        assert.equal(normalizeWaitlistEmail(42), null);
        assert.equal(normalizeWaitlistEmail("a@b.de".padEnd(300, "x")), null);
    });

    it("accepts a genuine token for its purpose only", () => {
        const token = signWaitlistToken(secret, "confirm", "max@example.de", now + 1000);
        assert.equal(verifyWaitlistToken(secret, "confirm", token, now), "max@example.de");
        assert.equal(verifyWaitlistToken(secret, "unsubscribe", token, now), null);
    });

    it("rejects expired, tampered and foreign tokens", () => {
        const token = signWaitlistToken(secret, "confirm", "max@example.de", now + 1000);
        assert.equal(verifyWaitlistToken(secret, "confirm", token, now + 2000), null);
        assert.equal(verifyWaitlistToken("other-secret", "confirm", token, now), null);
        const [body, mac] = token.split(".");
        const forged = Buffer.from(JSON.stringify({ p: "confirm", e: "evil@example.de", x: now + 1000 })).toString("base64url");
        assert.equal(verifyWaitlistToken(secret, "confirm", `${forged}.${mac}`, now), null);
        assert.equal(verifyWaitlistToken(secret, "confirm", `${body}.`, now), null);
        assert.equal(verifyWaitlistToken(secret, "confirm", "a.b.c", now), null);
        assert.equal(verifyWaitlistToken(secret, "confirm", undefined, now), null);
    });

    it("uses one stable document id per address and a clean confirmation mail", () => {
        assert.equal(waitlistDocumentId("max@example.de"), waitlistDocumentId("max@example.de"));
        assert.notEqual(waitlistDocumentId("max@example.de"), waitlistDocumentId("mia@example.de"));
        assert.match(waitlistDocumentId("max@example.de"), /^[0-9a-f]{32}$/);
        const mail = waitlistConfirmationEmail("max@example.de", "https://rechly.de/api/waitlist/confirm?token=a&b=<x>");
        assert.ok(mail.text.includes("https://rechly.de/api/waitlist/confirm"));
        assert.ok(!mail.html.includes("<x>"));
    });
});
