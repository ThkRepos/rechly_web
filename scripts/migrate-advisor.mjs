// Operator-only, additive setup for the read-only tax adviser access.
// Creates the advisor_teams collection; never touches existing data and is
// safe to run again.
//   node --env-file=.env.local scripts/migrate-advisor.mjs
// Requires a key with databases/collections/attributes/indexes write scopes.
// Afterwards set NEXT_PUBLIC_RECHLY_ADVISOR_ENABLED=1 (see docs/STEUERBERATER.md
// for the scopes the server key needs at runtime).
//
// The collection maps an account owner to the Appwrite team that holds the
// owner's advisers. It gets NO permissions at all, on the collection or on
// its documents: only the server reads and writes it. This is what makes a
// team trustworthy, because any Appwrite user can create teams of their own.
import { Client, Databases } from "node-appwrite";

const endpoint = process.env.APPWRITE_API_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Configure Appwrite endpoint, project and a scoped schema API key.");

const client = new Client().setEndpoint(endpoint).setProject(project).setKey(key);
const db = new Databases(client);
const DB = "rechly-db";
const COLL = "advisor_teams";

try {
    await db.createCollection(DB, COLL, "Advisor teams", [], true);
    console.log("created collection", COLL);
} catch (error) {
    if (error.code !== 409) throw error;
}
const collection = await db.getCollection(DB, COLL);
if (collection.$permissions.length) {
    throw new Error(`${COLL} must not have collection-level permissions.`);
}

async function ensureString(name, size) {
    try {
        await db.createStringAttribute(DB, COLL, name, size, true);
        console.log(`${COLL}.${name}: created`);
    } catch (error) {
        if (error.code !== 409) throw error;
    }
    for (let attempt = 0; attempt < 60; attempt++) {
        const attribute = await db.getAttribute(DB, COLL, name);
        if (attribute.status === "available") return;
        if (["failed", "stuck"].includes(attribute.status)) throw new Error(`Attribute failed: ${COLL}.${name}`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error(`Attribute still pending: ${COLL}.${name}; rerun later.`);
}

await ensureString("userId", 36);
await ensureString("teamId", 36);

// One team per owner, and a team belongs to exactly one owner.
for (const [name, attributes] of [["userId_unique", ["userId"]], ["teamId_unique", ["teamId"]]]) {
    try {
        await db.createIndex(DB, COLL, name, "unique", attributes);
        console.log("created index", name);
    } catch (error) {
        if (error.code !== 409) throw error;
    }
}

console.log("Adviser migration complete. Set NEXT_PUBLIC_RECHLY_ADVISOR_ENABLED=1 to switch the access on.");
