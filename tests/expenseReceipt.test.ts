import { before, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

type Module = typeof import("../src/lib/server/expenseReceipt");
let receipts: Module;

const OWNER = "owner-1";
const OTHER = "owner-2";
const bytes = (text: string) => new TextEncoder().encode(text);
const PDF = bytes("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9]);
const HTML = bytes("<!doctype html><script>alert(1)</script>");

/** Storage with per-file permissions, like Appwrite. It counts what was downloaded. */
class MemoryStorage {
    files = new Map<string, { bytes: Uint8Array; permissions: string[] }>();
    downloads: string[] = [];
    put(id: string, data: Uint8Array, owner: string) {
        this.files.set(id, { bytes: data, permissions: [`read("user:${owner}")`, `delete("user:${owner}")`] });
    }
    async getFile(_bucket: string, id: string) {
        const file = this.files.get(id);
        if (!file) throw Object.assign(new Error("File not found"), { code: 404 });
        return { $id: id, sizeOriginal: file.bytes.length, $permissions: file.permissions };
    }
    async getFileDownload(_bucket: string, id: string): Promise<ArrayBuffer> {
        this.downloads.push(id);
        const file = this.files.get(id);
        if (!file) throw Object.assign(new Error("File not found"), { code: 404 });
        return file.bytes.buffer.slice(file.bytes.byteOffset, file.bytes.byteOffset + file.bytes.byteLength) as ArrayBuffer;
    }
}

const expense = (over: Record<string, unknown> = {}) => ({
    $id: "exp0000000000000001",
    userId: OWNER,
    date: "2026-12-15T00:00:00.000+00:00",
    receiptFileId: "file1",
    ...over,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const backend = (storage: MemoryStorage) => ({ storage }) as any;

before(async () => {
    receipts = await import("../src/lib/server/expenseReceipt");
});

describe("GET /api/expenses/[id]/receipt", () => {
    it("answers the owner with the file itself, typed by its content", async () => {
        const storage = new MemoryStorage();
        storage.put("file1", JPEG, OWNER);
        const answer = await receipts.receiptDownload(backend(storage), OWNER, expense());
        assert.equal(answer.status, 200);
        assert.equal(answer.headers.get("content-type"), "image/jpeg");
        assert.equal(answer.headers.get("content-length"), String(JPEG.length));
        assert.equal(answer.headers.get("content-disposition"), 'attachment; filename="Beleg-2026-12-15-00000001.jpg"');
        assert.equal(answer.headers.get("x-content-type-options"), "nosniff");
        assert.equal(answer.headers.get("cache-control"), "private, no-store");
        assert.deepEqual(new Uint8Array(await answer.arrayBuffer()), JPEG);

        storage.put("file2", PDF, OWNER);
        const pdf = await receipts.receiptDownload(backend(storage), OWNER, expense({ receiptFileId: "file2" }));
        assert.equal(pdf.headers.get("content-type"), "application/pdf");
        assert.match(pdf.headers.get("content-disposition") ?? "", /\.pdf"$/);
    });

    it("hands nothing to anyone but the owner, and downloads nothing for them", async () => {
        const storage = new MemoryStorage();
        storage.put("file1", JPEG, OWNER);
        // Somebody else's expense.
        const stranger = await receipts.receiptDownload(backend(storage), OTHER, expense());
        assert.equal(stranger.status, 404);
        // An own expense that points at somebody else's file: the file reference is user input.
        const borrowed = await receipts.receiptDownload(backend(storage), OTHER, expense({ userId: OTHER }));
        assert.equal(borrowed.status, 404);
        assert.deepEqual(await borrowed.json(), { error: "No receipt" });
        assert.deepEqual(storage.downloads, []);
    });

    it("answers 404 without a receipt, with a missing file and with a file reference that is no id", async () => {
        const storage = new MemoryStorage();
        for (const receiptFileId of [null, "", "gone", "../../etc/passwd"]) {
            const answer = await receipts.receiptDownload(backend(storage), OWNER, expense({ receiptFileId }));
            assert.equal(answer.status, 404, String(receiptFileId));
        }
    });

    it("does not serve a file that is neither a picture nor a PDF", async () => {
        const storage = new MemoryStorage();
        storage.put("file1", HTML, OWNER);
        const answer = await receipts.receiptDownload(backend(storage), OWNER, expense());
        assert.equal(answer.status, 415);
        assert.equal(answer.headers.get("content-type"), "application/json");
    });

    it("does not download a file larger than an upload can be", async () => {
        const storage = new MemoryStorage();
        storage.put("file1", JPEG, OWNER);
        storage.getFile = async (_bucket: string, id: string) => ({
            $id: id,
            sizeOriginal: receipts.RECEIPT_MAX_BYTES + 1,
            $permissions: [`read("user:${OWNER}")`],
        });
        const answer = await receipts.receiptDownload(backend(storage), OWNER, expense());
        assert.equal(answer.status, 413);
        assert.deepEqual(storage.downloads, []);
    });
});
