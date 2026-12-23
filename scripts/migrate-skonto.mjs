// Operator-only additive migration. Never expose schema changes as a public API.
// Adds three optional attributes to invoices: `skontoPercent` and `skontoDays`
// (the early payment discount an invoice grants) and `skontoTaken` (the amount
// the customer deducted when paying). Safe to re-run. Until it has run,
// invoices without Skonto work as before; saving one with Skonto is refused
// with a clear message.
import { Client, Databases } from "node-appwrite";
const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
if (!endpoint || !project || !key) throw new Error("Set Appwrite endpoint, project and scoped API key in the environment.");
const db = new Databases(new Client().setEndpoint(endpoint).setProject(project).setKey(key));
// skontoPercent comes last: once it exists, the other two are there as well.
const attributes = [
    ["skontoTaken", "double", () => db.createFloatAttribute("rechly-db", "invoices", "skontoTaken", false)],
    ["skontoDays", "integer", () => db.createIntegerAttribute("rechly-db", "invoices", "skontoDays", false)],
    ["skontoPercent", "double", () => db.createFloatAttribute("rechly-db", "invoices", "skontoPercent", false)],
];
for (const [name, type, create] of attributes) {
    try { await create(); }
    catch (error) { if (error.code !== 409) throw error; }
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
        const value = await db.getAttribute("rechly-db", "invoices", name);
        if (value.type !== type || value.required) throw new Error(`Incompatible attribute: invoices.${name}`);
        if (value.status === "available") { ready = true; break; }
        if (value.status === "failed" || value.status === "stuck") throw new Error(`Attribute creation failed: invoices.${name}`);
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    if (!ready) throw new Error(`Attribute still pending: invoices.${name}; retry later.`);
    console.log(`invoices.${name}: ready`);
}
