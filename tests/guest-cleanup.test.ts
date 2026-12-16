import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { allUsers, type CleanupUser } from "../src/lib/server/guestCleanup";

describe("allUsers", () => {
    it("pages past the first 100 users with a cursor", async () => {
        const data: CleanupUser[] = Array.from({ length: 250 }, (_, i) => ({
            $id: `u${String(i).padStart(3, "0")}`, email: i === 240 ? "" : `u${i}@example.invalid`, prefs: {}, $createdAt: "2026-12-01T00:00:00.000Z",
        }));
        const calls: string[][] = [];
        const pager = {
            async list(queries: string[]) {
                calls.push(queries);
                const parsed = queries.map((q) => JSON.parse(q) as { method: string; values: unknown[] });
                const limit = Number(parsed.find((q) => q.method === "limit")!.values[0]);
                const after = parsed.find((q) => q.method === "cursorAfter")?.values[0] as string | undefined;
                const start = after ? data.findIndex((u) => u.$id === after) + 1 : 0;
                return { users: data.slice(start, start + limit) };
            },
        };
        const seen: string[] = [];
        for await (const user of allUsers(pager)) seen.push(user.$id);
        assert.equal(seen.length, 250);
        assert.ok(seen.includes("u240"));
        assert.equal(calls.length, 3);
    });
});
