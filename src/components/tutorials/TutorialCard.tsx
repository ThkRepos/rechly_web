import Image from "next/image";
import Link from "next/link";
import { formatDuration, tutorialImage, tutorialPath, type Tutorial } from "@/lib/tutorials";
import s from "./tutorials.module.css";

/** Links to the tutorial's watch page; loads nothing from YouTube. */
export default function TutorialCard({ tutorial, headingLevel = "h3" }: { tutorial: Tutorial; headingLevel?: "h2" | "h3" | "h4" }) {
    const Heading = headingLevel;
    return <Link href={tutorialPath(tutorial)} className={s.card}>
        <span className={s.thumb}>
            <Image src={tutorialImage(tutorial)} alt="" fill sizes="(max-width: 620px) 100vw, (max-width: 960px) 50vw, 360px" />
        </span>
        <span className={s.cardBody}>
            <span className={s.cardMeta}>Video · {formatDuration(tutorial.durationSeconds)} Min.</span>
            <Heading className={s.cardTitle}>{tutorial.shortTitle}</Heading>
            <span className={s.cardText}>{tutorial.description}</span>
        </span>
    </Link>;
}
