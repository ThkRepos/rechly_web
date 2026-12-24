import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

let demo: typeof import("../scripts/gtb-demo");
before(async () => { demo = await import("../scripts/gtb-demo"); });

describe("GTB demo companies", () => {
    it("never deletes an account that only carries the reserved ID", async () => {
        const deleted: string[] = [];
        const admin = {
            users: {
                get: async ($id: string) => ({ $id, email: "someone@company.example" }),
                delete: async (id: string) => deleted.push(id),
            },
        } as unknown as Parameters<typeof demo.reset>[0];
        await assert.rejects(demo.reset(admin), /not the demo account/);
        assert.deepEqual(deleted, []);
    });

    it("fits the company schema and uses addresses that cannot receive mail", () => {
        const { tables } = JSON.parse(readFileSync(new URL("../appwrite.config.json", import.meta.url), "utf8"));
        const columns = new Map<string, { size?: number; required: boolean }>(
            tables.find((table: { $id: string }) => table.$id === "user_company")
                .columns.map((column: { key: string }) => [column.key, column]));
        for (const { company, email } of Object.values(demo.DEMO)) {
            assert.match(email, /@example\.test$/);
            assert.equal(company.email, email);
            for (const [key, value] of Object.entries(company)) {
                assert.ok(columns.has(key), key);
                if (typeof value === "string") assert.ok(value.length <= columns.get(key)!.size!, key);
            }
            for (const [key, column] of columns) assert.ok(!column.required || key in company, key);
        }
    });
});
