import { createHash } from "node:crypto";
import type { Databases, Models } from "node-appwrite";
import { DATABASE_ID } from "@/lib/appwrite-server";

/**
 * Optional `Idempotency-Key` header on creating requests.
 *
 * A client that cannot tell whether its request arrived (lost connection,
 * timeout) sends the same request again with the same key and gets the
 * record of the first attempt instead of a second one. The key is turned
 * into the document id, so no extra table is needed: creating the same id
 * twice is refused by the database, and the existing document is returned.
 *
 * Requests without the header behave exactly as before.
 */
export const IDEMPOTENCY_HEADER = "Idempotency-Key";

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

export class IdempotencyKeyError extends Error {
    constructor() {
        super("Idempotency-Key: 8 bis 128 Zeichen aus Buchstaben, Ziffern, Punkt, Doppelpunkt, Binde- und Unterstrich.");
        this.name = "IdempotencyKeyError";
    }
}

/** The key of a request, `null` when none was sent. A malformed key throws. */
export function readIdempotencyKey(request: { headers: { get(name: string): string | null } }): string | null {
    const raw = request.headers.get(IDEMPOTENCY_HEADER);
    if (raw === null) return null;
    const key = raw.trim();
    if (!KEY_PATTERN.test(key)) throw new IdempotencyKeyError();
    return key;
}

/**
 * Document id for one user's key: 32 hex characters, a valid Appwrite id.
 * The user id is part of it, so the same key of two users never meets, and
 * `scope` keeps an invoice and a customer created with the same key apart.
 * `part` numbers the lines of a document.
 */
export function idempotentId(userId: string, scope: string, key: string, part: string | number = ""): string {
    return createHash("sha256").update([userId, scope, key, String(part)].join("\n")).digest("hex").slice(0, 32);
}

const isConflict = (error: unknown): boolean => (error as { code?: number })?.code === 409;
const isNotFound = (error: unknown): boolean => (error as { code?: number })?.code === 404;

/** The user's own document with this id, or `null` when there is none. */
export async function findOwnDocument(
    databases: Databases,
    collection: string,
    id: string,
    userId: string,
): Promise<Models.DefaultDocument | null> {
    try {
        const doc = await databases.getDocument<Models.DefaultDocument>(DATABASE_ID, collection, id);
        return doc.userId === userId ? doc : null;
    } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
    }
}

/**
 * Runs `create`. When the id came from a key and the document already
 * exists, the existing document is returned instead (`repeated: true`).
 * Any other error, and a conflict that is not about this id, is thrown.
 */
export async function createOnce<T extends Models.Document = Models.DefaultDocument>(
    databases: Databases,
    collection: string,
    id: string,
    userId: string,
    keyed: boolean,
    create: () => Promise<T>,
): Promise<{ doc: T; repeated: boolean }> {
    try {
        return { doc: await create(), repeated: false };
    } catch (error) {
        if (!keyed || !isConflict(error)) throw error;
        const existing = await findOwnDocument(databases, collection, id, userId);
        if (!existing) throw error;
        return { doc: existing as unknown as T, repeated: true };
    }
}

/** True when a document was not changed since it was created. */
export function untouchedSinceCreation(doc: { $createdAt?: string; $updatedAt?: string }): boolean {
    return Boolean(doc.$createdAt) && doc.$createdAt === doc.$updatedAt;
}
