import { cn } from "@/lib/utils";

/**
 * Compact key-figure tile, styled like the invoice summary tiles so every
 * list page (offers, expenses, …) shows its numbers the same way.
 */
export default function StatTile({
    label,
    value,
    hint,
    valueClassName,
    className,
}: {
    label: string;
    value: string;
    hint?: string;
    valueClassName?: string;
    className?: string;
}) {
    return (
        <div className={cn("min-w-0 rounded-xl border border-border bg-card px-4 py-3 shadow-sm sm:px-5 sm:py-4", className)}>
            <span className="block text-sm text-muted-foreground">{label}</span>
            <span className={cn("mt-1 block truncate text-xl font-semibold tabular-nums sm:text-2xl", valueClassName)}>{value}</span>
            {hint && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{hint}</span>}
        </div>
    );
}
