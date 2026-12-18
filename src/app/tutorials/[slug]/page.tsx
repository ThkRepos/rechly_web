import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import TutorialCard from "@/components/tutorials/TutorialCard";
import TutorialPlayer from "@/components/tutorials/TutorialPlayer";
import s from "@/components/tutorials/tutorials.module.css";
import { getSiteUrl } from "@/lib/env";
import { createPageMetadata } from "@/lib/seo";
import { TUTORIALS, TUTORIALS_PLAYLIST_URL, formatDuration, getTutorial, tutorialHeading, tutorialImage, tutorialPath, tutorialVideoSchema, youtubeWatchUrl } from "@/lib/tutorials";

export const dynamicParams = false;

export function generateStaticParams() {
    return TUTORIALS.map(tutorial => ({ slug: tutorial.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const tutorial = getTutorial((await params).slug);
    if (!tutorial) notFound();
    const base = createPageMetadata({
        title: `${tutorialHeading(tutorial)} – Video-Anleitung`,
        description: tutorial.description,
        path: tutorialPath(tutorial),
        type: "article",
        category: "Video-Tutorial",
    });
    const image = { url: `${getSiteUrl()}${tutorialImage(tutorial)}`, width: 1280, height: 720, alt: tutorial.title };
    return { ...base, openGraph: { ...base.openGraph, images: [image] }, twitter: { ...base.twitter, images: [image.url] } };
}

export default async function TutorialWatchPage({ params }: { params: Promise<{ slug: string }> }) {
    const tutorial = getTutorial((await params).slug);
    if (!tutorial) notFound();
    const siteUrl = getSiteUrl();
    const index = TUTORIALS.indexOf(tutorial);
    const previous = TUTORIALS[index - 1];
    const next = TUTORIALS[index + 1];
    const more = [1, 2, 3].map(offset => TUTORIALS[(index + offset) % TUTORIALS.length]);
    const structuredData = {
        "@context": "https://schema.org",
        "@graph": [
            tutorialVideoSchema(tutorial),
            {
                "@type": "BreadcrumbList",
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Startseite", item: siteUrl },
                    { "@type": "ListItem", position: 2, name: "Video-Tutorials", item: `${siteUrl}/tutorials` },
                    { "@type": "ListItem", position: 3, name: tutorial.shortTitle, item: `${siteUrl}${tutorialPath(tutorial)}` },
                ],
            },
        ],
    };

    return <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
        <nav aria-label="Brotkrümelnavigation" className={s.breadcrumb}>
            <Link href="/">Startseite</Link><span aria-hidden="true">/</span>
            <Link href="/tutorials">Video-Tutorials</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{tutorial.shortTitle}</span>
        </nav>
        <header className={`${s.header} ${s.watch}`}>
            <p className={s.eyebrow}>Video {tutorial.number} von {TUTORIALS.length} · {formatDuration(tutorial.durationSeconds)} Min.</p>
            <h1>{tutorialHeading(tutorial)}</h1>
            <p>{tutorial.description}</p>
        </header>

        <div className={s.watchGrid}>
            <div>
                <TutorialPlayer youtubeId={tutorial.youtubeId} title={tutorial.title} image={tutorialImage(tutorial)} durationSeconds={tutorial.durationSeconds} chapters={tutorial.chapters} priority readStartFromUrl />
                <details className={s.transcript}>
                    <summary>Transkript lesen</summary>
                    <div className={s.transcriptBody}>
                        {tutorial.transcript.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                        <p className={s.transcriptNote}>Gesprochener Text des Videos. Menünamen können je nach Version leicht abweichen.</p>
                    </div>
                </details>
            </div>
            <aside className={s.aside} aria-label="Weiterführende Links">
                <section className={s.panel}>
                    <h2>Mehr dazu</h2>
                    <ul>{tutorial.related.map(link => <li key={link.href}><Link href={link.href}>{link.label} <span aria-hidden="true">→</span></Link></li>)}</ul>
                </section>
                <section className={s.panel}>
                    <h2>Auf YouTube</h2>
                    <ul>
                        <li><a href={youtubeWatchUrl(tutorial)} target="_blank" rel="noopener noreferrer">Video auf YouTube öffnen <span aria-hidden="true">↗</span></a></li>
                        <li><a href={TUTORIALS_PLAYLIST_URL} target="_blank" rel="noopener noreferrer">Alle Playlists des Kanals <span aria-hidden="true">↗</span></a></li>
                    </ul>
                </section>
                <section className={`${s.panel} ${s.panelCta}`}>
                    <h2>Selbst ausprobieren</h2>
                    <p>Rechly ist Open Source. Leg ein Konto an und folge dem Video Schritt für Schritt.</p>
                    <Link href="/register" className={s.button}>Kostenlos starten</Link>
                </section>
            </aside>
        </div>

        <nav className={s.pager} aria-label="Weitere Tutorials">
            {previous && <Link href={tutorialPath(previous)}><small>← Vorheriges Video</small><strong>{previous.shortTitle}</strong></Link>}
            {next && <Link href={tutorialPath(next)} className={s.pagerNext}><small>Nächstes Video →</small><strong>{next.shortTitle}</strong></Link>}
        </nav>

        <section className={s.more} aria-labelledby="weitere-videos">
            <h2 id="weitere-videos">Weitere Video-Tutorials</h2>
            <div className={s.grid}>{more.map(item => <TutorialCard key={item.slug} tutorial={item} />)}</div>
            <p style={{ marginTop: 24 }}><Link href="/tutorials">Alle {TUTORIALS.length} Video-Tutorials ansehen →</Link></p>
        </section>
    </>;
}
