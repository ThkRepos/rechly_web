import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkIpRate, checkUserRate, countToolCalls, MCP_RATE_LIMITS, tooManyRequests } from "../src/lib/mcp/rateLimits";

describe("MCP rate limits", () => {
    it("counts tool calls in single and batch JSON-RPC bodies", () => {
        assert.equal(countToolCalls({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {} }), 1);
        assert.equal(countToolCalls({ jsonrpc: "2.0", id: 1, method: "tools/list" }), 0);
        assert.equal(countToolCalls([{ method: "tools/call" }, { method: "initialize" }, { method: "tools/call" }]), 2);
        assert.equal(countToolCalls(null), 0);
        assert.equal(countToolCalls("x"), 0);
    });

    it("lets one user run a long test session: protocol traffic does not eat the tool-call budget", () => {
        const user = `rate-user-${Date.now()}`;
        // A stateless client sends initialize, initialized and tools/list around each call.
        for (let i = 0; i < MCP_RATE_LIMITS.userToolCalls; i++) {
            for (let j = 0; j < 3; j++) assert.equal(checkUserRate(user, 0).ok, true, `protocol ${i}/${j}`);
            assert.equal(checkUserRate(user, 1).ok, true, `tool call ${i}`);
        }
        const over = checkUserRate(user, 1);
        assert.equal(over.ok, false);
        assert.ok(!over.ok && over.retryAfterSec >= 1 && over.retryAfterSec <= 60);
        // Another user is not affected.
        assert.equal(checkUserRate(`${user}-other`, 1).ok, true);
    });

    it("keeps the per-IP guard far above what many users behind one assistant IP need", () => {
        assert.ok(MCP_RATE_LIMITS.ipAll >= 10 * 120);
        const ip = `203.0.113.${Date.now() % 250}`;
        for (let i = 0; i < MCP_RATE_LIMITS.ipAll; i++) assert.equal(checkIpRate(ip).ok, true);
        assert.equal(checkIpRate(ip).ok, false);
    });

    it("answers 429 with Retry-After and a message the assistant can pass on", async () => {
        const response = tooManyRequests(17);
        assert.equal(response.status, 429);
        assert.equal(response.headers.get("Retry-After"), "17");
        const body = await response.json() as { error: { message: string } };
        assert.match(body.error.message, /17 Sekunden/);
    });
});
