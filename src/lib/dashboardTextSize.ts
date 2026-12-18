/**
 * Dashboard text size (issue #31): a screen-only reading preference for the
 * dashboard, kept in localStorage. Printed documents and PDFs never use it.
 */
export const DASHBOARD_TEXT_SIZES = ["normal", "large", "xlarge"] as const;
export type DashboardTextSize = (typeof DASHBOARD_TEXT_SIZES)[number];

export const DASHBOARD_TEXT_SIZE_KEY = "rechly.dashboard.textSize";
export const DASHBOARD_TEXT_SIZE_EVENT = "rechly-text-size";
export const DEFAULT_DASHBOARD_TEXT_SIZE: DashboardTextSize = "normal";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

/** Any stored or incoming value becomes a known size; unknown values fall back to "normal". */
export function parseDashboardTextSize(value: unknown): DashboardTextSize {
    return typeof value === "string" && (DASHBOARD_TEXT_SIZES as readonly string[]).includes(value)
        ? (value as DashboardTextSize)
        : DEFAULT_DASHBOARD_TEXT_SIZE;
}

/** Reads the saved size; a missing, blocked or broken storage gives the fallback (default "normal"). */
export function readDashboardTextSize(
    storage: ReadableStorage | null | undefined,
    fallback: DashboardTextSize = DEFAULT_DASHBOARD_TEXT_SIZE,
): DashboardTextSize {
    try {
        const saved = storage?.getItem(DASHBOARD_TEXT_SIZE_KEY);
        if (saved != null && (DASHBOARD_TEXT_SIZES as readonly string[]).includes(saved)) return saved as DashboardTextSize;
    } catch {
        // Storage can be blocked (private mode, strict cookie settings).
    }
    return parseDashboardTextSize(fallback);
}

/** Saves the size and returns the value that was applied; returns it even when storage is unavailable. */
export function writeDashboardTextSize(storage: WritableStorage | null | undefined, value: unknown): DashboardTextSize {
    const size = parseDashboardTextSize(value);
    try {
        storage?.setItem(DASHBOARD_TEXT_SIZE_KEY, size);
    } catch {
        // Keep working for this session only.
    }
    return size;
}
