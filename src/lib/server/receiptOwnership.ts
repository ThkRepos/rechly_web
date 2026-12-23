import { Permission, Role, type Storage } from "node-appwrite";

export const RECEIPTS_BUCKET = "receipts";

// Appwrite's id format. The SDK places a file id into the request path as it is,
// so any other value must be turned away before a storage call is made with it.
const FILE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;

/**
 * Whether `fileId` names a file in the receipts bucket that `userId` may read.
 *
 * Receipt file ids reach the server from request bodies and from stored expenses, and the
 * admin API key can read and delete every tenant's files. Call this before storing such an
 * id and before using one with the admin client. The receipt upload route grants
 * `read("user:<id>")` to the uploader, which is what is checked here.
 *
 * A file that does not exist is not owned. Any other storage error is thrown: the caller
 * must fail rather than guess.
 */
export async function isOwnReceiptFile(storage: Pick<Storage, "getFile">, userId: string, fileId: unknown): Promise<boolean> {
    if (!userId || typeof fileId !== "string" || !FILE_ID.test(fileId)) return false;
    let file;
    try {
        file = await storage.getFile(RECEIPTS_BUCKET, fileId);
    } catch (error) {
        if ((error as { code?: unknown } | null)?.code === 404) return false;
        throw error;
    }
    return file.$id === fileId && Array.isArray(file.$permissions) && file.$permissions.includes(Permission.read(Role.user(userId)));
}
