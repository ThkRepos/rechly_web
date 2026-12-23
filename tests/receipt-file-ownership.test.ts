import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { Permission, Role, type Storage } from "node-appwrite";

// The routes run against the local desktop database and file store (no cookies needed).
process.env.RECHLY_DESKTOP = "1";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-receipt-owner-"));
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

type FakeFile = { $id: string; $permissions: string[] };
const fakeStorage = (files: FakeFile[], failure?: Error) =>
    ({
        async getFile(_bucket: string, id: string) {
            if (failure) throw failure;
            const file = files.find((f) => f.$id === id);
            if (!file) throw Object.assign(new Error("File not found"), { code: 404 });
            return file;
        },
    }) as never as Pick<Storage, "getFile">;

const files: FakeFile[] = [
    { $id: "file-a", $permissions: [Permission.read(Role.user("user-a")), Permission.delete(Role.user("user-a"))] },
    { $id: "file-b", $permissions: [Permission.read(Role.user("user-b"))] },
    { $id: "file-any", $permissions: [Permission.read(Role.any())] },
];

describe("isOwnReceiptFile", () => {
    it("accepts a file that lists read access for the user", async () => {
        const { isOwnReceiptFile } = await import("../src/lib/server/receiptOwnership");
        assert.equal(await isOwnReceiptFile(fakeStorage(files), "user-a", "file-a"), true);
    });

    it("refuses another user's file, a public file, an unknown file and values that are no id", async () => {
        const { isOwnReceiptFile } = await import("../src/lib/server/receiptOwnership");
        assert.equal(await isOwnReceiptFile(fakeStorage(files), "user-a", "file-b"), false);
        assert.equal(await isOwnReceiptFile(fakeStorage(files), "user-a", "file-any"), false);
        assert.equal(await isOwnReceiptFile(fakeStorage(files), "user-a", "file-none"), false);
        for (const value of ["", "../x", "a/b", undefined, null, 7, { $id: "file-a" }]) {
            assert.equal(await isOwnReceiptFile(fakeStorage(files), "user-a", value), false, String(value));
        }
        assert.equal(await isOwnReceiptFile(fakeStorage(files), "", "file-a"), false);
    });

    it("does not report a storage failure as a missing file", async () => {
        const { isOwnReceiptFile } = await import("../src/lib/server/receiptOwnership");
        const failure = Object.assign(new Error("Server Error"), { code: 500 });
        await assert.rejects(isOwnReceiptFile(fakeStorage(files, failure), "user-a", "file-a"), /Server Error/);
    });
});

const jsonRequest = (url: string, method: string, body: unknown) =>
    new NextRequest(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const expense = { date: "2026-12-01", vendor_name: "Lieferant", amount_net: 10 };

describe("expense routes check a receipt file id", () => {
    let ownFileId = "";
    let expenseId = "";

    before(async () => {
        const { POST } = await import("../src/app/api/expenses/route");
        const created = await POST(jsonRequest("http://localhost/api/expenses", "POST", expense));
        expenseId = (await created.json()).id;
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        ownFileId = "own-receipt-1";
        const file = new File([new Uint8Array([37, 80, 68, 70])], "beleg.pdf", { type: "application/pdf" });
        await getDesktopClients().storage.createFile("receipts", ownFileId, file as never, []);
    });

    it("POST answers 400 for a file id that does not exist", async () => {
        const { POST } = await import("../src/app/api/expenses/route");
        const res = await POST(jsonRequest("http://localhost/api/expenses", "POST", { ...expense, receipt_file_id: "no-such-file" }));
        assert.equal(res.status, 400);
    });

    it("POST stores the user's own file id", async () => {
        const { POST } = await import("../src/app/api/expenses/route");
        const res = await POST(jsonRequest("http://localhost/api/expenses", "POST", { ...expense, receipt_file_id: ownFileId }));
        assert.equal(res.status, 200);
    });

    it("PUT answers 400 for a new file id that is not the user's and keeps the stored one", async () => {
        const { PUT } = await import("../src/app/api/expenses/[id]/route");
        const params = { params: Promise.resolve({ id: expenseId }) };
        const bad = await PUT(jsonRequest(`http://localhost/api/expenses/${expenseId}`, "PUT", { receipt_file_id: "no-such-file" }), params);
        assert.equal(bad.status, 400);
        const ok = await PUT(jsonRequest(`http://localhost/api/expenses/${expenseId}`, "PUT", { receipt_file_id: ownFileId }), params);
        assert.equal(ok.status, 200);
        // Repeating the stored id and clearing it stay allowed.
        assert.equal((await PUT(jsonRequest(`http://localhost/api/expenses/${expenseId}`, "PUT", { receipt_file_id: ownFileId }), params)).status, 200);
        assert.equal((await PUT(jsonRequest(`http://localhost/api/expenses/${expenseId}`, "PUT", { receipt_file_id: null }), params)).status, 200);
    });

    // The desktop file store reports every file as the user's own, so these tests stand in for a
    // second account's file, a file without read access and a storage outage.
    describe("with files of other accounts", () => {
        let deleted: string[] = [];
        let restore = () => {};

        before(async () => {
            const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
            const storage = getDesktopClients().storage as unknown as {
                getFile: (bucket: string, id: string) => Promise<unknown>;
                deleteFile: (bucket: string, id: string) => Promise<unknown>;
            };
            const realGet = storage.getFile.bind(storage);
            const realDelete = storage.deleteFile.bind(storage);
            storage.getFile = async (bucket, id) => {
                if (id === "foreign-file") return { $id: id, $permissions: [Permission.read(Role.user("someone-else"))] };
                if (id === "boom-file") throw Object.assign(new Error("Server Error"), { code: 500 });
                return realGet(bucket, id);
            };
            storage.deleteFile = async (bucket, id) => {
                deleted.push(id);
                return realDelete(bucket, id);
            };
            restore = () => {
                storage.getFile = realGet;
                storage.deleteFile = realDelete;
            };
        });
        after(() => restore());

        const attach = async (fileId: string) => {
            const { POST } = await import("../src/app/api/expenses/route");
            const created = await POST(jsonRequest("http://localhost/api/expenses", "POST", expense));
            const id = (await created.json()).id;
            const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
            await getDesktopClients().databases.updateDocument("rechly-db", "expenses", id, { receiptFileId: fileId });
            return id as string;
        };

        it("POST and PUT refuse a file that belongs to someone else", async () => {
            const { POST } = await import("../src/app/api/expenses/route");
            const post = await POST(jsonRequest("http://localhost/api/expenses", "POST", { ...expense, receipt_file_id: "foreign-file" }));
            assert.equal(post.status, 400);
            const { PUT } = await import("../src/app/api/expenses/[id]/route");
            const params = { params: Promise.resolve({ id: expenseId }) };
            for (const value of ["foreign-file", false, 0, 42]) {
                const put = await PUT(jsonRequest(`http://localhost/api/expenses/${expenseId}`, "PUT", { receipt_file_id: value }), params);
                assert.equal(put.status, 400, String(value));
            }
        });

        it("POST and PUT fail instead of allowing the id when storage is down", async () => {
            const { POST } = await import("../src/app/api/expenses/route");
            const post = await POST(jsonRequest("http://localhost/api/expenses", "POST", { ...expense, receipt_file_id: "boom-file" }));
            assert.equal(post.status, 500);
            const { PUT } = await import("../src/app/api/expenses/[id]/route");
            const put = await PUT(jsonRequest(`http://localhost/api/expenses/${expenseId}`, "PUT", { receipt_file_id: "boom-file" }), { params: Promise.resolve({ id: expenseId }) });
            assert.equal(put.status, 500);
        });

        it("DELETE removes the expense but leaves a file of someone else alone", async () => {
            const id = await attach("foreign-file");
            const { DELETE } = await import("../src/app/api/expenses/[id]/route");
            deleted = [];
            const res = await DELETE(new NextRequest(`http://localhost/api/expenses/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
            assert.equal(res.status, 200);
            assert.deepEqual(deleted, []);
        });

        it("DELETE removes the user's own file with the expense", async () => {
            const id = await attach(ownFileId);
            const { DELETE } = await import("../src/app/api/expenses/[id]/route");
            deleted = [];
            const res = await DELETE(new NextRequest(`http://localhost/api/expenses/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
            assert.equal(res.status, 200);
            assert.deepEqual(deleted, [ownFileId]);
        });

        it("DELETE keeps the expense when storage is down", async () => {
            const id = await attach("boom-file");
            const { DELETE } = await import("../src/app/api/expenses/[id]/route");
            const res = await DELETE(new NextRequest(`http://localhost/api/expenses/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
            assert.equal(res.status, 500);
            const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
            assert.equal((await getDesktopClients().databases.getDocument("rechly-db", "expenses", id)).$id, id);
        });
    });
});
