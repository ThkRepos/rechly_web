// Operator-only, additive setup for the read-only tax adviser access.
// Creates the advisor_access collection; never touches existing data and is
// safe to run again.
//   node --env-file=.env.local scripts/migrate-advisor.mjs
// Requires a key with databases/collections/attributes/indexes write scopes.
// Afterwards set NEXT_PUBLIC_RECHLY_ADVISOR_ENABLED=1 (see docs/STEUERBERATER.md
// for the scopes the server key needs at runtime).
//
// Each row is one invitation, request or access (owner → adviser). The
// collection gets NO permissions at all, on the collection or on its
// documents: only the server reads and writes it, and a row is the only
// thing that grants an adviser access.
//
// The collection advisor_teams of the first version (Appwrite Teams) is left
// as it is; Rechly no longer reads it and removes its rows when an account is
// deleted.
import { Client, Databases } from "node-appwrite";

const endpoint = process.env.APPWRITE_API_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Configure Appwrite endpoint, project and a scoped schema API key.");

const client = new Client().setEndpoint(endpoint).setProject(project).setKey(key);
const db = new Databases(client);
const DB = "rechly-db";
const COLL = "advisor_access";

try {
    await db.createCollection(DB, COLL, "Advisor access", [], true);
    console.log("created collection", COLL);
} catch (error) {
    if (error.code !== 409) throw error;
}
const collection = await db.getCollection(DB, COLL);
if (collection.$permissions.length) {
    throw new Error(`${COLL} must not have collection-level permissions.`);
}

async function waitAvailable(name) {
    for (let attempt = 0; attempt < 60; attempt++) {
        const attribute = await db.getAttribute(DB, COLL, name);
        if (attribute.status === "available") return;
        if (["failed", "stuck"].includes(attribute.status)) throw new Error(`Attribute failed: ${COLL}.${name}`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error(`Attribute still pending: ${COLL}.${name}; rerun later.`);
}

async function ensure(name, create) {
    try {
        await create();
        console.log(`${COLL}.${name}: created`);
    } catch (error) {
        if (error.code !== 409) throw error;
    }
    await waitAvailable(name);
}

const string = (name, size, required = false) => ensure(name, () => db.createStringAttribute(DB, COLL, name, size, required));

// Account owner, as in every other collection.
await string("userId", 36, true);
// Set once accepted (invitations) or from the start (requests).
await string("advisorUserId", 36);
// Invitations: the invited address. Requests and accesses: the adviser's address.
await string("email", 254, true);
// invited | requested | active
await string("status", 16, true);
// SHA-256 of the one-time invitation token; cleared on acceptance.
await string("tokenHash", 64);
// End of an open invitation or request (ISO time).
await string("pendingUntil", 32);
// Last day of the access (YYYY-MM-DD); empty: until removed.
await string("accessUntil", 10);
await string("acceptedAt", 32);
await string("firmName", 120);
// The adviser account was created by accepting this invitation.
await ensure("createdAccount", () => db.createBooleanAttribute(DB, COLL, "createdAccount", false, false));

for (const [name, attributes] of [
    ["userId_idx", ["userId"]],
    ["advisorUserId_idx", ["advisorUserId"]],
    ["tokenHash_idx", ["tokenHash"]],
    ["userId_advisorUserId_idx", ["userId", "advisorUserId"]],
    ["advisorUserId_status_idx", ["advisorUserId", "status"]],
]) {
    try {
        await db.createIndex(DB, COLL, name, "key", attributes);
        console.log("created index", name);
    } catch (error) {
        if (error.code !== 409) throw error;
    }
}

console.log("Adviser migration complete. Set NEXT_PUBLIC_RECHLY_ADVISOR_ENABLED=1 to switch the access on.");
