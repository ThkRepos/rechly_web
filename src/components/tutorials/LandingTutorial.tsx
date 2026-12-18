import Link from "next/link";
import { formatDuration, getTutorial, tutorialImage, tutorialPath } from "@/lib/tutorials";
import TutorialPlayer from "./TutorialPlayer";
import s from "./tutorials.module.css";

/** Video block for keyword landing pages: player on the left, chapters on the right. */
export default function LandingTutorial({ slug, heading }: { slug: string; heading: string }) {
    const tutorial = getTutorial(slug);
    if (!tutorial) return null;
    return <section className={s.landingVideo} aria-labelledby="video-anleitung">
        <div className={s.landingVideoInner}>
            <TutorialPlayer youtubeId={tutorial.youtubeId} title={tutorial.title} image={tutorialImage(tutorial)} durationSeconds={tutorial.durationSeconds} />
            <div className={s.landingVideoText}>
                <span className={s.landingEyebrow}>Video-Anleitung · {formatDuration(tutorial.durationSeconds)} Min.</span>
                <h2 id="video-anleitung">{heading}</h2>
                <p>{tutorial.description}</p>
                <ul aria-label="Kapitel">
                    {tutorial.chapters.slice(1).map(chapter => <li key={chapter.start}><span>{formatDuration(chapter.start)}</span><span>{chapter.title}</span></li>)}
                </ul>
                <Link href={tutorialPath(tutorial)}>Video mit Kapiteln und Transkript →</Link>
            </div>
        </div>
    </section>;
}
