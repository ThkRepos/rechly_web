import { getSiteUrl } from "@/lib/env";
import { markdownForPath, markdownPaths } from "@/lib/markdownPages";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
    return markdownPaths().map((path) => ({ path }));
}

/**
 * Markdown version of a help guide or Lexikon article for AI assistants and
 * agents. Reached as `<page>.md` or as `<page>` with `Accept: text/markdown`
 * (rewrites in next.config.ts). The HTML page stays the one search engines
 * index: this answer names it as canonical and is marked noindex.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
    const siteUrl = getSiteUrl();
    const page = markdownForPath((await params).path, siteUrl);
    if (!page) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    return new Response(page.markdown, {
        headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            Link: `<${siteUrl}${page.canonicalPath}>; rel="canonical"`,
            "X-Robots-Tag": "noindex",
            Vary: "Accept",
            "Cache-Control": "public, max-age=3600",
        },
    });
}
