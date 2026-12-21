import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

process.env.NEXT_PUBLIC_APP_URL = "https://rechly.test";

const root = path.resolve(__dirname, "..");

describe("Markdown versions of help guides and Lexikon", () => {
    it("every page renders as Markdown from the same data as the HTML page", async () => {
        const { markdownForPath, markdownPaths } = await import("../src/lib/markdownPages");
        const { HELP_GUIDES } = await import("../src/lib/help/guides");
        const { LEXIKON_CATALOG } = await import("../src/lib/tools/lexikonCatalog");
        const paths = markdownPaths();
        assert.equal(paths.length, HELP_GUIDES.length + LEXIKON_CATALOG.length + 2);
        for (const segments of paths) {
            const page = markdownForPath(segments, "https://rechly.test");
            assert.ok(page, segments.join("/"));
            assert.equal(page.canonicalPath, `/${segments.join("/")}`);
            assert.match(page.markdown, /^# \S/, segments.join("/"));
            assert.doesNotMatch(page.markdown, /undefined|\[object Object\]|<\/?[a-z]+>/, segments.join("/"));
        }
    });

    it("keeps every section, step and table row of a guide", async () => {
        const { helpGuideMarkdown } = await import("../src/lib/markdownPages");
        const { HELP_GUIDES } = await import("../src/lib/help/guides");
        for (const guide of HELP_GUIDES) {
            const markdown = helpGuideMarkdown(guide, "https://rechly.test");
            for (const section of guide.sections) {
                assert.ok(markdown.includes(`## ${section.title}`), `${guide.slug}: ${section.title}`);
                for (const step of section.steps ?? []) assert.ok(markdown.includes(step), `${guide.slug}: step`);
                for (const paragraph of section.paragraphs ?? []) assert.ok(markdown.includes(paragraph), `${guide.slug}: paragraph`);
                if (section.table) {
                    const rows = markdown.split("\n").filter((line) => line.startsWith("| "));
                    assert.ok(rows.length >= section.table.rows.length + 2, `${guide.slug}: table`);
                }
            }
        }
    });

    it("links between pages stay in Markdown and point at this site", async () => {
        const { helpGuideMarkdown, lexikonIndexMarkdown } = await import("../src/lib/markdownPages");
        const { getHelpGuide } = await import("../src/lib/help/guides");
        const guide = helpGuideMarkdown(getHelpGuide("erste-schritte")!, "https://rechly.test");
        assert.match(guide, /\]\(https:\/\/rechly\.test\/hilfe\/rechnungen-und-angebote\.md\)/);
        assert.doesNotMatch(guide, /\]\(\/[a-z]/);
        // Pages without a Markdown version keep their normal address.
        assert.doesNotMatch(guide, /dashboard[^)]*\.md\)/);
        assert.match(lexikonIndexMarkdown("https://rechly.test"), /\/lexikon\/pflichtangaben-rechnung\.md\)/);
    });

    it("Lexikon articles carry their sources and the advice note", async () => {
        const { lexikonMarkdown } = await import("../src/lib/markdownPages");
        const { LEXIKON_CATALOG } = await import("../src/lib/tools/lexikonCatalog");
        for (const entry of LEXIKON_CATALOG) {
            const markdown = lexikonMarkdown(entry, "https://rechly.test");
            for (const source of entry.sources) assert.ok(markdown.includes(source.href), `${entry.slug}: ${source.href}`);
            for (const faq of entry.faqs) assert.ok(markdown.includes(faq.question), entry.slug);
            assert.match(markdown, /keine Steuer- oder Rechtsberatung/);
        }
    });

    it("the route answers as Markdown, names the HTML page as canonical and stays out of the index", async () => {
        const { GET, generateStaticParams } = await import("../src/app/md/[...path]/route");
        const response = await GET(new Request("https://rechly.test/md/hilfe/erste-schritte"), { params: Promise.resolve({ path: ["hilfe", "erste-schritte"] }) });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
        assert.equal(response.headers.get("link"), '<https://rechly.test/hilfe/erste-schritte>; rel="canonical"');
        assert.equal(response.headers.get("x-robots-tag"), "noindex");
        assert.match(await response.text(), /^# Deine erste Rechnung/);
        for (const unknown of [["hilfe", "gibt-es-nicht"], ["dashboard"], ["hilfe", "erste-schritte", "x"]]) {
            const missing = await GET(new Request("https://rechly.test/md/x"), { params: Promise.resolve({ path: unknown }) });
            assert.equal(missing.status, 404, unknown.join("/"));
        }
        assert.ok(generateStaticParams().length > 20);
    });

    it("pages point to their Markdown version, and the rewrites exist", async () => {
        const { createPageMetadata } = await import("../src/lib/seo");
        const withMarkdown = createPageMetadata({ title: "T", description: "D", path: "/hilfe/erste-schritte", markdown: true });
        assert.deepEqual(withMarkdown.alternates?.types, { "text/markdown": "https://rechly.test/hilfe/erste-schritte.md" });
        assert.equal(createPageMetadata({ title: "T", description: "D", path: "/features" }).alternates?.types, undefined);
        const config = (await import("../next.config")).default;
        const rewrites = await config.rewrites!() as { beforeFiles: Array<{ source: string; destination: string; has?: unknown[] }> };
        assert.equal(rewrites.beforeFiles.length, 4);
        assert.ok(rewrites.beforeFiles.every((rule) => rule.destination.startsWith("/md/")));
        assert.equal(rewrites.beforeFiles.filter((rule) => rule.has).length, 2);
    });
});

describe("robots.txt and llms.txt for AI assistants", () => {
    it("names the assistants that search or act for a person, with the same rules as everyone", async () => {
        const { default: robots, AI_ASSISTANT_AGENTS } = await import("../src/app/robots");
        const rules = robots().rules as Array<{ userAgent: string | string[]; allow: string; disallow: string[] }>;
        assert.equal(rules.length, 2);
        const [everyone, assistants] = rules;
        assert.equal(everyone.userAgent, "*");
        assert.deepEqual(everyone.disallow, ["/api/", "/dashboard/", "/auth/", "/onboarding/", "/private/", "/*?amount=*"]);
        assert.deepEqual(assistants.userAgent, AI_ASSISTANT_AGENTS);
        assert.equal(assistants.allow, "/");
        assert.deepEqual(assistants.disallow, everyone.disallow);
        for (const agent of ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User"]) {
            assert.ok(AI_ASSISTANT_AGENTS.includes(agent), agent);
        }
        // Training crawlers are a separate decision and are not named.
        for (const agent of ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot"]) assert.ok(!AI_ASSISTANT_AGENTS.includes(agent), agent);
    });

    it("llms.txt tells an agent how to connect and where the Markdown is", () => {
        const llms = readFileSync(path.join(root, "public/llms.txt"), "utf8");
        for (const needle of [
            "https://rechly.de/api/mcp",
            "https://rechly.de/.well-known/oauth-protected-resource",
            "https://rechly.de/hilfe/ki-assistenten-verbinden.md",
            "Accept: text/markdown",
            "https://rechly.de/hilfe.md",
        ]) assert.ok(llms.includes(needle), needle);
        const section = llms.slice(llms.indexOf("## Für KI-Assistenten"), llms.indexOf("## 33 "));
        for (const banned of ["rechtssicher", "gobd-konform", "100 %", "kostenlos", "für immer"]) {
            assert.ok(!section.toLowerCase().includes(banned), banned);
        }
    });
});
