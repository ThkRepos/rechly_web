import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

// Transitive imports validate these on load (same as mcp-pdf.test.ts).
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://localhost/v1";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "test";
process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";

const root = path.resolve(__dirname, "..");
const source = readFileSync(path.join(root, "src/lib/mcp/server.ts"), "utf8");

/** The description string of one registered tool, read from the source. */
function toolDescription(name: string): string {
    const block = new RegExp(`registerTool\\("${name}",\\s*\\{[\\s\\S]*?description:\\s*"([^"]+)"`).exec(source);
    assert.ok(block, `tool ${name} not found`);
    return block[1];
}

describe("MCP server metadata", () => {
    it("version follows package.json", async () => {
        const { MCP_SERVER_VERSION } = await import("../src/lib/mcp/server");
        const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
        assert.equal(MCP_SERVER_VERSION, pkg.version);
    });

    it("instructions say when to use Rechly and keep the confirm rule", async () => {
        const { MCP_SERVER_INSTRUCTIONS } = await import("../src/lib/mcp/server");
        for (const word of ["Rechnung", "Angebot", "confirm=true", "draft"]) {
            assert.ok(MCP_SERVER_INSTRUCTIONS.includes(word), `instructions lack "${word}"`);
        }
    });

    it("list and create tool descriptions carry German words", () => {
        const expected: Record<string, string> = {
            list_invoices: "Rechnungen",
            create_invoice: "Rechnungsentwurf",
            create_client: "Kunde",
            create_expense: "Ausgabe",
            list_offers: "Angebote",
        };
        for (const [tool, word] of Object.entries(expected)) {
            assert.ok(toolDescription(tool).includes(word), `${tool} description lacks "${word}"`);
        }
    });
});
