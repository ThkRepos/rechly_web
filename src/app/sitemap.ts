import { HELP_GUIDES, HELP_REVIEWED } from "@/lib/help/guides";
import { TUTORIALS, TUTORIALS_UPLOADED, tutorialPath } from "@/lib/tutorials";
import { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/env";
import { TOOLS_CATALOG } from "@/lib/tools/catalog";
import { VORLAGEN_CATALOG } from "@/lib/tools/vorlagenCatalog";
import { LEXIKON_CATALOG } from "@/lib/tools/lexikonCatalog";

const siteUrl = getSiteUrl();

export default function sitemap(): MetadataRoute.Sitemap {
    const coreRoutes: Array<{
        url: string;
        lastModified: string;
        changeFrequency:
            | "always"
            | "hourly"
            | "daily"
            | "weekly"
            | "monthly"
            | "yearly"
            | "never";
        priority: number;
    }> = [
        {
            url: "",
            lastModified: "2026-12-18",
            changeFrequency: "weekly",
            priority: 1.0,
        },
        {
            url: "/open-source",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.8,
        },
        {
            url: "/desktop",
            lastModified: "2026-11-06",
            changeFrequency: "weekly",
            priority: 0.96,
        },
        {
            url: "/angebot-schreiben",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.93,
        },
        {
            url: "/features",
            lastModified: "2026-11-08",
            changeFrequency: "monthly",
            priority: 0.9,
        },
        {
            url: "/mcp",
            lastModified: "2026-12-06",
            changeFrequency: "monthly",
            priority: 0.92,
        },
        {
            url: "/rechnungssoftware-fuer-freelancer",
            lastModified: "2026-12-18",
            changeFrequency: "monthly",
            priority: 0.9,
        },
        {
            url: "/rechnung-schreiben",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.95,
        },
        {
            url: "/kostenlose-rechnungssoftware",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.92,
        },
        {
            url: "/kleinunternehmer-rechnung",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.88,
        },
        {
            url: "/e-rechnung-software",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.92,
        },
        {
            url: "/rechnung-fuer-kleinunternehmer-erstellen",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.87,
        },
        {
            url: "/lexoffice-alternative",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.9,
        },
        {
            url: "/sevdesk-alternative",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.9,
        },
        {
            url: "/rechnungsvorlage",
            lastModified: "2026-11-06",
            changeFrequency: "monthly",
            priority: 0.88,
        },
        // Hubs
        {
            url: "/tools",
            lastModified: "2026-11-06",
            changeFrequency: "daily",
            priority: 0.96,
        },
        {
            url: "/vorlagen",
            lastModified: "2026-11-06",
            changeFrequency: "weekly",
            priority: 0.94,
        },
        {
            url: "/lexikon",
            lastModified: "2026-11-06",
            changeFrequency: "weekly",
            priority: 0.93,
        },
    ];

    const toolRoutes = TOOLS_CATALOG.map((tool) => ({
        url: tool.path,
        lastModified: tool.lastModified ?? "2026-11-06",
        changeFrequency: "weekly" as const,
        priority: tool.slug === "rechnungsgenerator" ? 0.96 : 0.91,
    }));

    const vorlagenRoutes = VORLAGEN_CATALOG.map((vorlage) => ({
        url: `/vorlagen/${vorlage.slug}`,
        lastModified: vorlage.lastModified ?? "2026-11-06",
        changeFrequency: "weekly" as const,
        priority: 0.89,
    }));

    const lexikonRoutes = LEXIKON_CATALOG.map((entry) => ({
        url: `/lexikon/${entry.slug}`,
        lastModified: entry.reviewed,
        changeFrequency: "monthly" as const,
        priority: 0.88,
    }));

    const legalRoutes = [
        // /impressum is noindex, so it is not listed.
        {
            url: "/datenschutz",
            lastModified: "2026-12-11",
            changeFrequency: "yearly" as const,
            priority: 0.3,
        },
        {
            url: "/konto-loeschen",
            lastModified: "2026-12-20",
            changeFrequency: "yearly" as const,
            priority: 0.3,
        },
        {
            url: "/vertrauen",
            lastModified: "2026-12-12",
            changeFrequency: "yearly" as const,
            priority: 0.4,
        },
        {
            url: "/agb",
            lastModified: "2025-12-01",
            changeFrequency: "yearly" as const,
            priority: 0.3,
        },
        {
            url: "/cookies",
            lastModified: "2026-08-08",
            changeFrequency: "yearly" as const,
            priority: 0.2,
        },
    ];

    const allRoutes = [
        ...coreRoutes,
        ...["/hilfe", ...HELP_GUIDES.map(guide => `/hilfe/${guide.slug}`)].map(url => ({ url, lastModified: HELP_REVIEWED, changeFrequency: "monthly" as const, priority: 0.7 })),
        ...["/tutorials", ...TUTORIALS.map(tutorialPath)].map(url => ({ url, lastModified: TUTORIALS_UPLOADED, changeFrequency: "monthly" as const, priority: 0.7 })),
        ...toolRoutes,
        ...vorlagenRoutes,
        ...lexikonRoutes,
        ...legalRoutes,
    ];

    return allRoutes.map((route) => ({
        url: `${siteUrl}${route.url}`,
        lastModified: route.lastModified,
        changeFrequency: route.changeFrequency,
        priority: route.priority,
    }));
}
