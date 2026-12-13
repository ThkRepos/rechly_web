import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isAdvisorEnabled } from "@/lib/features";

/** The adviser access is opt-in per instance; without the flag this page does not exist. */
export default function AdvisorClientsLayout({ children }: { children: ReactNode }) {
    if (!isAdvisorEnabled()) notFound();
    return children;
}
