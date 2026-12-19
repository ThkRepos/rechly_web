import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");

describe("trust page", () => {
    const page = read("src/app/vertrauen/page.tsx");

    it("is linked from the footer, the landing page, sign-up and the sitemap", () => {
        assert.match(read("src/components/landing/Footer.tsx"), /href: "\/vertrauen"/);
        // The landing page renders the shared footer, which links the trust page.
        assert.match(read("src/components/landing/HomeLanding.tsx"), /<Footer \/>/);
        // Sign-up renders inside AuthShell, whose data note under the form links the trust page.
        assert.match(read("src/app/register/page.tsx"), /<AuthShell/);
        assert.match(read("src/components/auth/AuthShell.tsx"), /href="\/vertrauen"/);
        assert.match(read("src/app/sitemap.ts"), /url: "\/vertrauen"/);
    });

    it("serves a security.txt with the same contact, an expiry ahead and the policy", async () => {
        const { securityTxt } = await import("../src/lib/securityTxt");
        const { getContactEmail } = await import("../src/lib/env");
        const now = new Date("2026-12-13T10:00:00.000Z");
        const fields = new Map(
            securityTxt(now).trim().split("\n").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 2)] as const),
        );
        assert.equal(fields.get("Contact"), `mailto:${getContactEmail()}`);
        assert.match(fields.get("Canonical") ?? "", /^https?:\/\/[^/]+\/\.well-known\/security\.txt$/);
        assert.match(fields.get("Policy") ?? "", /\/blob\/main\/SECURITY\.md$/);
        const expires = new Date(fields.get("Expires") ?? "");
        const days = (expires.getTime() - now.getTime()) / 86_400_000;
        assert.ok(days > 150 && days < 366, String(days));
        assert.ok(read("SECURITY.md").length > 0);
        assert.match(read("src/app/.well-known/security.txt/route.ts"), /securityTxt\(new Date\(\)\)/);
    });

    it("makes no claims that are not proven", () => {
        // Backups and disk encryption are unconfirmed for the official instance;
        // Rechly itself holds no certification (its providers' ones are not ours to claim).
        for (const forbidden of [/backup(?!\s*von)/i, /Sicherung/i, /at rest/i, /Festplatte/i, /ISO ?27001/i, /TÜV/i, /DSGVO-konform/i, /GDPR.compliant/i]) {
            // Comments name the evidence; only the visible text is checked.
            const body = page.replace(/\/\*\*[\s\S]*?\*\//, "").replace(/^\s*\/\/.*$/gm, "").replace(/JSON-Backup|JSON backup/g, "");
            assert.doesNotMatch(body, forbidden, String(forbidden));
        }
        assert.match(page, /nicht zertifiziert, auch nicht nach GoBD/);
        assert.match(page, /not certified, including under GoBD/);
    });

    it("names the data processing agreements and the transfer to the United States", () => {
        // Hetzner: agreement concluded by the operator. Resend: part of its terms, with US processing.
        assert.match(page, /Mit der Hetzner Online GmbH besteht ein Auftragsverarbeitungsvertrag nach Art\. 28 DSGVO/);
        assert.match(page, /Resend \(US-Anbieter\)/);
        assert.match(page, /auch in den USA, gestützt auf die EU-Standardvertragsklauseln/);
        const privacy = read("src/app/datenschutz/DatenschutzClient.tsx");
        assert.match(privacy, /US-Anbieter Resend/);
        assert.match(privacy, /EU-Standardvertragsklauseln/);
        assert.doesNotMatch(privacy, /Mit beiden Anbietern bestehen/);
    });

    it("shows hosting facts only on the official instance", () => {
        assert.match(page, /hostname === "rechly\.de"/);
        assert.equal(page.match(/officialOnly: true/g)?.length, 4);
    });

    it("links the OMR Reviews profile without offering anything for reviews", async () => {
        const { OMR_REVIEWS_URL } = await import("../src/lib/env");
        assert.equal(OMR_REVIEWS_URL, "https://omr.com/de/reviews/product/rechly");
        assert.match(read("src/components/landing/Footer.tsx"), /href=\{OMR_REVIEWS_URL\}/);
        assert.match(read("src/components/seo/GlobalJsonLd.tsx"), /sameAs: \[[^\]]*OMR_REVIEWS_URL/);
        assert.match(page, /href: OMR_REVIEWS_URL/);
        // Logged-in users find a quiet link under the Feedback link in the sidebar (no pop-up, no nagging).
        assert.match(read("src/components/dashboard/DashboardShellNew.tsx"), /href=\{OMR_REVIEWS_URL\} target="_blank"/);
        // OMR forbids paid reviews; Rechly offers nothing in return and asks for honest ones.
        assert.match(page, /Für Bewertungen gibt es von uns keine Gegenleistung/);
        assert.match(page, /We offer nothing in return for reviews/);
        assert.doesNotMatch(page, /Gutschein|Prämie|voucher|reward/i);
    });
});
