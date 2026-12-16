import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { safeAuthNext } from "../src/lib/server/authNext";

describe("safeAuthNext", () => {
    it("accepts the OAuth consent page with its query", () => {
        const next = "/oauth/authorize?client_id=abc&redirect_uri=https%3A%2F%2Fclaude.ai%2Fcb&state=x";
        assert.equal(safeAuthNext(next), next);
    });

    it("refuses anything else", () => {
        for (const bad of [
            null, "", "/dashboard", "//evil.com", "https://evil.com/oauth/authorize?x=1",
            "/oauth/authorize", "/oauth/authorize?x=//evil.com", "/oauth/authorize?x=\\evil",
            "/oauth/authorize?x=1\n", "/oauth/authorize?" + "a".repeat(2100),
        ]) {
            assert.equal(safeAuthNext(bad as string | null), null, String(bad).slice(0, 40));
        }
    });
});
