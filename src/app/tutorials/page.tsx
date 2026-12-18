import type { Metadata } from "next";
import Link from "next/link";
import TutorialCard from "@/components/tutorials/TutorialCard";
import TutorialPlayer from "@/components/tutorials/TutorialPlayer";
import s from "@/components/tutorials/tutorials.module.css";
import { getSiteUrl } from "@/lib/env";
import { createPageMetadata } from "@/lib/seo";
import { TUTORIALS, TUTORIALS_PLAYLIST_URL, formatDuration, getTutorialByNumber, tutorialImage, tutorialPath, type Tutorial } from "@/lib/tutorials";

export const metadata: Metadata = createPageMetadata({
    title: "Video-Tutorials: Rechly Schritt für Schritt",
    description: "10 kurze Video-Anleitungen auf Deutsch: Rechnung schreiben, E-Rechnung (ZUGFeRD, XRechnung), Angebote, Serienrechnungen, Mahnungen, Ausgaben, Bankabgleich und Steuerwerte.",
    path: "/tutorials",
    keywords: ["Rechly Tutorial", "Rechnung schreiben Video", "E-Rechnung erstellen Anleitung", "XRechnung Video", "Rechnungsprogramm Anleitung"],
    category: "Video-Tutorials",
});

const FEATURED = 1;
const GROUPS: { id: string; title: string; text: string; numbers: number[] }[] = [
    { id: "grundlagen", title: "Grundlagen", text: "Einrichten, Stammdaten pflegen und Angebote umwandeln.", numbers: [4, 5, 3] },
    { id: "rechnungen", title: "Rechnungen im Alltag", text: "E-Rechnungen, Serienrechnungen, Mahnungen und Korrekturen.", numbers: [2, 7, 8] },
    { id: "finanzen", title: "Ausgaben, Bank und Steuern", text: "Belege, Zahlungseingänge und Werte für das Finanzamt.", numbers: [6, 10, 9] },
];

const totalMinutes = Math.round(TUTORIALS.reduce((sum, t) => sum + t.durationSeconds, 0) / 60);

export default function TutorialsPage() {
    const featured = getTutorialByNumber(FEATURED) as Tutorial;
    const siteUrl = getSiteUrl();
    const structuredData = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": `${siteUrl}/tutorials#webpage`,
                name: "Rechly Video-Tutorials",
                url: `${siteUrl}/tutorials`,
                inLanguage: "de-DE",
                isPartOf: { "@type": "WebSite", "@id": `${siteUrl}/#website` },
                mainEntity: { "@id": `${siteUrl}/tutorials#list` },
            },
            {
                "@type": "ItemList",
                "@id": `${siteUrl}/tutorials#list`,
                name: "Rechly Video-Tutorials",
                numberOfItems: TUTORIALS.length,
                itemListElement: TUTORIALS.map((tutorial, index) => ({ "@type": "ListItem", position: index + 1, url: `${siteUrl}${tutorialPath(tutorial)}` })),
            },
            {
                "@type": "BreadcrumbList",
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Startseite", item: siteUrl },
                    { "@type": "ListItem", position: 2, name: "Video-Tutorials", item: `${siteUrl}/tutorials` },
                ],
            },
        ],
    };

    return <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
        <nav aria-label="Brotkrümelnavigation" className={s.breadcrumb}><Link href="/">Startseite</Link><span aria-hidden="true">/</span><span aria-current="page">Video-Tutorials</span></nav>
        <header className={s.header}>
            <p className={s.eyebrow}>Video-Tutorials</p>
            <h1>Rechly in kurzen Videos erklärt</h1>
            <p>Zehn Anleitungen, jede unter drei Minuten: von der ersten Rechnung über E-Rechnungen bis zum Bankabgleich. Jedes Video zeigt die echte App mit Beispieldaten und hat deutsche Untertitel.</p>
            <ul className={s.facts}>
                <li>{TUTORIALS.length} Videos</li>
                <li>zusammen rund {totalMinutes} Minuten</li>
                <li>auf Deutsch mit Untertiteln</li>
                <li>Stand: Dezember 2026</li>
            </ul>
            <div className={s.actions}>
                <Link href={tutorialPath(featured)} className={s.button}>Mit der ersten Rechnung starten</Link>
                <a href={TUTORIALS_PLAYLIST_URL} target="_blank" rel="noopener noreferrer" className={s.secondary}>Playlist auf YouTube <span aria-hidden="true">↗</span></a>
            </div>
        </header>

        <section className={s.featured} aria-labelledby="hier-starten">
            <TutorialPlayer youtubeId={featured.youtubeId} title={featured.title} image={tutorialImage(featured)} durationSeconds={featured.durationSeconds} priority />
            <div>
                <p className={s.eyebrow}>Hier starten · {formatDuration(featured.durationSeconds)} Min.</p>
                <h2 id="hier-starten">{featured.shortTitle}: vom Kunden zum fertigen PDF</h2>
                <p>{featured.description}</p>
                <Link href={tutorialPath(featured)}>Mit Kapiteln und Transkript ansehen →</Link>
            </div>
        </section>

        {GROUPS.map(group => <section key={group.id} id={group.id} className={s.group} aria-labelledby={`gruppe-${group.id}`}>
            <div className={s.groupHead}>
                <h2 id={`gruppe-${group.id}`}>{group.title}</h2>
                <p>{group.text}</p>
            </div>
            <div className={s.grid}>
                {group.numbers.map(getTutorialByNumber).filter((t): t is Tutorial => Boolean(t)).map(tutorial => <TutorialCard key={tutorial.slug} tutorial={tutorial} />)}
            </div>
        </section>)}

        <section className={s.support}>
            <div>
                <h2>Lieber lesen?</h2>
                <p>Alle Schritte gibt es auch als Text in der Hilfe, mit Hinweisen zu Sonderfällen und zur Fehlerbehebung.</p>
            </div>
            <div className={s.actions} style={{ marginTop: 0 }}>
                <Link href="/hilfe" className={s.secondary}>Zur Hilfe</Link>
                <Link href="/register" className={s.button}>Kostenlos starten</Link>
            </div>
        </section>
    </>;
}
