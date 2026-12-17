// Operator-only additive migration. Never expose schema changes as a public API.
// Adds the optional document options to user_company: accent colour, default
// intro/closing texts for invoices and offers, the payment term in days, and
// hideRechlyCredit (true = no "Erstellt mit Rechly" line on PDFs; missing = shown).
// The texts use size 20000 so Appwrite stores them as TEXT (not counted in the
// row size). Safe to re-run.
import { Client, Databases } from "node-appwrite";
const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Set Appwrite endpoint, project and scoped API key in the environment.");
const db = new Databases(new Client().setEndpoint(endpoint).setProject(project).setKey(key));
const database = "rechly-db";
const collection = "user_company";

const attributes = [
    { key: "accentColor", type: "string", create: () => db.createStringAttribute(database, collection, "accentColor", 7, false), minSize: 7 },
    ...["invoiceIntroText", "invoiceClosingText", "offerIntroText", "offerClosingText"].map((name) => ({
        key: name,
        type: "string",
        create: () => db.createStringAttribute(database, collection, name, 20000, false),
        minSize: 2000,
    })),
    { key: "paymentDays", type: "integer", create: () => db.createIntegerAttribute(database, collection, "paymentDays", false, 0, 365) },
    { key: "hideRechlyCredit", type: "boolean", create: () => db.createBooleanAttribute(database, collection, "hideRechlyCredit", false) },
];

for (const attribute of attributes) {
    try { await attribute.create(); }
    catch (error) { if (error.code !== 409) throw error; }
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
        const value = await db.getAttribute(database, collection, attribute.key);
        if (value.type !== attribute.type || value.required || (attribute.minSize && value.size < attribute.minSize)) {
            throw new Error(`Incompatible attribute: ${collection}.${attribute.key}`);
        }
        if (value.status === "available") { ready = true; break; }
        if (value.status === "failed" || value.status === "stuck") throw new Error(`Attribute creation failed: ${collection}.${attribute.key}`);
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    if (!ready) throw new Error(`Attribute still pending: ${collection}.${attribute.key}; retry later.`);
    console.log(`${collection}.${attribute.key}: ready`);
}
