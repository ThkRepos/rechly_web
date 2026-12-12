import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");

describe("trust page", () => {
    const page = read("src/app/vertrauen/page.tsx");

    it("is linked from the footer, the landing page, sign-up and the sitemap", () => {
        assert.match(read("src/components/landing/Footer.tsx"), /href: "\/vertrauen"/);
        assert.match(read("src/components/landing/HomeLanding.tsx"), /href="\/vertrauen"/);
        assert.match(read("src/app/register/page.tsx"), /href="\/vertrauen"/);
        assert.match(read("src/app/sitemap.ts"), /url: "\/vertrauen"/);
    });

    it("makes no claims that are not proven", () => {
        // Backups, data processing agreements and disk encryption are unconfirmed
        // for the official instance; certification does not exist.
        for (const forbidden of [/backup(?!\s*von)/i, /Sicherung/i, /Auftragsverarbeitung/i, /\bAVV\b/, /\bDPA\b/, /at rest/i, /Festplatte/i, /ISO ?27001/i, /TÜV/i, /DSGVO-konform/i, /GDPR.compliant/i]) {
            // Comments name the evidence; only the visible text is checked.
            const body = page.replace(/\/\*\*[\s\S]*?\*\//, "").replace(/^\s*\/\/.*$/gm, "").replace(/JSON-Backup|JSON backup/g, "");
            assert.doesNotMatch(body, forbidden, String(forbidden));
        }
        assert.match(page, /nicht zertifiziert, auch nicht nach GoBD/);
        assert.match(page, /not certified, including under GoBD/);
    });

    it("shows hosting facts only on the official instance", () => {
        assert.match(page, /hostname === "rechly\.de"/);
        assert.equal(page.match(/officialOnly: true/g)?.length, 4);
    });
});
