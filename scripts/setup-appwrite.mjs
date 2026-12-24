// Operator-only: prepares an empty self-hosted Appwrite 1.8.1 for Rechly without its console.
//   APPWRITE_API_ENDPOINT=http://appwrite/v1 APPWRITE_PROJECT_ID=rechly node scripts/setup-appwrite.mjs project
//   APPWRITE_API_ENDPOINT=... APPWRITE_PROJECT_ID=... APPWRITE_API_KEY=... node scripts/setup-appwrite.mjs schema
// project  creates the console owner, the project and a server key, and prints APPWRITE_API_KEY once to standard output.
//          Needs APPWRITE_OWNER_EMAIL and APPWRITE_OWNER_PASSWORD. An existing project is left as it is.
// schema   creates the database, tables, columns, indexes and buckets of appwrite.config.json. Additive, safe to run again.
//          Run scripts/migrate-inbox.mjs afterwards for the inbox.
import { readFileSync } from "node:fs";
import { Client, Databases, Storage } from "node-appwrite";

const required = (name) => process.env[name] || (() => { throw new Error(`${name} is missing`); })();
const endpoint = required("APPWRITE_API_ENDPOINT").replace(/\/+$/, "");
const project = required("APPWRITE_PROJECT_ID");
const DB = "rechly-db";
const SCOPES = [
    "users.read", "users.write", "sessions.write", "teams.read", "teams.write", "databases.read", "databases.write",
    "collections.read", "collections.write", "attributes.read", "attributes.write", "indexes.read", "indexes.write",
    "documents.read", "documents.write", "buckets.read", "buckets.write", "files.read", "files.write",
];

/** The server SDK has no console calls. */
async function consoleCall(method, path, { body, cookie, accept = [] } = {}) {
    const answer = await fetch(endpoint + path, {
        method, body: body && JSON.stringify(body), redirect: "error",
        headers: { "Content-Type": "application/json", "X-Appwrite-Project": "console", ...(cookie && { Cookie: cookie }) },
    });
    if (!answer.ok && !accept.includes(answer.status)) throw new Error(`${method} ${path}: ${answer.status} ${(await answer.json().catch(() => ({}))).type ?? ""}`);
    return answer;
}

async function createProject() {
    const email = required("APPWRITE_OWNER_EMAIL");
    const password = required("APPWRITE_OWNER_PASSWORD");
    // Refused once the owner exists, because _APP_CONSOLE_WHITELIST_ROOT allows only one.
    await consoleCall("POST", "/account", { body: { userId: "owner", email, password, name: "Rechly" }, accept: [401, 409, 501] });
    const session = await consoleCall("POST", "/account/sessions/email", { body: { email, password } });
    const cookie = session.headers.getSetCookie().map((entry) => entry.split(";")[0]).join("; ");
    const known = await consoleCall("GET", `/projects/${project}`, { cookie, accept: [404] });
    if (known.ok) {
        console.error("The project exists already, no new key was created.");
        return;
    }
    await consoleCall("POST", "/teams", { cookie, body: { teamId: "rechly", name: "Rechly" }, accept: [409] });
    await consoleCall("POST", "/projects", { cookie, body: { projectId: project, name: "Rechly", teamId: "rechly", region: "default" } });
    const key = await (await consoleCall("POST", `/projects/${project}/keys`, { cookie, body: { name: "server", scopes: SCOPES } })).json();
    console.log(`APPWRITE_API_KEY=${key.secret}`);
}

async function createSchema() {
    const client = new Client().setEndpoint(endpoint).setProject(project).setKey(required("APPWRITE_API_KEY"));
    const db = new Databases(client);
    const storage = new Storage(client);
    const config = JSON.parse(readFileSync(new URL("../appwrite.config.json", import.meta.url), "utf8"));

    const ensure = async (name, create) => {
        try {
            await create();
            console.log("created", name);
        } catch (error) {
            if (error.code !== 409) throw new Error(`${name}: ${error.message}`);
        }
    };
    const available = async (name, read) => {
        for (let attempt = 0; attempt < 120; attempt++) {
            const { status, error } = await read();
            if (status === "available") return;
            if (["failed", "stuck"].includes(status)) throw new Error(`${name} failed: ${error}`);
            await new Promise((resolve) => setTimeout(resolve, 500));
        }
        throw new Error(`${name} is still pending, run again later.`);
    };
    const column = (table, { key, type, format, required: needed, size, min, max, elements, array, default: value }) => {
        const preset = value ?? undefined;
        if (format === "enum") return db.createEnumAttribute(DB, table, key, elements, needed, preset, array);
        // Without the limits of the type itself, which JSON cannot hold exactly.
        const limit = (bound) => (bound == null || Math.abs(bound) > Number.MAX_SAFE_INTEGER ? undefined : bound);
        switch (type) {
            case "string": return db.createStringAttribute(DB, table, key, size, needed, preset, array);
            case "integer": return db.createIntegerAttribute(DB, table, key, needed, limit(min), limit(max), preset, array);
            case "double": return db.createFloatAttribute(DB, table, key, needed, limit(min), limit(max), preset, array);
            case "boolean": return db.createBooleanAttribute(DB, table, key, needed, preset, array);
            case "datetime": return db.createDatetimeAttribute(DB, table, key, needed, preset, array);
            default: throw new Error(`Unknown column type ${type} in ${table}.${key}`);
        }
    };

    await ensure(DB, () => db.create(DB, DB));
    for (const { $id: table, name, $permissions, rowSecurity, columns, indexes } of config.tables) {
        await ensure(table, () => db.createCollection(DB, table, name, $permissions, rowSecurity));
        for (const entry of columns) await ensure(`${table}.${entry.key}`, () => column(table, entry));
        for (const { key } of columns) await available(`${table}.${key}`, () => db.getAttribute(DB, table, key));
        for (const { key, type, columns: keys, orders } of indexes) {
            await ensure(`${table}.${key}`, () => db.createIndex(DB, table, key, type, keys, orders));
            await available(`${table}.${key}`, () => db.getIndex(DB, table, key));
        }
    }
    for (const bucket of config.buckets) {
        // Rechly checks uploads itself. Without a scanner Appwrite would refuse every file.
        await ensure(`bucket ${bucket.$id}`, () => storage.createBucket(bucket.$id, bucket.name, bucket.$permissions, bucket.fileSecurity,
            bucket.enabled, bucket.maximumFileSize, bucket.allowedFileExtensions, bucket.compression, bucket.encryption, false));
    }
    console.log("Schema is ready.");
}

const commands = { project: createProject, schema: createSchema };
const command = commands[process.argv[2]];
if (!command) throw new Error("Usage: setup-appwrite.mjs <project|schema>");
await command();
