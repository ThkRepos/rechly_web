import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const readJson = (rel: string) => JSON.parse(readFileSync(path.join(root, rel), "utf8"));

describe("Claude plugin package", () => {
    it("marketplace lists the rechly plugin", () => {
        const market = readJson(".claude-plugin/marketplace.json");
        assert.equal(market.name, "rechly");
        assert.ok(market.owner?.name);
        assert.equal(market.plugins.length, 1);
        assert.equal(market.plugins[0].name, "rechly");
        assert.equal(market.plugins[0].source, "./plugins/rechly");
        assert.ok(existsSync(path.join(root, "plugins/rechly/.claude-plugin/plugin.json")));
    });

    it("claude plugin manifest matches", () => {
        const manifest = readJson("plugins/rechly/.claude-plugin/plugin.json");
        assert.equal(manifest.name, "rechly");
        assert.equal(manifest.license, "AGPL-3.0-only");
        assert.match(manifest.description, /Rechnung/);
        assert.ok(manifest.keywords.includes("rechnung"));
        assert.ok(manifest.keywords.includes("xrechnung"));
    });

    it("ships /rechly:logout, which signs out with the two-step sign_out tool", () => {
        const command = readFileSync(path.join(root, "plugins/rechly/commands/logout.md"), "utf8");
        assert.match(command, /^---\ndescription: .+\n---/);
        assert.ok(command.includes("`sign_out`"));
        assert.ok(command.includes("confirmation_code"));
    });

    it("both packages use the same MCP endpoint", () => {
        const claude = readJson("plugins/rechly/.mcp.json");
        const chatgpt = readJson("plugins/rechly/mcp.json");
        assert.deepEqual(claude.mcpServers.rechly, { type: "http", url: "https://rechly.de/api/mcp" });
        assert.equal(chatgpt.mcpServers.rechly.url, claude.mcpServers.rechly.url);
    });
});

describe("Rechly skill", () => {
    const skill = readFileSync(path.join(root, "plugins/rechly/skills/rechly/SKILL.md"), "utf8");
    const description = /^---\n[\s\S]*?^description:\s*(.+)$[\s\S]*?^---$/m.exec(skill)?.[1] ?? "";

    it("skill mentions every MCP tool", () => {
        const server = readFileSync(path.join(root, "src/lib/mcp/server.ts"), "utf8");
        const tools = [...server.matchAll(/registerTool\("([a-z_]+)"/g)].map((m) => m[1]);
        assert.ok(tools.length >= 15, `expected at least 15 tools, found ${tools.length}`);
        for (const tool of tools) {
            assert.ok(skill.includes("`" + tool + "`"), `SKILL.md does not mention \`${tool}\``);
        }
    });

    it("skill description carries German triggers", () => {
        assert.ok(description.length > 0 && description.length <= 1024);
        for (const word of ["Rechnung", "Angebot", "E-Rechnung", "ZUGFeRD"]) {
            assert.ok(description.includes(word), `description lacks "${word}"`);
        }
    });

    it("no banned wording", () => {
        const files = [
            "plugins/rechly/skills/rechly/SKILL.md",
            "plugins/rechly/plugin.json",
            "plugins/rechly/.claude-plugin/plugin.json",
            ".claude-plugin/marketplace.json",
        ];
        const banned = ["rechtssicher", "gobd-konform", "100 %", "100%", "pro-version", "upgrade"];
        for (const file of files) {
            const text = readFileSync(path.join(root, file), "utf8").toLowerCase();
            for (const phrase of banned) {
                assert.ok(!text.includes(phrase), `${file} contains "${phrase}"`);
            }
        }
    });
});
