// Operator-only, additive setup for the delivery of invoices through GTB (docs/GTB.md).
// Creates the collections gtb_access and gtb_deliveries and the bucket gtb_invoices from
// appwrite.config.json. Never touches existing data and is safe to run again.
//   node --env-file=.env.local scripts/migrate-gtb.mjs
// None of them gets permissions: only the server reads and writes them.
import { readFileSync } from "node:fs";
import { Client, Databases, Storage } from "node-appwrite";

const endpoint = process.env.APPWRITE_API_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Configure Appwrite endpoint, project and a scoped schema API key.");

const client = new Client().setEndpoint(endpoint).setProject(project).setKey(key);
const db = new Databases(client);
const storage = new Storage(client);
const DB = "rechly-db";
const config = JSON.parse(readFileSync(new URL("../appwrite.config.json", import.meta.url), "utf8"));

/** Runs a creation and accepts that the object already exists. */
async function ensure(name, create) {
    try {
        await create();
        console.log("created", name);
    } catch (error) {
        if (error.code !== 409) throw error;
    }
}

async function waitAvailable(collection, attribute) {
    for (let attempt = 0; attempt < 60; attempt++) {
        const { status } = await db.getAttribute(DB, collection, attribute);
        if (status === "available") return;
        if (["failed", "stuck"].includes(status)) throw new Error(`Attribute failed: ${collection}.${attribute}`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error(`Attribute still pending: ${collection}.${attribute}; rerun later.`);
}

for (const id of ["gtb_access", "gtb_deliveries"]) {
    const table = config.tables.find((entry) => entry.$id === id);
    await ensure(id, () => db.createCollection(DB, id, table.name, [], true));
    if ((await db.getCollection(DB, id)).$permissions.length) throw new Error(`${id} must not have collection-level permissions.`);
    for (const column of table.columns) {
        await ensure(`${id}.${column.key}`, () => column.type === "integer"
            ? db.createIntegerAttribute(DB, id, column.key, column.required, column.min, column.max)
            : db.createStringAttribute(DB, id, column.key, column.size, column.required));
        await waitAvailable(id, column.key);
    }
    for (const index of table.indexes) {
        await ensure(`${id}.${index.key}`, () => db.createIndex(DB, id, index.key, index.type, index.columns));
    }
}

const bucket = config.buckets.find((entry) => entry.$id === "gtb_invoices");
await ensure(bucket.$id, () => storage.createBucket(
    bucket.$id, bucket.name, [], true, true, bucket.maximumFileSize, bucket.allowedFileExtensions, undefined, true, true,
));
if ((await storage.getBucket(bucket.$id)).$permissions.length) throw new Error("gtb_invoices must not have permissions.");
console.log("GTB schema is ready.");
