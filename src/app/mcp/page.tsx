import { getSiteUrl } from "@/lib/env";
import { mcpFaqsDe } from "@/lib/mcp-faq";
import { createPageMetadata } from "@/lib/seo";
import McpClient from "./McpClient";

const siteUrl = getSiteUrl();
const path = "/mcp";
const title = "Rechly MCP: Rechnungen per ChatGPT, Claude, Grok & Gemini steuern";
const description =
    "Verbinde Rechly per MCP mit ChatGPT, Claude, Grok oder Gemini: offene Rechnungen abfragen, Entwürfe erstellen, Ausgaben erfassen und ZUGFeRD-PDFs abrufen – per OAuth.";

export const metadata = createPageMetadata({
    title,
    description,
    path,
    category: "KI & Integrationen",
    keywords: [
        "Rechly MCP",
        "ChatGPT Rechnungssoftware",
        "Claude Rechnungen",
        "Grok MCP",
        "Gemini MCP",
        "Model Context Protocol Rechnungen",
        "Rechnungen per KI erstellen",
    ],
});

const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": `${siteUrl}${path}#webpage`,
            name: title,
            description,
            url: `${siteUrl}${path}`,
            inLanguage: ["de-DE", "en"],
            isPartOf: { "@id": `${siteUrl}/#website` },
            about: { "@id": `${siteUrl}/#software` },
        },
        {
            "@type": "BreadcrumbList",
            "@id": `${siteUrl}${path}#breadcrumb`,
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Startseite", item: siteUrl },
                { "@type": "ListItem", position: 2, name: "MCP", item: `${siteUrl}${path}` },
            ],
        },
        {
            "@type": "FAQPage",
            "@id": `${siteUrl}${path}#faq`,
            isPartOf: { "@id": `${siteUrl}${path}#webpage` },
            mainEntity: mcpFaqsDe.map((faq) => ({
                "@type": "Question",
                name: faq.question,
                acceptedAnswer: { "@type": "Answer", text: faq.answer },
            })),
        },
    ],
};

export default function McpPage() {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
            />
            <McpClient />
        </>
    );
}
