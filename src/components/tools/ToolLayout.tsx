"use client";

import React, { ReactNode } from "react";
import Link from "next/link";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import {
    CheckCircle2,
    ShieldCheck,
    ArrowRight,
    LayoutGrid,
    Printer,
    Share2,
} from "lucide-react";
import { getSiteUrl } from "@/lib/env";
import s from "./tool.module.css";

const siteUrl = getSiteUrl();

export interface FaqItem {
    question: string;
    answer: string;
}

export interface RelatedTool {
    title: string;
    description: string;
    href: string;
    badge?: string;
}

export interface ToolTable {
    /** Visible heading above the table */
    title?: string;
    caption: string;
    headers: string[];
    rows: string[][];
    /** Source line shown under the table, e.g. the statute or BMF letter */
    source?: string;
}

function DataTable({ table }: { table: ToolTable }) {
    return (
        <div className={s.tableWrap}>
            <table className={s.dataTable}>
                <caption>{table.caption}</caption>
                <thead>
                    <tr>
                        {table.headers.map((h) => (
                            <th key={h} scope="col">{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {table.rows.map((row) => (
                        <tr key={row[0]}>
                            {row.map((cell, cIdx) =>
                                cIdx === 0 ? (
                                    <th key={cIdx} scope="row">{cell}</th>
                                ) : (
                                    <td key={cIdx} className={cell.length <= 12 ? s.short : undefined}>{cell}</td>
                                ),
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
            {table.source && <p className={s.tableSource}>Quelle: {table.source}</p>}
        </div>
    );
}

export interface ToolLayoutProps {
    path: string;
    title: string;
    eyebrow: string;
    description: string;
    category: string;
    keywords?: string[];
    children: ReactNode;
    guideSections?: Array<{
        title: string;
        content: string[];
        bullets?: string[];
        table?: ToolTable;
        links?: Array<{ href: string; label: string }>;
    }>;
    /** Short facts table shown above the tool, for pages where people search for the figures */
    factTable?: ToolTable;
    faqs?: FaqItem[];
    relatedTools?: RelatedTool[];
    /** Glossary entries and templates on the same topic */
    relatedGuides?: Array<{ href: string; title: string; kind: string }>;
    rechlyCtaTitle?: string;
    rechlyCtaDescription?: string;
    rechlyCtaButtonText?: string;
    rechlyCtaHref?: string;
    /** "server": the input is sent to the Rechly server (not stored). Default: computed in the browser. */
    processing?: "browser" | "server";
}

export default function ToolLayout({
    path,
    title,
    description,
    category,
    children,
    guideSections = [],
    factTable,
    faqs = [],
    relatedTools = [],
    relatedGuides = [],
    rechlyCtaTitle = "Rechnungen & E-Rechnungen professionell verwalten",
    rechlyCtaDescription = "Rechly ist eine Open-Source-Rechnungssoftware für Freelancer und kleine Unternehmen in Deutschland – kostenlos starten. XRechnung, ZUGFeRD, PDF-Export, Kunden- und Mahnwesen – alles in einem System.",
    rechlyCtaButtonText = "Kostenlos mit Rechly starten",
    rechlyCtaHref = "/register",
    processing = "browser",
}: ToolLayoutProps) {
    const [copied, setCopied] = React.useState(false);
    const handleShare = () => {
        if (typeof window !== "undefined" && navigator.clipboard) {
            void navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        }
    };

    const handlePrint = () => {
        if (typeof window !== "undefined") {
            window.print();
        }
    };

    // JSON-LD structured data for WebApplication & FAQPage
    const jsonLd = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebApplication",
                "@id": `${siteUrl}${path}#app`,
                name: title,
                url: `${siteUrl}${path}`,
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web Browser",
                inLanguage: "de-DE",
                isAccessibleForFree: true,
                description,
            },
            {
                "@type": "BreadcrumbList",
                "@id": `${siteUrl}${path}#breadcrumb`,
                itemListElement: [
                    {
                        "@type": "ListItem",
                        position: 1,
                        name: "Startseite",
                        item: siteUrl,
                    },
                    {
                        "@type": "ListItem",
                        position: 2,
                        name: "Kostenlose Business-Tools",
                        item: `${siteUrl}/tools`,
                    },
                    {
                        "@type": "ListItem",
                        position: 3,
                        name: title,
                        item: `${siteUrl}${path}`,
                    },
                ],
            },
            ...(faqs.length > 0
                ? [
                      {
                          "@type": "FAQPage",
                          "@id": `${siteUrl}${path}#faq`,
                          mainEntity: faqs.map((faq) => ({
                              "@type": "Question",
                              name: faq.question,
                              acceptedAnswer: {
                                  "@type": "Answer",
                                  text: faq.answer,
                              },
                          })),
                      },
                  ]
                : []),
        ],
    };

    return (
        <div className={s.page}>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
            />
            <Navbar />

            <section className={s.hero}>
                <div className={s.wrap}>
                    <div className={s.crumbs}>
                        <Link href="/tools">
                            <LayoutGrid /> Alle Tools & Rechner
                        </Link>
                        <span aria-hidden="true">/</span>
                        <span className={s.cat}>{category}</span>
                    </div>
                    <h1>{title}</h1>
                    <p className={s.lede}>{description}</p>
                    <div className={s.trust}>
                        <span><CheckCircle2 /> Kostenlos nutzbar</span>
                        <span><ShieldCheck /> Ohne Registrierung</span>
                        <span><CheckCircle2 /> {processing === "server" ? "Ohne Speicherung" : "Direkt im Browser"}</span>
                        <div className={s.heroActions}>
                            <button type="button" className={s.toolBtn} onClick={handlePrint} title="Drucken / Als PDF speichern">
                                <Printer /> Drucken
                            </button>
                            <button type="button" className={s.toolBtn} onClick={handleShare} title="Link kopieren">
                                <Share2 /> {copied ? "Link kopiert" : "Teilen"}
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            <main className={s.main}>
                {factTable && (
                    <section className={s.facts}>
                        {factTable.title && <h2>{factTable.title}</h2>}
                        <DataTable table={factTable} />
                    </section>
                )}

                <div className={s.surface}>{children}</div>

                <div className={s.cta}>
                    <div>
                        <span className={s.ctaKicker}>Rechly — kostenlos &amp; Open Source</span>
                        <h2>{rechlyCtaTitle}</h2>
                        <p>{rechlyCtaDescription}</p>
                    </div>
                    <Link href={rechlyCtaHref} className={s.ctaBtn}>
                        {rechlyCtaButtonText} <ArrowRight />
                    </Link>
                </div>

                {guideSections.length > 0 && (
                    <section>
                        <div className={s.sectionHead}>
                            <h2>Praxis-Ratgeber &amp; gesetzliche Grundlagen</h2>
                            <p>Wichtige Vorschriften, Berechnungsbeispiele und Best Practices für deutsche Unternehmen.</p>
                        </div>
                        <div className={s.guides}>
                            {guideSections.map((sec, idx) => (
                                <article key={idx} className={s.guide}>
                                    <h3>{sec.title}</h3>
                                    {sec.content.map((para, pIdx) => (
                                        <p key={pIdx}>{para}</p>
                                    ))}
                                    {sec.bullets && (
                                        <ul>
                                            {sec.bullets.map((b, bIdx) => (
                                                <li key={bIdx}>{b}</li>
                                            ))}
                                        </ul>
                                    )}
                                    {sec.table && <DataTable table={sec.table} />}
                                    {sec.links && (
                                        <ul>
                                            {sec.links.map((link) => (
                                                <li key={link.href}>
                                                    <a href={link.href}>{link.label}</a>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </article>
                            ))}
                        </div>
                    </section>
                )}

                {faqs.length > 0 && (
                    <section>
                        <div className={s.sectionHead}>
                            <h2>Häufig gestellte Fragen</h2>
                        </div>
                        <div className={s.faqs}>
                            {faqs.map((faq, idx) => (
                                <details key={idx} className={s.faq}>
                                    <summary>{faq.question}</summary>
                                    <p>{faq.answer}</p>
                                </details>
                            ))}
                        </div>
                    </section>
                )}

                {relatedGuides.length > 0 && (
                    <section>
                        <div className={s.sectionHead}>
                            <h2>Passend dazu: Lexikon &amp; Vorlagen</h2>
                        </div>
                        <div className={s.related}>
                            {relatedGuides.map((guide) => (
                                <Link key={guide.href} href={guide.href} className={s.relatedCard}>
                                    <span className={s.relatedBadge}>{guide.kind}</span>
                                    <h3>{guide.title}</h3>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}

                {relatedTools.length > 0 && (
                    <section>
                        <div className={s.sectionHead}>
                            <h2>Weitere Werkzeuge für Ihr Business</h2>
                        </div>
                        <div className={s.related}>
                            {relatedTools.map((tool, idx) => (
                                <Link key={idx} href={tool.href} className={s.relatedCard}>
                                    {tool.badge && <span className={s.relatedBadge}>{tool.badge}</span>}
                                    <h3>{tool.title}</h3>
                                    <p>{tool.description}</p>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}
            </main>

            <Footer />
        </div>
    );
}
