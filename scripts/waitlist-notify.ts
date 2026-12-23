// Operator-only: one-time "sign-ups are open again" mail to everyone on the confirmed waitlist,
// each with a personal removal link. Dry run by default; --send really sends.
// Usage: APPWRITE_API_ENDPOINT=... APPWRITE_PROJECT_ID=... APPWRITE_API_KEY=... MCP_FILE_SIGNING_SECRET=... \
//        RESEND_API_KEY=... [RESEND_FROM_EMAIL=...] npx tsx scripts/waitlist-notify.ts [--send]
// After sending, each notified address is deleted from the list (the privacy policy promises one mail only).
import { Client, Databases, Query } from "node-appwrite";
import { resendSender } from "../src/lib/termine/notify";
import { signWaitlistToken, UNSUBSCRIBE_TTL_MS, waitlistOpenEmail, WAITLIST_COLLECTION } from "../src/lib/server/waitlist";

const endpoint = process.env.APPWRITE_API_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const project = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const key = process.env.APPWRITE_API_KEY;
const secret = process.env.MCP_FILE_SIGNING_SECRET || key;
const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://rechly.de").replace(/\/+$/, "");
const send = process.argv.includes("--send");
if (!endpoint || !project || !key || !secret) throw new Error("Configure Appwrite endpoint, project, API key and signing secret.");

const db = new Databases(new Client().setEndpoint(endpoint).setProject(project).setKey(key));
const sender = send ? resendSender(process.env.RESEND_API_KEY, process.env.RESEND_FROM_EMAIL || "Rechly <no-reply@rechly.de>") : null;

let sent = 0;
let failed = 0;
let seen = 0;
for (;;) {
    const page = await db.listDocuments("rechly-db", WAITLIST_COLLECTION, [Query.limit(100)]);
    if (page.documents.length === 0) break;
    let progressed = false;
    for (const doc of page.documents) {
        seen++;
        const email = String(doc.email);
        if (!sender) { console.log("dry run: would send to", email.replace(/^(.).*(@.*)$/, "$1***$2")); continue; }
        try {
            const token = signWaitlistToken(secret, "unsubscribe", email, Date.now() + UNSUBSCRIBE_TTL_MS);
            await sender.send(waitlistOpenEmail(email, `${siteUrl}/api/waitlist/unsubscribe?token=${encodeURIComponent(token)}`));
            await db.deleteDocument("rechly-db", WAITLIST_COLLECTION, doc.$id);
            sent++;
            progressed = true;
        } catch (error) {
            failed++;
            console.error("failed for", doc.$id, error instanceof Error ? error.message : "unknown");
        }
    }
    if (!sender || !progressed) break; // dry run reads one page; stop if nothing could be sent
}
console.log(send ? `sent ${sent}, failed ${failed}` : `dry run: ${seen} address(es) on the first page`);
