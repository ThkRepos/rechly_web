import { type Account, type Databases, type Storage, type Teams, type Users, type Models, Query, Permission, Role } from "node-appwrite";
import { allDocuments } from "./pagination";
import { isAppwriteId } from "./appwriteId";

const database = "rechly-db";
const children: Record<string, [string, string]> = {
    invoices: ["invoice_items", "invoiceId"],
    offers: ["offer_items", "offerId"],
    recurring_invoices: ["recurring_invoice_items", "recurringInvoiceId"],
};
const collections = [
    "advisor_access",
    "advisor_teams",
    "termine_tokens",
    "termine_outbox",
    "termine_audit",
    "termine_reservations",
    "termine_appointments",
    "termine_blocks",
    "termine_hours",
    "termine_staff",
    "termine_services",
    "termine_customers",
    "termine_slugs",
    "termine_settings",
    "workspace_records",
    "incoming_invoices",
    "invoices",
    "offers",
    "recurring_invoices",
    "dunning_notices",
    "expenses",
    "bank_transactions",
    "products",
    "clients",
    "user_company",
];
/** Rows only the server can read (no user permissions), keyed by userId. */
const serverOnlyCollections = ["mcp_tokens", "mcp_audit", "gtb_deliveries", "gtb_access"];
type Backend = {
    databases: Databases;
    storage: Storage;
    users: Users;
    /** Appwrite Teams, to remove the team behind a tax adviser access. */
    teams?: Pick<Teams, "delete">;
    sessionFallback?: {
        account: Account;
        databases: Databases;
        storage: Storage;
    };
};
const errorType = (error: unknown) => (error as { type?: string })?.type;
const isScopeError = (error: unknown) =>
    ["general_unauthorized_scope", "user_unauthorized"].includes(errorType(error) || "");
const isMissingCollection = (error: unknown) =>
    ["collection_not_found", "table_not_found"].includes(errorType(error) || "");

async function deleteIfPresent(action: () => Promise<unknown>, fallback?: () => Promise<unknown>) {
    try {
        await action();
    } catch (error) {
        if (isScopeError(error) && fallback) {
            try {
                await fallback();
                return;
            } catch (fallbackError) {
                if (!["document_not_found", "storage_file_not_found", "user_unauthorized"].includes(errorType(fallbackError) || "")) {
                    throw fallbackError;
                }
                return;
            }
        }
        if (!["document_not_found", "storage_file_not_found"].includes(errorType(error) || "")) throw error;
    }
}

/** Never accepts a browser-supplied account ID. Caller must authenticate first.
 * Identity deletion is last: failed cleanup leaves the login available for retry.
 */
export async function eraseAccountData({ databases, storage, users, teams, sessionFallback }: Backend, userId: string) {
    // Preflight authentication/key scope before any data deletion.
    try {
        await users.get(userId);
    } catch (error) {
        if (!isScopeError(error) || !sessionFallback) throw error;
    }

    type OwnedDocument = Models.Document & { userId: string; receiptFileId?: string; fileId?: string; teamId?: string };
    const records = new Map<string, OwnedDocument[]>();
    for (const collection of collections) {
        try {
            const listFn = async (q: string[]) => {
                try {
                    return await databases.listDocuments<OwnedDocument>(database, collection, q);
                } catch (err) {
                    if (isScopeError(err) && sessionFallback) {
                        return await sessionFallback.databases.listDocuments<OwnedDocument>(database, collection, q);
                    }
                    throw err;
                }
            };
            records.set(collection, await allDocuments(listFn, [Query.equal("userId", userId)]));
        } catch (error) {
            // Optional feature collections may not have been provisioned.
            if (!isMissingCollection(error) || ["clients", "invoices", "user_company", "products"].includes(collection)) throw error;
        }
    }

    // Tax adviser access held by this user as the adviser: the rows belong to the
    // account owners (userId), so they are not in the lists above.
    try {
        const adviserRows = await allDocuments(
            (q) => databases.listDocuments(database, "advisor_access", q),
            [Query.equal("advisorUserId", userId)],
        );
        for (const row of adviserRows) {
            if (row.advisorUserId !== userId) throw new Error("Account deletion ownership mismatch");
            await deleteIfPresent(() => databases.deleteDocument(database, "advisor_access", row.$id));
        }
    } catch (error) {
        if (!isMissingCollection(error) && !isScopeError(error)) throw error;
    }

    // Include replaced/unattached uploads. Do not trust receiptFileId references with admin key:
    // a malformed reference must never delete another tenant's file.
    let filesListed = false;
    let files: Awaited<ReturnType<Storage["listFiles"]>>["files"] = [];
    try {
        files = await allDocuments(async q => ({ documents: (await storage.listFiles("receipts", q)).files }), []);
        filesListed = true;
    } catch (error) {
        if (errorType(error) !== "storage_bucket_not_found" && !(isScopeError(error) && sessionFallback)) {
            throw error;
        }
    }

    if (filesListed) {
        const ownerPermission = Permission.delete(Role.user(userId));
        for (const file of files.filter(file => file.$permissions.includes(ownerPermission))) {
            await deleteIfPresent(
                () => storage.deleteFile("receipts", file.$id),
                sessionFallback ? () => sessionFallback.storage.deleteFile("receipts", file.$id) : undefined,
            );
        }
    } else if (sessionFallback) {
        // Session client enforces user's own delete permission in Appwrite Storage
        for (const expense of records.get("expenses") || []) {
            if (expense.userId === userId && isAppwriteId(expense.receiptFileId)) {
                await deleteIfPresent(() => sessionFallback.storage.deleteFile("receipts", expense.receiptFileId!));
            }
        }
    }

    for (const [collection, documents] of records) {
        for (const document of documents) {
            if (document.userId !== userId) throw new Error("Account deletion ownership mismatch");
            // Archived incoming invoices: these documents are written by the server only
            // (owners have read permission, nothing else), so the file reference is trusted.
            if (collection === "incoming_invoices" && typeof document.fileId === "string" && document.fileId) {
                const fileId = document.fileId;
                await deleteIfPresent(() => storage.deleteFile("incoming_invoices", fileId));
            }
            // Tax adviser access: the record below is what grants access, so deleting it
            // ends every adviser's access. Removing the Appwrite team as well is best effort.
            if (collection === "advisor_teams" && teams && isAppwriteId(document.teamId)) {
                await teams.delete(document.teamId).catch(() => undefined);
            }
            const child = children[collection];
            if (child) {
                const listChildFn = async (q: string[]) => {
                    try {
                        return await databases.listDocuments(database, child[0], q);
                    } catch (err) {
                        if (isScopeError(err) && sessionFallback) {
                            return await sessionFallback.databases.listDocuments(database, child[0], q);
                        }
                        throw err;
                    }
                };
                const items = await allDocuments(listChildFn, [Query.equal(child[1], document.$id)]);
                for (const item of items) {
                    await deleteIfPresent(
                        () => databases.deleteDocument(database, child[0], item.$id),
                        sessionFallback ? () => sessionFallback.databases.deleteDocument(database, child[0], item.$id) : undefined,
                    );
                }
            }
            await deleteIfPresent(
                () => databases.deleteDocument(database, collection, document.$id),
                sessionFallback ? () => sessionFallback.databases.deleteDocument(database, collection, document.$id) : undefined,
            );
        }
    }

    // AI connections (MCP): access tokens and the log of tool calls. Both collections
    // are server-only, so only the admin client can see them; without a server key
    // there is nothing the user could read or delete here.
    for (const collection of serverOnlyCollections) {
        let rows: Models.Document[] = [];
        try {
            rows = await allDocuments(
                (q) => databases.listDocuments(database, collection, q),
                [Query.equal("userId", userId)],
            );
        } catch (error) {
            if (isMissingCollection(error) || isScopeError(error)) continue;
            throw error;
        }
        for (const row of rows) {
            if ((row as Models.Document & { userId?: string }).userId !== userId) {
                throw new Error("Account deletion ownership mismatch");
            }
            // PDFs sent through GTB. Only the server writes these rows, so the reference is trusted.
            const fileId = (row as Models.Document & { fileId?: string }).fileId;
            if (collection === "gtb_deliveries" && fileId) {
                await deleteIfPresent(() => storage.deleteFile("gtb_invoices", fileId));
            }
            await deleteIfPresent(() => databases.deleteDocument(database, collection, row.$id));
        }
    }

    // Appwrite Users.delete removes the actual identity and its preferences,
    // including saved AI credentials.
    try {
        await users.delete(userId);
    } catch (error) {
        if (isScopeError(error) && sessionFallback) {
            await sessionFallback.account.updatePrefs({});
            await sessionFallback.account.updateStatus();
            try {
                await sessionFallback.account.deleteSessions();
            } catch {
                // Session already invalidated by updateStatus
            }
            return;
        }
        throw error;
    }
}
