import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isInboxEnabled } from "@/lib/features";

/** The inbox is opt-in per instance; without the flag these pages do not exist. */
export default function InboxLayout({ children }: { children: ReactNode }) {
    if (!isInboxEnabled()) notFound();
    return children;
}
