import Link from "next/link";
import { ArrowRight } from "lucide-react";
import s from "./guideLinks.module.css";

interface GuideLinksProps {
    title: string;
    links: Array<{ href: string; label: string }>;
}

/** Small "further reading" row of guide links, shared by the hub pages. */
export default function GuideLinks({ title, links }: GuideLinksProps) {
    return (
        <nav aria-label={title} className={s.wrap}>
            <h2 className={s.title}>{title}</h2>
            <ul className={s.list}>
                {links.map((link) => (
                    <li key={link.href}>
                        <Link href={link.href} prefetch={false} className={s.link}>
                            {link.label}
                            <ArrowRight aria-hidden="true" />
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
