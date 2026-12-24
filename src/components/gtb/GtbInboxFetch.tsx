"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError, apiPost } from "@/lib/apiClient";

interface Result {
    added: number;
    refused: number;
    next: string | null;
}

/** Fetches invoices delivered through GTB when the inbox opens. Shows nothing without a GTB access. */
export default function GtbInboxFetch({ onAdded }: { onAdded: () => Promise<void> }) {
    const { language } = useLanguage();
    const german = language === "de";
    const [state, setState] = useState<Result | "busy" | "failed" | null>(null);
    const started = useRef(false);

    const collect = useCallback(async (): Promise<Result | "failed" | null> => {
        try {
            const total: Result = { added: 0, refused: 0, next: null };
            do {
                const part: Result = await apiPost<Result>("/api/inbox/gtb", { after: total.next });
                total.added += part.added;
                total.refused += part.refused;
                total.next = part.next;
            } while (total.next);
            if (total.added > 0) await onAdded();
            return total;
        } catch (error) {
            const hidden = error instanceof ApiError && ["not_enabled", "no_access"].includes(error.message);
            return hidden ? null : "failed";
        }
    }, [onAdded]);

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        void collect().then(setState);
    }, [collect]);

    if (state === null) return null;

    const message = state === "busy"
        ? german ? "GTB wird abgefragt …" : "Checking GTB …"
        : state === "failed"
            ? german ? "GTB ist gerade nicht erreichbar." : "GTB cannot be reached right now."
            : [
                state.added === 0
                    ? german ? "Keine neuen Rechnungen über GTB." : "No new invoices via GTB."
                    : german ? `${state.added} neu über GTB zugestellt.` : `${state.added} newly delivered via GTB.`,
                state.refused > 0 && (german ? `${state.refused} nicht lesbar.` : `${state.refused} could not be read.`),
            ].filter(Boolean).join(" ");

    return (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
            <span className="flex-1" aria-live="polite">{message}</span>
            <Button
                type="button" variant="outline" size="sm" disabled={state === "busy"}
                onClick={() => {
                    setState("busy");
                    void collect().then(setState);
                }}
            >
                {state === "busy" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                {german ? "GTB abrufen" : "Check GTB"}
            </Button>
        </div>
    );
}
