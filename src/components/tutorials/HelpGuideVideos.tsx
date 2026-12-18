import Link from "next/link";
import { HELP_GUIDE_VIDEOS, getTutorialByNumber, type Tutorial } from "@/lib/tutorials";
import TutorialCard from "./TutorialCard";
import s from "./tutorials.module.css";

export default function HelpGuideVideos({ slug }: { slug: string }) {
    const tutorials = (HELP_GUIDE_VIDEOS[slug] ?? []).map(getTutorialByNumber).filter((t): t is Tutorial => Boolean(t));
    if (tutorials.length === 0) return null;
    return <section className={s.helpVideos} aria-labelledby="hilfe-videos">
        <h2 id="hilfe-videos">Als Video ansehen</h2>
        <p>Kurze Video-Anleitungen mit deutschen Untertiteln. <Link href="/tutorials">Alle Video-Tutorials</Link></p>
        <div className={s.helpGrid}>{tutorials.map(tutorial => <TutorialCard key={tutorial.slug} tutorial={tutorial} />)}</div>
    </section>;
}
