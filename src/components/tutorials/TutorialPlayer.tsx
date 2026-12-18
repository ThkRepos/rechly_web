"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { formatDuration, youtubeEmbedUrl, type TutorialChapter } from "@/lib/tutorials";
import s from "./tutorials.module.css";

interface TutorialPlayerProps {
    youtubeId: string;
    title: string;
    image: string;
    durationSeconds: number;
    /** Chapter list rendered under the player; a click starts the video there. */
    chapters?: TutorialChapter[];
    /** Above-the-fold player on a watch page. */
    priority?: boolean;
    /** Honour ?t=123 deep links from chapter search results. */
    readStartFromUrl?: boolean;
}

/**
 * Click-to-load YouTube player. Until the visitor presses play, only the
 * self-hosted thumbnail is shown and nothing is requested from YouTube.
 * The embed uses youtube-nocookie.com (privacy-enhanced mode).
 */
export default function TutorialPlayer({ youtubeId, title, image, durationSeconds, chapters, priority = false, readStartFromUrl = false }: TutorialPlayerProps) {
    const [playback, setPlayback] = useState<{ start: number; key: number } | null>(null);
    const frameRef = useRef<HTMLDivElement>(null);

    const play = (start?: number) => {
        let from = start ?? 0;
        if (start === undefined && readStartFromUrl) {
            const t = Number(new URLSearchParams(window.location.search).get("t"));
            if (Number.isFinite(t) && t > 0 && t < durationSeconds) from = Math.floor(t);
        }
        setPlayback(previous => ({ start: from, key: (previous?.key ?? 0) + 1 }));
    };

    const playChapter = (start: number) => {
        play(start);
        const box = frameRef.current?.getBoundingClientRect();
        if (box && (box.top < 0 || box.bottom > window.innerHeight)) {
            frameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    };

    return <div className={s.player}>
        <div ref={frameRef} className={s.frame}>
            {playback ? (
                <iframe
                    key={playback.key}
                    className={s.iframe}
                    src={youtubeEmbedUrl(youtubeId, playback.start)}
                    title={`${title} (YouTube-Video)`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                />
            ) : (
                <button type="button" className={s.poster} onClick={() => play()} aria-label={`Video abspielen: ${title}. Lädt den Player von YouTube.`}>
                    <Image src={image} alt="" fill sizes="(max-width: 900px) 100vw, 860px" priority={priority} className={s.posterImage} />
                    <span className={s.playButton} aria-hidden="true">
                        <span className={s.playIcon}><svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" fill="currentColor" /></svg></span>
                        <span className={s.playLabel}>Video abspielen</span>
                        <span className={s.playTime}>{formatDuration(durationSeconds)}</span>
                    </span>
                </button>
            )}
        </div>
        {!playback && <p className={s.consent}>
            Mit dem Klick auf Abspielen wird das Video von YouTube (Google) geladen. Dabei werden Daten wie deine IP-Adresse an Google übertragen.{" "}
            <Link href="/datenschutz">Datenschutz</Link>
        </p>}
        {chapters && chapters.length > 0 && <nav className={s.chapters} aria-label="Kapitel">
            <h2 className={s.chaptersTitle}>Kapitel</h2>
            <ol>
                {chapters.map(chapter => <li key={chapter.start}>
                    <button type="button" onClick={() => playChapter(chapter.start)}>
                        <span className={s.chapterTime}>{formatDuration(chapter.start)}</span>
                        <span>{chapter.title}</span>
                    </button>
                </li>)}
            </ol>
        </nav>}
    </div>;
}
