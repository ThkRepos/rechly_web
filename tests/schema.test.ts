import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync("appwrite.config.json", "utf8")) as {
    tables: Array<{
        $id: string;
        $permissions?: string[];
        rowSecurity?: boolean;
        columns: Array<{ key: string; type: string; required: boolean; size?: number; default?: unknown }>;
        indexes?: Array<{ key: string; columns: string[] }>;
    }>;
    buckets?: Array<{ $id: string; $permissions?: string[] }>;
};
const table = (id: string) => config.tables.find((t) => t.$id === id);
const setupSource = readFileSync("src/app/api/admin/setup-collections/route.ts", "utf8");

test("recurring item discountPercent is an optional double with a creatable default", () => {
    const ri = table("recurring_invoice_items");
    assert.ok(ri, "recurring_invoice_items table exists in config");
    const col = ri.columns.find((c) => c.key === "discountPercent");
    assert.ok(col, "discountPercent column declared (writers always send it)");
    assert.equal(col.type, "double");
    // Appwrite rejects defaults on required attributes — that was the prod failure.
    assert.equal(col.required, false);
});

test("invoice_templates payload is declared off-row sized, not an inline varchar", () => {
    const templates = table("invoice_templates");
    assert.ok(templates, "invoice_templates table exists in config");
    const payload = templates.columns.find((c) => c.key === "payload");
    assert.ok(payload, "payload column declared");
    assert.equal(payload.type, "string");
    // >= 100k forces off-row TEXT storage; a 16k varchar exceeds the row-size limit.
    assert.ok((payload.size ?? 0) >= 100_000, `payload size ${payload.size} would be stored inline`);
});

test("setup route creates both attributes in their creatable form", () => {
    // The recurring discount must not be created as required+default again.
    assert.doesNotMatch(setupSource, /"recurring_invoice_items",\s*"discountPercent",\s*true/);
    // Template payload must be created at the off-row size, not 16000.
    assert.match(setupSource, /"invoice_templates",\s*"payload",\s*1_000_000/);
});

test("bank_transactions declares every attribute the bank import writes", () => {
    const bank = table("bank_transactions");
    assert.ok(bank, "bank_transactions table exists in config");
    const col = (key: string) => bank.columns.find((c) => c.key === key);
    for (const key of [
        "userId", "bookingDate", "valueDate", "amount", "currency",
        "description", "reference", "counterpartName", "counterpartIban",
        "status", "matchedInvoiceId", "importBatchId", "bankReference",
    ]) {
        assert.ok(col(key), `bank_transactions.${key} declared (import writes it unconditionally)`);
    }
    assert.equal(col("bookingDate")?.size, 10);
    assert.equal(col("description")?.size, 1000);
    assert.equal(col("reference")?.size, 500);
    assert.equal(col("counterpartName")?.size, 200);
    assert.equal(col("counterpartIban")?.size, 34);
    assert.equal(col("currency")?.size, 3);
    // IBAN-scoped references ("<IBAN>:<AcctSvcrRef>#n") need 128, not 64.
    assert.equal(col("bankReference")?.size, 128);
    assert.equal(col("description")?.required, false);
    assert.equal(col("bankReference")?.required, false);

    const composite = (bank.indexes ?? []).find(
        (i) => i.columns.length === 2 && i.columns[0] === "userId" && i.columns[1] === "bookingDate",
    );
    assert.ok(composite, "composite (userId, bookingDate) index declared for orderDesc(bookingDate)");
});

test("no table or bucket grants any-role access (Critical: unauthenticated CRUD)", () => {
    // Appwrite grants access when EITHER table-level or row-level permission
    // matches, so a table-level any/users grant nullifies per-row owner perms.
    // All data access goes through server API routes (admin client), so no
    // table needs collection-level grants at all.
    for (const t of config.tables) {
        for (const perm of t.$permissions ?? []) {
            assert.doesNotMatch(perm, /"any"/, `${t.$id} grants ${perm}`);
        }
    }
    for (const b of config.buckets ?? []) {
        for (const perm of b.$permissions ?? []) {
            assert.doesNotMatch(perm, /"any"/, `bucket ${b.$id} grants ${perm}`);
        }
    }
});

test("GTB tables and the bucket of sent PDFs are server-only", () => {
    const buckets = (config as unknown as { buckets: Array<{ $id: string; $permissions: string[] }> }).buckets;
    const entries = [table("gtb_access"), table("gtb_deliveries"), buckets.find((b) => b.$id === "gtb_invoices")];
    for (const entry of entries) assert.deepEqual((entry as { $permissions?: string[] } | undefined)?.$permissions, []);
    assert.match(readFileSync("scripts/migrate-gtb.mjs", "utf8"), /\$permissions\.length/);
});

test("core tenant tables have no collection-level permissions and row security on", () => {
    for (const id of ["user_company", "clients", "products", "invoices", "invoice_items"]) {
        const t = table(id);
        assert.ok(t, `${id} exists`);
        assert.deepEqual(t.$permissions ?? [], [], `${id} must not carry collection-level grants`);
        assert.equal(t.rowSecurity, true, `${id} must keep rowSecurity so owner row perms apply`);
    }
});

test("live permission-hardening script covers every core tenant table", () => {
    const script = readFileSync("scripts/migrate-table-permissions.mjs", "utf8");
    for (const id of ["user_company", "clients", "products", "invoices", "invoice_items"]) {
        assert.match(script, new RegExp(id), `migrate-table-permissions.mjs covers ${id}`);
    }
    // Must refuse to finish while a table still carries collection-level grants.
    assert.match(script, /\$permissions\.length/);
});

test("setup route creates bank_transactions attributes and index in sync with config", () => {
    assert.match(setupSource, /"bank_transactions",\s*"description",\s*1000/);
    assert.match(setupSource, /"bank_transactions",\s*"bankReference",\s*128/);
    assert.match(setupSource, /"bank_transactions",\s*"bookingDate",\s*10/);
    assert.match(setupSource, /userId_bookingDate_idx/);
    const migrateSource = readFileSync("scripts/migrate-bank.mjs", "utf8");
    assert.match(migrateSource, /bankReference/);
    assert.match(migrateSource, /userId_bookingDate_idx/);
});
