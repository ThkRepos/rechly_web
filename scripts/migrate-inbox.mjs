// Operator-only, additive setup for the e-invoice inbox and archive.
// Creates the incoming_invoices collection and storage bucket; never touches
// existing data and is safe to run again.
//   node --env-file=.env.local scripts/migrate-inbox.mjs
// Requires a key with databases/collections/attributes/indexes and
// buckets write scopes. Afterwards set NEXT_PUBLIC_RECHLY_INBOX_ENABLED=1.
//
// Collection and bucket get NO collection- or bucket-level permissions.
// Each document and file carries a read permission for its owner only, so
// no client can change or delete an archived original; writes go through
// the server (src/lib/server/inbox.ts).
import { Client, Compression, Databases, Storage } from "node-appwrite";

const endpoint = process.env.APPWRITE_API_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Configure Appwrite endpoint, project and a scoped schema API key.");

const client = new Client().setEndpoint(endpoint).setProject(project).setKey(key);
const db = new Databases(client);
const storage = new Storage(client);
const DB = "rechly-db";
const COLL = "incoming_invoices";
const BUCKET = "incoming_invoices";
const MAX_FILE_BYTES = 10 * 1024 * 1024;

try {
    await db.createCollection(DB, COLL, "Incoming invoices", [], true);
    console.log("created collection", COLL);
} catch (error) {
    if (error.code !== 409) throw error;
}
const collection = await db.getCollection(DB, COLL);
if (!collection.documentSecurity || collection.$permissions.length) {
    throw new Error(`${COLL} must use document security with no collection-level permissions.`);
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
const float = (name) => ensure(name, () => db.createFloatAttribute(DB, COLL, name, false));

await string("userId", 36, true);
await string("status", 16, true);
await string("source", 16, true);
await string("receivedAt", 32, true);
await string("retentionUntil", 10, true);
await string("fileId", 36, true);
await string("fileName", 255, true);
await string("mimeType", 64, true);
await ensure("sizeBytes", () => db.createIntegerAttribute(DB, COLL, "sizeBytes", true));
await string("sha256", 64, true);
await ensure("isEInvoice", () => db.createBooleanAttribute(DB, COLL, "isEInvoice", true));
await string("formatLabel", 120, true);
await string("profile", 32);
await string("sellerName", 300);
await string("sellerVatId", 32);
await string("buyerName", 300);
await string("invoiceNumber", 120);
await string("issueDate", 10);
await string("dueDate", 10);
await string("currency", 3);
await float("totalNet");
await float("totalVat");
await float("totalGross");
await string("iban", 34);
await string("paymentReference", 300);
await string("detailsJson", 200000);
await string("validationStatus", 16, true);
await string("validationJson", 200000);
await string("expenseId", 36);
await string("duplicateOfId", 36);
await string("note", 1000);

async function ensureIndex(name, attributes) {
    try {
        await db.createIndex(DB, COLL, name, "key", attributes);
        console.log("created index", name);
    } catch (error) {
        if (error.code !== 409) throw error;
    }
}
await ensureIndex("userId_idx", ["userId"]);
await ensureIndex("userId_sha256_idx", ["userId", "sha256"]);
await ensureIndex("userId_invoiceNumber_idx", ["userId", "invoiceNumber"]);

try {
    await storage.createBucket({
        bucketId: BUCKET,
        name: "Incoming invoices",
        permissions: [],
        fileSecurity: true,
        enabled: true,
        maximumFileSize: MAX_FILE_BYTES,
        allowedFileExtensions: ["pdf", "xml"],
        compression: Compression.None,
        encryption: true,
        antivirus: false,
    });
    console.log("created bucket", BUCKET);
} catch (error) {
    if (error.code !== 409) throw error;
}
const bucket = await storage.getBucket(BUCKET);
if (!bucket.fileSecurity || bucket.$permissions.length) {
    throw new Error(`${BUCKET} must use file security with no bucket-level permissions.`);
}

console.log("Inbox migration complete. Set NEXT_PUBLIC_RECHLY_INBOX_ENABLED=1 to switch the module on.");
