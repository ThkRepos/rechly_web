import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.RECHLY_DESKTOP = "1";
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-delete-draft-"));

let db: Databases;
type Result = { isError?: boolean; content: Array<{ type?: string; text?: string }> };

async function callTool(name: string, args: Record<string, unknown> = {}, userId = "user-a", scopes = ["read", "write"]): Promise<Result> {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const server = createMcpServer(db, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const authInfo = {
        token: "t", clientId: "c", scopes,
        extra: { userId, email: "a@example.invalid", name: "A", tokenKind: "oauth_access", clientId: "c", isGuest: false },
    };
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo } as never);
    const client = new Client({ name: "test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await client.callTool({ name, arguments: args }) as Result;
    } finally {
        await client.close();
        await server.close();
    }
}

const text = (result: Result) => result.content.map((part) => part.text ?? "").join("\n");
const ok = (result: Result) => {
    assert.ok(!result.isError, text(result));
    return JSON.parse(result.content[0]?.text ?? "null");
};

const exists = async (invoiceId: string) => {
    try {
        await db.getDocument("rechly-db", "invoices", invoiceId);
        return true;
    } catch {
        return false;
    }
};
const lineCount = async (invoiceId: string) => {
    const { Query } = await import("node-appwrite");
    return (await db.listDocuments("rechly-db", "invoice_items", [Query.equal("invoiceId", invoiceId), Query.limit(200)])).documents.length;
};

/** A new draft with two lines, 238,00 € gross. */
const draft = async (userId = "user-a", clientId = "c-baecker") => ok(await callTool("create_invoice", {
    client_id: clientId, allow_duplicate: true,
    items: [
        { description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 },
        { description: "Umsetzung", quantity: 1, price: 100, tax_rate_percent: 19 },
    ],
}, userId)) as { id: string; invoice_number?: string };

/** Sets a status the way the assistant has to: preview, then confirm with the code. */
const setStatus = async (invoiceId: string, status: string) => {
    const preview = ok(await callTool("set_invoice_status", { invoice_id: invoiceId, status }));
    const applied = ok(await callTool("set_invoice_status", {
        invoice_id: invoiceId, status, confirm: true, confirmation_code: preview.confirmation_code,
    }));
    assert.equal(applied.applied, true);
};

describe("MCP: delete_invoice_draft", () => {
    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        for (const userId of ["user-a", "user-b"]) {
            await db.createDocument("rechly-db", "user_company", `${userId}-company`, {
                userId, name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
                country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000",
            });
        }
        await db.createDocument("rechly-db", "clients", "c-baecker", {
            userId: "user-a", name: "Bäckerei Sonnenschein OHG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
        });
        await db.createDocument("rechly-db", "clients", "c-other", {
            userId: "user-b", name: "Fremdkunde KG", addressLine1: "Weg 3", postalCode: "20095", city: "Hamburg", country: "DE",
        });
    });

    it("first call only describes the draft and deletes nothing", async () => {
        const invoice = await draft();
        const preview = ok(await callTool("delete_invoice_draft", { invoice_id: invoice.id }));
        assert.equal(preview.applied, false);
        assert.equal(preview.needs_confirmation, true);
        assert.equal(preview.invoice_id, invoice.id);
        assert.equal(preview.client, "Bäckerei Sonnenschein OHG");
        assert.equal(preview.total_gross, 238);
        assert.equal(preview.lines, 2);
        assert.ok(preview.confirmation_code);
        assert.equal("version" in preview, false);
        assert.equal(await exists(invoice.id), true);
        assert.equal(await lineCount(invoice.id), 2);
    });

    it("confirm=true without the code of the preview deletes nothing", async () => {
        const invoice = await draft();
        const other = await draft();
        const otherPreview = ok(await callTool("delete_invoice_draft", { invoice_id: other.id }));
        for (const code of [undefined, "abc.def", otherPreview.confirmation_code]) {
            const result = ok(await callTool("delete_invoice_draft", {
                invoice_id: invoice.id, confirm: true, ...(code ? { confirmation_code: code } : {}),
            }));
            assert.equal(result.applied, false, `code ${code}`);
            assert.match(result.next_step, /Not applied/);
            assert.equal(await exists(invoice.id), true);
        }
        assert.equal(await lineCount(invoice.id), 2);
    });

    it("deletes the draft and its lines after preview and confirmation", async () => {
        const invoice = await draft();
        const preview = ok(await callTool("delete_invoice_draft", { invoice_id: invoice.id }));
        const result = ok(await callTool("delete_invoice_draft", {
            invoice_id: invoice.id, confirm: true, confirmation_code: preview.confirmation_code,
        }));
        assert.equal(result.applied, true);
        assert.equal(result.deleted, true);
        assert.equal(result.invoice_id, invoice.id);
        assert.equal("version" in result, false);
        assert.equal(await exists(invoice.id), false);
        assert.equal(await lineCount(invoice.id), 0);

        const again = await callTool("get_invoice", { invoice_id: invoice.id });
        assert.equal(again.isError, true);
        const repeat = await callTool("delete_invoice_draft", {
            invoice_id: invoice.id, confirm: true, confirmation_code: preview.confirmation_code,
        });
        assert.equal(repeat.isError, true);
        assert.doesNotMatch(text(repeat), /MCP error|AppwriteException|SQLITE|requested ID/);
    });

    it("finds the draft by its number as well", async () => {
        const invoice = await draft();
        const loaded = ok(await callTool("get_invoice", { invoice_id: invoice.id }));
        const number = loaded.invoice_number ?? loaded.invoice_number;
        assert.ok(number, "draft has a number");
        const preview = ok(await callTool("delete_invoice_draft", { invoice_id: number }));
        assert.equal(preview.invoice_id, invoice.id);
    });

    it("a preview no longer applies once the draft was changed", async () => {
        const invoice = await draft();
        const preview = ok(await callTool("delete_invoice_draft", { invoice_id: invoice.id }));
        ok(await callTool("update_invoice_draft", {
            invoice_id: invoice.id, add_items: [{ description: "Nachtrag", quantity: 1, price: 50, tax_rate_percent: 19 }],
        }));
        const result = ok(await callTool("delete_invoice_draft", {
            invoice_id: invoice.id, confirm: true, confirmation_code: preview.confirmation_code,
        }));
        assert.equal(result.applied, false);
        assert.equal(result.lines, 3);
        assert.equal(await exists(invoice.id), true);
    });

    it("never deletes a sent, paid or cancelled invoice", async () => {
        for (const status of ["sent", "paid", "cancelled"]) {
            const invoice = await draft();
            const early = ok(await callTool("delete_invoice_draft", { invoice_id: invoice.id }));
            await setStatus(invoice.id, status);
            const preview = await callTool("delete_invoice_draft", { invoice_id: invoice.id });
            assert.equal(preview.isError, true, status);
            assert.match(text(preview), /Nur Entwürfe können gelöscht werden/);
            // Not even with a code from the time it still was a draft.
            const forced = await callTool("delete_invoice_draft", {
                invoice_id: invoice.id, confirm: true, confirmation_code: early.confirmation_code,
            });
            assert.equal(forced.isError, true, status);
            assert.equal(await exists(invoice.id), true, status);
            assert.equal(await lineCount(invoice.id), 2, status);
        }
    });

    it("does not see another account's draft", async () => {
        const foreign = await draft("user-b", "c-other");
        const result = await callTool("delete_invoice_draft", { invoice_id: foreign.id, confirm: true });
        assert.equal(result.isError, true);
        assert.doesNotMatch(text(result), /Fremdkunde/);
        assert.equal(await exists(foreign.id), true);
        assert.equal(await lineCount(foreign.id), 2);
    });

    it("a read-only connection can preview but not delete", async () => {
        const invoice = await draft();
        const preview = ok(await callTool("delete_invoice_draft", { invoice_id: invoice.id }, "user-a", ["read"]));
        assert.equal(preview.applied, false);
        assert.match(preview.note, /read-only/);
        const result = await callTool("delete_invoice_draft", {
            invoice_id: invoice.id, confirm: true, confirmation_code: preview.confirmation_code,
        }, "user-a", ["read"]);
        assert.equal(result.isError, true);
        assert.equal(await exists(invoice.id), true);
    });

    it("asks which draft when none is named", async () => {
        const result = ok(await callTool("delete_invoice_draft", {}));
        assert.equal(result.status, "needs_input");
    });

    it("says so when the draft came from an offer", async () => {
        const offer = ok(await callTool("create_offer", {
            client_id: "c-baecker", allow_duplicate: true,
            items: [{ description: "Website", quantity: 1, price: 500, tax_rate_percent: 19 }],
        }));
        const converted = ok(await callTool("convert_offer_to_invoice", { offer_id: offer.id }));
        const invoiceId = converted.invoice_id ?? converted.invoice_id ?? converted.id;
        assert.ok(invoiceId, JSON.stringify(converted));
        const preview = ok(await callTool("delete_invoice_draft", { invoice_id: invoiceId }));
        assert.match(preview.warning, /Angebot/);
    });

    it("update_invoice_draft points to this tool when every line is removed", async () => {
        const invoice = await draft();
        const result = await callTool("update_invoice_draft", { invoice_id: invoice.id, remove_lines: [1, 2] });
        assert.equal(result.isError, true);
        assert.match(text(result), /delete_invoice_draft/);
    });
});
