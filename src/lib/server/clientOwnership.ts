import type { Databases, Models } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";

/**
 * The client `clientId` when it exists and belongs to `ownerId`, otherwise null.
 *
 * The admin client reads every account's documents, so a client reference that
 * comes from a request body has to be checked against the session user before
 * it is stored. A backend failure other than "not found" is passed on.
 */
export async function findOwnedClient(
    databases: Pick<Databases, "getDocument">,
    ownerId: string,
    clientId: unknown,
): Promise<Models.DefaultDocument | null> {
    if (typeof clientId !== "string" || !clientId) return null;
    let client: Models.DefaultDocument;
    try {
        client = await databases.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, clientId);
    } catch (error) {
        if ((error as { code?: number })?.code === 404) return null;
        throw error;
    }
    return client.userId === ownerId ? client : null;
}
