import { loadReceipt, PackageError, type PackageBackend } from "@/lib/server/advisorPackage";

/** A receipt cannot be larger than what the upload takes. */
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

const refusal = (error: string, status: number) =>
    new Response(JSON.stringify({ error }), {
        status,
        headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
    });

/**
 * The stored receipt of one expense, for its owner.
 *
 * The file is read with the server key, so `loadReceipt` only hands it out when the expense
 * belongs to `userId` and the file itself lists read access for that user. The content type is
 * taken from the bytes, never from what the uploader claimed, and the answer is a download that
 * is not kept by caches.
 */
export async function receiptDownload(
    backend: Pick<PackageBackend, "storage">,
    userId: string,
    expense: Record<string, unknown>,
): Promise<Response> {
    let receipt;
    try {
        receipt = await loadReceipt(backend as PackageBackend, userId, expense, RECEIPT_MAX_BYTES);
    } catch (error) {
        if (error instanceof PackageError && error.status === 415) return refusal("Unsupported file type", 415);
        if (error instanceof PackageError && error.status === 413) return refusal("File too large", 413);
        return refusal("No receipt", 404);
    }
    const day = /^\d{4}-\d{2}-\d{2}/.exec(String(expense.date ?? ""))?.[0] ?? "";
    const fileName = ["Beleg", day, String(expense.$id ?? "").slice(-8)].filter(Boolean).join("-") + `.${receipt.extension}`;
    return new Response(Buffer.from(receipt.bytes), {
        status: 200,
        headers: {
            "Content-Type": receipt.mimeType,
            "Content-Length": String(receipt.bytes.length),
            "Content-Disposition": `attachment; filename="${fileName}"`,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    });
}
