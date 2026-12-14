import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { TOOLS_CATALOG, getToolBySlug } from "../src/lib/tools/catalog";
import { LEXIKON_CATALOG } from "../src/lib/tools/lexikonCatalog";
import { VORLAGEN_CATALOG } from "../src/lib/tools/vorlagenCatalog";
import { PER_DIEM_SOURCE, POPULAR_PER_DIEMS } from "../src/lib/tools/taxRates";

const ROOT = path.resolve(__dirname, "..");

function readSource(relativePath: string): string {
    return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

describe("GSC quick-win SEO metadata, non-truncation & internal links", () => {
    it("ensures every entry across TOOLS_CATALOG, VORLAGEN_CATALOG, and LEXIKON_CATALOG has complete, untruncated SERP snippets", () => {
        const allEntries = [
            ...TOOLS_CATALOG.map((item) => ({ kind: "tool", slug: item.slug, metaTitle: item.metaTitle, metaDescription: item.metaDescription })),
            ...VORLAGEN_CATALOG.map((item) => ({ kind: "vorlage", slug: item.slug, metaTitle: item.metaTitle, metaDescription: item.metaDescription })),
            ...LEXIKON_CATALOG.map((item) => ({ kind: "lexikon", slug: item.slug, metaTitle: item.metaTitle, metaDescription: item.metaDescription })),
        ];

        assert.ok(allEntries.length >= 60, "Expected full set of tools, Vorlagen, and Lexikon entries");

        for (const entry of allEntries) {
            const label = `${entry.kind}:${entry.slug}`;
            assert.ok(
                entry.metaTitle.length >= 30 && entry.metaTitle.length <= 62,
                `${label} metaTitle length (${entry.metaTitle.length}) should be 30–62 chars: ${entry.metaTitle}`,
            );
            assert.ok(
                entry.metaDescription.length >= 100 && entry.metaDescription.length <= 165,
                `${label} metaDescription length (${entry.metaDescription.length}) should be 100–165 chars: ${entry.metaDescription}`,
            );
            assert.ok(
                !/(?:\.\.\.$|…$|–$|\+$|(?:inkl\.|vs\.|Abs\.)$|\b(?:und|mit|für|oder|eine|einen|ins|im)\s*$)/i.test(entry.metaDescription.trim()),
                `${label} metaDescription must not end truncated: ${entry.metaDescription}`,
            );
        }
    });

    it("surfaces high-intent copy, source clarity, and FAQs on the top GSC tool and template pages", () => {
        const quittung = getToolBySlug("quittung-erstellen")!;
        assert.match(quittung.metaTitle, /Quittung online/i);
        assert.match(quittung.metaTitle, /ausdrucken/i);
        assert.match(quittung.metaTitle, /PDF/i);
        assert.match(quittung.metaDescription, /ohne Anmeldung/i);

        const spesen = getToolBySlug("verpflegungsmehraufwand-rechner")!;
        assert.match(spesen.title, /2027/);
        assert.match(spesen.title, /28 € \/ 14 €/);
        assert.match(spesen.metaTitle, /2027/);
        assert.match(spesen.metaTitle, /28 € \/ 14 €/);
        assert.match(spesen.description, /Unabhängiger Rechner/i);
        assert.ok(spesen.faqs.length >= 4, "verpflegungsmehraufwand-rechner should have rich FAQPage entries");

        const vies = getToolBySlug("ust-idnr-pruefen")!;
        assert.equal(vies.metaTitle, "USt-IdNr. prüfen (VIES) – kostenlos");
        assert.match(vies.metaDescription, /VIES/i);
        assert.match(vies.metaDescription, /Prüfnachweis/i);
        assert.ok(vies.faqs.length >= 3, "ust-idnr-pruefen should have rich FAQPage entries");

        const arbeitstage = getToolBySlug("arbeitstage-rechner")!;
        assert.match(arbeitstage.metaTitle, /2026 & 2027/);

        const reinigung = VORLAGEN_CATALOG.find((v) => v.slug === "reinigungsgewerbe")!;
        assert.match(reinigung.metaTitle, /Reinigungsfirma/);
        assert.match(reinigung.metaTitle, /Gebäudereinigung/);
        assert.match(reinigung.metaTitle, /\(PDF\)/);

        const bau13b = VORLAGEN_CATALOG.find((v) => v.slug === "bauleistung-13b")!;
        assert.match(bau13b.metaTitle, /Subunternehmer/);
    });

    it("links priority quick-win tools and landing pages from homepage, /desktop, and core guides", () => {
        const home = readSource("src/components/landing/HomeLanding.tsx");
        for (const href of [
            "/tools/verpflegungsmehraufwand-rechner",
            "/tools/quittung-erstellen",
            "/tools/ust-idnr-pruefen",
            "/tools/girocode-generator",
            "/tools/e-rechnung-viewer",
            "/lexoffice-alternative",
            "/kostenlose-rechnungssoftware",
            "/desktop",
        ]) {
            assert.ok(home.includes(`href: "${href}"`) || home.includes(`href="${href}"`), `HomeLanding.tsx must link to ${href}`);
        }

        const toolsSection = readSource("src/components/landing/sections/ToolsSection.tsx");
        assert.ok(toolsSection.includes('"mehrwertsteuer-rechner"'));
        assert.ok(toolsSection.includes('"verpflegungsmehraufwand-rechner"'));
        assert.ok(toolsSection.includes('"ust-idnr-pruefen"'));

        const desktopPage = readSource("src/app/desktop/page.tsx");
        assert.match(desktopPage, /Rechnungsprogramm kostenlos downloaden: Offline Vollversion/);

        const eRechnung = readSource("src/app/e-rechnung-software/page.tsx");
        assert.ok(eRechnung.includes('href: "/tools/ust-idnr-pruefen"'));
        assert.ok(eRechnung.includes('href: "/tools/girocode-generator"'));
        assert.ok(eRechnung.includes('href: "/desktop"'));

        const rechnungSchreiben = readSource("src/app/rechnung-schreiben/page.tsx");
        assert.ok(rechnungSchreiben.includes('href: "/tools/ust-idnr-pruefen"'));
        assert.ok(rechnungSchreiben.includes('href: "/tools/girocode-generator"'));
        assert.ok(rechnungSchreiben.includes('href: "/desktop"'));

        const kostenlose = readSource("src/app/kostenlose-rechnungssoftware/page.tsx");
        assert.match(kostenlose, /Vollversion/);
        assert.match(kostenlose, /Offline/i);
        assert.match(kostenlose, /Open Source/);
        assert.match(kostenlose, /ohne Abo/i);
        assert.ok(kostenlose.includes('href: "/desktop"'));

        const lexoffice = readSource("src/app/lexoffice-alternative/page.tsx");
        assert.ok(lexoffice.includes('href: "/desktop"'));
        assert.ok(lexoffice.includes('href: "/kostenlose-rechnungssoftware"'));
    });
});

describe("honest public wording in SEO catalogs and structured data", () => {
    const BANNED = /rechtssicher|abmahnsicher|finanzamtkonform|rechtskonform|ohne limits|für immer|dauerhaft kostenlos/i;

    it("keeps unprovable legal and 'forever free' claims out of tool and template snippets", () => {
        const entries = [
            ...TOOLS_CATALOG.map((item) => ({ label: `tool:${item.slug}`, texts: [item.title, item.description, item.metaTitle, item.metaDescription] })),
            ...VORLAGEN_CATALOG.map((item) => ({ label: `vorlage:${item.slug}`, texts: [item.metaTitle, item.metaDescription] })),
        ];
        for (const entry of entries) {
            for (const text of entry.texts) {
                assert.ok(!BANNED.test(text ?? ""), `${entry.label} contains a banned claim: ${text}`);
            }
        }
        for (const tool of TOOLS_CATALOG) {
            assert.ok(!/GoBD-konform/i.test(`${tool.title} ${tool.metaTitle} ${tool.metaDescription} ${tool.badge ?? ""}`), `tool:${tool.slug} must not claim GoBD conformity`);
        }
    });

    it("does not publish Offer/price structured data on public pages", () => {
        for (const file of [
            "src/app/page.tsx",
            "src/app/desktop/page.tsx",
            "src/app/features/layout.tsx",
            "src/app/tools/page.tsx",
            "src/components/landing/KeywordLandingPage.tsx",
            "src/components/tools/ToolLayout.tsx",
        ]) {
            const source = readSource(file);
            assert.ok(!/"@type":\s*"Offer"/.test(source), `${file} must not contain Offer JSON-LD`);
            assert.ok(!/priceCurrency/.test(source), `${file} must not contain price fields`);
        }
    });

    it("states the real number of invoice templates", () => {
        assert.match(readSource("src/app/vorlagen/page.tsx"), new RegExp(`${VORLAGEN_CATALOG.length} Rechnungsvorlagen kostenlos`));
    });
});

describe("one search intent per URL (Dec 2026)", () => {
    it("redirects the retired /rechnungsprogramm-kostenlos page and keeps it out of sitemap and navigation", () => {
        assert.match(readSource("next.config.ts"), /source: "\/rechnungsprogramm-kostenlos", destination: "\/desktop", statusCode: 301/);
        assert.ok(!fs.existsSync(path.join(ROOT, "src/app/rechnungsprogramm-kostenlos")), "page directory should be removed");
        for (const file of [
            "src/app/sitemap.ts",
            "src/components/landing/Footer.tsx",
            "src/components/landing/Navbar.tsx",
            "src/components/landing/sections/ComparisonTopicsSection.tsx",
            "src/app/desktop/page.tsx",
            "src/app/tools/page.tsx",
        ]) {
            assert.ok(!readSource(file).includes("/rechnungsprogramm-kostenlos"), `${file} still links the retired page`);
        }
    });

    it("links every related Lexikon and Vorlagen slug to an existing tool", () => {
        const toolSlugs = new Set(TOOLS_CATALOG.map((tool) => tool.slug));
        for (const entry of [...LEXIKON_CATALOG, ...VORLAGEN_CATALOG]) {
            for (const slug of entry.relatedToolSlugs) {
                assert.ok(toolSlugs.has(slug), `${entry.slug} references unknown tool ${slug}`);
            }
        }
    });

    it("uses demo data in the new trade templates", () => {
        for (const slug of ["fliesenleger", "maler-lackierer"]) {
            const vorlage = VORLAGEN_CATALOG.find((v) => v.slug === slug)!;
            assert.ok(vorlage, `${slug} template exists`);
            assert.match(vorlage.presetData.senderName, /^Musterfirma/);
            assert.match(vorlage.presetData.senderAddress, /Musterstraße 1\n12345 Musterstadt/);
        }
    });
});

describe("no competitor prices on public pages", () => {
    it("keeps third-party price figures out of comparison copy", () => {
        for (const file of [
            "src/app/features/FeaturesClient.tsx",
            "src/app/desktop/page.tsx",
            "src/app/lexoffice-alternative/page.tsx",
            "src/app/sevdesk-alternative/page.tsx",
            "src/components/landing/HomeLanding.tsx",
            "src/components/auth/AuthShell.tsx",
        ]) {
            assert.ok(!/€\s*\/\s*Monat|€ im Monat|a month|\/month|Office-Abo/.test(readSource(file)), `${file} still mentions a competitor price`);
        }
    });

    it("shows the per-diem rates as tables that match the calculator data", () => {
        const spesen = getToolBySlug("verpflegungsmehraufwand-rechner")!;
        assert.ok(spesen.factTable, "Spesen page should show the Inland rates above the tool");
        assert.deepEqual(spesen.factTable!.rows.slice(0, 3).map((row) => row[1]), ["28 €", "14 €", "14 €"]);

        const abroad = spesen.guideSections.find((section) => section.table)?.table;
        assert.ok(abroad, "Spesen page should list the foreign per-diems");
        assert.equal(abroad!.source, PER_DIEM_SOURCE);
        assert.equal(abroad!.rows.length, POPULAR_PER_DIEMS.length - 1);
        for (const perDiem of POPULAR_PER_DIEMS.filter((p) => p.country !== "Deutschland")) {
            assert.deepEqual(
                abroad!.rows.find((row) => row[0] === perDiem.country),
                [perDiem.country, `${perDiem.fullDay} €`, `${perDiem.partialDay} €`],
            );
        }
    });

    it("keeps absolute offline claims out of public pages", () => {
        const publicSources = [
            "src/app/page.tsx",
            "src/app/desktop/page.tsx",
            "src/app/features/FeaturesClient.tsx",
            "src/app/kostenlose-rechnungssoftware/page.tsx",
            "src/app/lexoffice-alternative/page.tsx",
            "src/app/sevdesk-alternative/page.tsx",
            "src/app/e-rechnung-software/page.tsx",
            "src/components/landing/KeywordLandingPage.tsx",
            "src/components/landing/sections/DownloadSection.tsx",
            "src/lib/tools/catalog.ts",
            "README.md",
        ];
        for (const file of publicSources) {
            assert.doesNotMatch(readSource(file), /100 ?% ?offline/i, `${file} should not claim "100 % offline"`);
        }
    });
});
