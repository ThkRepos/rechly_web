import { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/env";

const siteUrl = getSiteUrl();

/** Not for crawlers of any kind: account areas, the API and calculator result links. */
const PRIVATE_PATHS = [
    "/api/",
    "/dashboard/",
    "/auth/",
    "/onboarding/",
    "/private/",
    "/*?amount=*",
];

/**
 * AI assistants that search the web or open a page because a person asked
 * them to. Rechly welcomes them on every public page, and says so by name,
 * because many sites block them. They get the same rules as everyone else;
 * a named group replaces the "*" group for that agent, so the private paths
 * are repeated.
 *
 * Crawlers that collect training data (GPTBot, ClaudeBot, Google-Extended)
 * are not named here and fall under "*", as before.
 */
export const AI_ASSISTANT_AGENTS = [
    "OAI-SearchBot",
    "ChatGPT-User",
    "Claude-SearchBot",
    "Claude-User",
    "PerplexityBot",
    "Perplexity-User",
];

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
            { userAgent: AI_ASSISTANT_AGENTS, allow: "/", disallow: PRIVATE_PATHS },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
    };
}
