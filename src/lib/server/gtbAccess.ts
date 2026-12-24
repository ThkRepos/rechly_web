import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { createSealKey, proveKey, publicKeyOf } from "@/lib/gtb/protocol";
import type { GtbAccess } from "@/lib/gtb/client";

/**
 * GTB access of one company: its seal ID and the private key belonging to the seal. The row has no
 * permissions, so only the server reads it, and the key is stored encrypted.
 */

type AccessDatabases = Pick<Databases, "getDocument" | "createDocument" | "updateDocument">;

function secret(): Buffer {
    const value = process.env.GTB_ACCESS_ENCRYPTION_SECRET?.trim();
    if (!value || value.length < 32) throw new Error("GTB_ACCESS_ENCRYPTION_SECRET needs at least 32 characters");
    return createHash("sha256").update(value).digest();
}

/** The user id is authenticated, so a row copied to another user does not open. */
export function encryptKey(userId: string, privateKey: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", secret(), iv);
    cipher.setAAD(Buffer.from(userId));
    const sealed = Buffer.concat([cipher.update(privateKey, "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), sealed].map((part) => part.toString("base64url")).join(".");
}

export function decryptKey(userId: string, stored: string): string {
    const [iv, tag, sealed] = stored.split(".").map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", secret(), iv, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(userId));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(sealed), decipher.final()]).toString("utf8");
}

async function row(databases: AccessDatabases, userId: string) {
    try {
        const doc = await databases.getDocument(DATABASE_ID, COLLECTIONS.GTB_ACCESS, userId);
        return doc.userId === userId ? (doc as unknown as { sealId?: string | null; encryptedKey: string }) : null;
    } catch (error) {
        if ((error as { code?: number })?.code === 404) return null;
        throw error;
    }
}

/** Null until a key exists and the seal ID is entered. */
export async function loadGtbAccess(databases: AccessDatabases, userId: string): Promise<GtbAccess | null> {
    const stored = await row(databases, userId);
    return stored?.sealId ? { sealId: stored.sealId, privateKey: decryptKey(userId, stored.encryptedKey) } : null;
}

/** What the settings show. Never the private key. */
export async function describeGtbAccess(databases: AccessDatabases, userId: string) {
    const stored = await row(databases, userId);
    return {
        sealId: stored?.sealId || null,
        publicKey: stored ? publicKeyOf(decryptKey(userId, stored.encryptedKey)) : null,
    };
}

/** Creates the key once. An existing one stays, because the seal is registered with it. */
export async function ensureGtbKey(databases: AccessDatabases, userId: string) {
    if (!(await row(databases, userId))) {
        try {
            await databases.createDocument(DATABASE_ID, COLLECTIONS.GTB_ACCESS, userId, {
                userId, encryptedKey: encryptKey(userId, createSealKey().privateKey),
            }, []);
        } catch (error) {
            if ((error as { code?: number })?.code !== 409) throw error;
        }
    }
    return describeGtbAccess(databases, userId);
}

/** Null for a text that is not a challenge of the seal register. The challenge names the seal, so it is stored too. */
export async function proveGtbKey(databases: AccessDatabases, userId: string, challenge: string) {
    const stored = await row(databases, userId);
    const result = stored && proveKey(decryptKey(userId, stored.encryptedKey), challenge);
    if (!result) return null;
    return { ...(await saveGtbSeal(databases, userId, result.sealId)), proof: result.proof };
}

export async function saveGtbSeal(databases: AccessDatabases, userId: string, sealId: string) {
    await databases.updateDocument(DATABASE_ID, COLLECTIONS.GTB_ACCESS, userId, { sealId });
    return describeGtbAccess(databases, userId);
}
