import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isAdvisorEnabled } from "@/lib/features";

export const metadata: Metadata = {
    title: { absolute: "Einladung als Steuerberatung | Rechly" },
    robots: { index: false, follow: false },
    // The link carries a secret: never send it on as a referrer.
    referrer: "no-referrer",
};

export default function AdvisorInvitationLayout({ children }: { children: ReactNode }) {
    if (!isAdvisorEnabled()) notFound();
    return children;
}
