import test from "node:test";
import assert from "node:assert/strict";
import type { Databases } from "node-appwrite";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://localhost/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";
const lib = import("../src/lib/server/invoiceWrite");

type Row = { $id: string; [key: string]: unknown };

function backend(seed: Record<string, Row[]>) {
    const records: Record<string, Row[]> = { user_company: [], invoices: [], ...seed };
    const db = {
        async listDocuments(_db: string, collection: string, queries: string[]) {
            let rows = [...records[collection]].sort((a, b) => a.$id.localeCompare(b.$id));
            for (const query of queries.map((q) => JSON.parse(q))) {
                if (query.method === "equal") rows = rows.filter((row) => query.values.includes(row[query.attribute]));
                if (query.method === "startsWith") rows = rows.filter((row) => String(row[query.attribute] ?? "").startsWith(query.values[0]));
                if (query.method === "cursorAfter") rows = rows.filter((row) => row.$id.localeCompare(query.values[0]) > 0);
            }
            return { documents: rows, total: rows.length };
        },
        async updateDocument(_db: string, collection: string, id: string, fields: Record<string, unknown>) {
            Object.assign(records[collection].find((r) => r.$id === id)!, fields);
        },
    } as unknown as Databases;
    return { db, records };
}

test("an invoice made from an offer takes the next number of the user's sequence", async () => {
    const w = await lib;
    const { db, records } = backend({
        user_company: [{ $id: "co", userId: "alice", nextInvoiceNumber: 7 }],
        invoices: [
            { $id: "a", userId: "alice", invoiceNumber: "RE-2026-0007" },
            { $id: "b", userId: "bob", invoiceNumber: "RE-2026-0008" },
        ],
    });
    assert.equal(await w.takeNextInvoiceNumber(db, "alice", "2026-12-15"), "RE-2026-0008");
    assert.equal(records.user_company[0].nextInvoiceNumber, 9);
});

test("credit notes are numbered GS-<year>-0001, 0002 … per user", async () => {
    const w = await lib;
    const { db } = backend({
        invoices: [
            { $id: "a", userId: "alice", invoiceNumber: "GS-2026-0001" },
            { $id: "b", userId: "alice", invoiceNumber: "GS-2026-0002" },
            { $id: "c", userId: "alice", invoiceNumber: "GS-2025-0009" },
            { $id: "d", userId: "bob", invoiceNumber: "GS-2026-0005" },
        ],
    });
    assert.equal(await w.nextPrefixedNumber(db, "alice", "GS", "2026-12-15"), "GS-2026-0003");
    assert.equal(await w.nextPrefixedNumber(db, "alice", "KR", "2026-12-15"), "KR-2026-0001");
    assert.equal(await w.nextPrefixedNumber(db, "bob", "GS", "2027-01-02"), "GS-2027-0001");
});
