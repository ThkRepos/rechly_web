import { HELP_GUIDES, HELP_REVIEWED, getHelpGuide, type HelpGuide, type HelpSection } from "@/lib/help/guides";
import { LEXIKON_CATALOG, getLexikonBySlug, type LexikonEntry } from "@/lib/tools/lexikonCatalog";

/**
 * Markdown versions of the help guides and the Lexikon.
 *
 * AI assistants and command-line agents read plain Markdown more reliably
 * than a rendered page. The text comes from the same data as the HTML pages,
 * so the two cannot drift apart. Addresses: the page address with `.md`
 * appended, or the page address with `Accept: text/markdown`
 * (rewrites in next.config.ts, route in src/app/md).
 */

/** Sections of the site that have a Markdown version. */
export const MARKDOWN_SECTIONS = ["hilfe", "lexikon"] as const;

/** Keeps a table cell on one line. */
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

const absolute = (siteUrl: string, href: string) => (href.startsWith("/") ? `${siteUrl}${href}` : href);

/** Links to pages that have a Markdown version point at it, so an agent can keep reading Markdown. */
function link(siteUrl: string, label: string, href: string): string {
    const hasMarkdown = /^\/(hilfe|lexikon)\/[a-z0-9-]+$/.test(href);
    return `[${label}](${absolute(siteUrl, href)}${hasMarkdown ? ".md" : ""})`;
}

function sectionMarkdown(section: HelpSection, siteUrl: string): string {
    const parts: string[] = [`## ${section.title}`];
    for (const paragraph of section.paragraphs ?? []) parts.push(paragraph);
    if (section.steps?.length) parts.push(section.steps.map((step, index) => `${index + 1}. ${step}`).join("\n"));
    if (section.bullets?.length) parts.push(section.bullets.map((bullet) => `- ${bullet}`).join("\n"));
    if (section.table) {
        const { headers, rows } = section.table;
        parts.push([
            `| ${headers.map(cell).join(" | ")} |`,
            `| ${headers.map(() => "---").join(" | ")} |`,
            ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
        ].join("\n"));
    }
    if (section.note) parts.push(`> Hinweis: ${section.note}`);
    if (section.links?.length) parts.push(section.links.map((item) => `- ${link(siteUrl, item.label, item.href)}`).join("\n"));
    return parts.join("\n\n");
}

export function helpGuideMarkdown(guide: HelpGuide, siteUrl: string): string {
    const related = guide.related
        .map((slug) => getHelpGuide(slug))
        .filter((entry): entry is HelpGuide => Boolean(entry));
    return [
        `# ${guide.title}`,
        `> ${guide.description}`,
        `Rechly Hilfe · ${guide.category} · geprüft am ${HELP_REVIEWED} · Seite: ${siteUrl}/hilfe/${guide.slug}`,
        ...guide.sections.map((section) => sectionMarkdown(section, siteUrl)),
        ...(related.length
            ? [`## Verwandte Anleitungen\n\n${related.map((entry) => `- ${link(siteUrl, entry.title, `/hilfe/${entry.slug}`)}`).join("\n")}`]
            : []),
    ].join("\n\n") + "\n";
}

export function helpIndexMarkdown(siteUrl: string): string {
    const categories = [...new Set(HELP_GUIDES.map((guide) => guide.category))];
    return [
        "# Rechly Hilfe",
        `> Anleitungen zu Rechly, der Open-Source-Rechnungssoftware. Jede Anleitung gibt es als Markdown unter ihrer Adresse mit angehängtem \`.md\`. Geprüft am ${HELP_REVIEWED}.`,
        ...categories.map((category) => [
            `## ${category}`,
            HELP_GUIDES.filter((guide) => guide.category === category)
                .map((guide) => `- ${link(siteUrl, guide.title, `/hilfe/${guide.slug}`)}: ${guide.description}`)
                .join("\n"),
        ].join("\n\n")),
    ].join("\n\n") + "\n";
}

export function lexikonMarkdown(entry: LexikonEntry, siteUrl: string): string {
    return [
        `# ${entry.title}`,
        `> ${entry.shortDefinition}`,
        `Rechly Lexikon · ${entry.category} · ${entry.legalReference} · geprüft am ${entry.reviewed} · Seite: ${siteUrl}/lexikon/${entry.slug}`,
        `## Das Wichtigste in Kürze\n\n${entry.keyTakeaways.map((item) => `- ${item}`).join("\n")}`,
        ...entry.sections.map((section) => [
            `## ${section.heading}`,
            ...section.paragraphs,
            ...(section.bullets?.length ? [section.bullets.map((bullet) => `- ${bullet}`).join("\n")] : []),
        ].join("\n\n")),
        ...(entry.faqs.length
            ? [`## Häufige Fragen\n\n${entry.faqs.map((faq) => `### ${faq.question}\n\n${faq.answer}`).join("\n\n")}`]
            : []),
        ...(entry.sources.length
            ? [`## Quellen\n\n${entry.sources.map((source) => `- [${source.label}](${source.href})`).join("\n")}`]
            : []),
        "Allgemeine Information, keine Steuer- oder Rechtsberatung.",
    ].join("\n\n") + "\n";
}

export function lexikonIndexMarkdown(siteUrl: string): string {
    const categories = [...new Set(LEXIKON_CATALOG.map((entry) => entry.category))];
    return [
        "# Rechly Lexikon",
        "> Fachartikel zum deutschen Steuer- und Rechnungsrecht. Jeden Artikel gibt es als Markdown unter seiner Adresse mit angehängtem `.md`. Allgemeine Information, keine Steuer- oder Rechtsberatung.",
        ...categories.map((category) => [
            `## ${category}`,
            LEXIKON_CATALOG.filter((entry) => entry.category === category)
                .map((entry) => `- ${link(siteUrl, entry.title, `/lexikon/${entry.slug}`)}: ${entry.shortDefinition}`)
                .join("\n"),
        ].join("\n\n")),
    ].join("\n\n") + "\n";
}

/**
 * The Markdown for a page path such as `/hilfe` or `/lexikon/rechnungsnummer`,
 * with the path of its HTML page; `null` when the page has no Markdown version.
 */
export function markdownForPath(segments: string[], siteUrl: string): { markdown: string; canonicalPath: string } | null {
    const [section, slug, ...rest] = segments;
    if (rest.length > 0) return null;
    if (section === "hilfe") {
        if (!slug) return { markdown: helpIndexMarkdown(siteUrl), canonicalPath: "/hilfe" };
        const guide = getHelpGuide(slug);
        return guide ? { markdown: helpGuideMarkdown(guide, siteUrl), canonicalPath: `/hilfe/${guide.slug}` } : null;
    }
    if (section === "lexikon") {
        if (!slug) return { markdown: lexikonIndexMarkdown(siteUrl), canonicalPath: "/lexikon" };
        const entry = getLexikonBySlug(slug);
        return entry ? { markdown: lexikonMarkdown(entry, siteUrl), canonicalPath: `/lexikon/${entry.slug}` } : null;
    }
    return null;
}

/** Every path that has a Markdown version, for static generation and tests. */
export function markdownPaths(): string[][] {
    return [
        ["hilfe"],
        ...HELP_GUIDES.map((guide) => ["hilfe", guide.slug]),
        ["lexikon"],
        ...LEXIKON_CATALOG.map((entry) => ["lexikon", entry.slug]),
    ];
}
