// Operator-only, additive setup: creates the `signup_waitlist` table used by the
// "tell me when sign-ups are open again" list. Never touches existing tables.
// Usage: APPWRITE_API_ENDPOINT=... APPWRITE_API_KEY=<scoped schema key> node scripts/migrate-waitlist.mjs
import { Client, Databases } from "node-appwrite";
const endpoint = process.env.APPWRITE_API_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Configure Appwrite endpoint, project and a scoped schema API key.");
const db = new Databases(new Client().setEndpoint(endpoint).setProject(project).setKey(key));
const database = "rechly-db";
const table = "signup_waitlist";

try {
    // No collection-level permissions and no document security: only the server key can read it.
    await db.createCollection(database, table, "Sign-up waitlist", [], false);
    console.log("created table", table);
} catch (error) {
    if (error.code !== 409) throw error;
}
const existing = await db.getCollection(database, table);
if (existing.$permissions.length) throw new Error(`${table} must have no collection-level permissions.`);

async function ensureString(attribute, size) {
    try { await db.createStringAttribute(database, table, attribute, size, true); }
    catch (error) { if (error.code !== 409) throw error; }
    for (let i = 0; i < 90; i++) {
        const attr = await db.getAttribute(database, table, attribute);
        if (attr.type !== "string") throw new Error(`Incompatible attribute ${table}.${attribute}.`);
        if (attr.status === "available") return;
        if (["failed", "stuck"].includes(attr.status)) throw new Error(`Attribute failed: ${table}.${attribute}.`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error(`Attribute still pending: ${table}.${attribute}; retry later.`);
}
await ensureString("email", 254);
await ensureString("confirmedAt", 40);
console.log(`${table}: ready`);
