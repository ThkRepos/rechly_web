import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
    DASHBOARD_TEXT_SIZE_KEY,
    DASHBOARD_TEXT_SIZES,
    parseDashboardTextSize,
    readDashboardTextSize,
    writeDashboardTextSize,
} from "../src/lib/dashboardTextSize";

function memoryStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    return {
        data,
        getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
        setItem: (key: string, value: string) => { data.set(key, String(value)); },
    };
}
const blocked = {
    getItem: () => { throw new Error("SecurityError"); },
    setItem: () => { throw new Error("QuotaExceededError"); },
};

test("text size: uses the storage key from issue #31 and three sizes", () => {
    assert.equal(DASHBOARD_TEXT_SIZE_KEY, "rechly.dashboard.textSize");
    assert.deepEqual([...DASHBOARD_TEXT_SIZES], ["normal", "large", "xlarge"]);
});

test("text size: parsing keeps known values and falls back to normal", () => {
    for (const size of DASHBOARD_TEXT_SIZES) assert.equal(parseDashboardTextSize(size), size);
    for (const bad of [undefined, null, "", "LARGE", "huge", " large", 2, {}, ["large"]]) {
        assert.equal(parseDashboardTextSize(bad), "normal", String(bad));
    }
});

test("text size: reading defaults to normal when nothing, garbage or no storage", () => {
    assert.equal(readDashboardTextSize(memoryStorage()), "normal");
    assert.equal(readDashboardTextSize(memoryStorage({ [DASHBOARD_TEXT_SIZE_KEY]: "gigantic" })), "normal");
    assert.equal(readDashboardTextSize(null), "normal");
    assert.equal(readDashboardTextSize(undefined), "normal");
    assert.equal(readDashboardTextSize(blocked), "normal");
});

test("text size: the in-memory fallback is used when storage is blocked or empty", () => {
    assert.equal(readDashboardTextSize(blocked, "xlarge"), "xlarge");
    assert.equal(readDashboardTextSize(memoryStorage(), "large"), "large");
    assert.equal(readDashboardTextSize(memoryStorage({ [DASHBOARD_TEXT_SIZE_KEY]: "bad" }), "large"), "large");
    // A saved valid value wins over the fallback.
    assert.equal(readDashboardTextSize(memoryStorage({ [DASHBOARD_TEXT_SIZE_KEY]: "normal" }), "large"), "normal");
});

test("text size: a saved choice persists and is read back (reload)", () => {
    const storage = memoryStorage();
    assert.equal(writeDashboardTextSize(storage, "xlarge"), "xlarge");
    assert.equal(storage.data.get(DASHBOARD_TEXT_SIZE_KEY), "xlarge");
    assert.equal(readDashboardTextSize(storage), "xlarge");
    writeDashboardTextSize(storage, "large");
    assert.equal(readDashboardTextSize(storage), "large");
});

test("text size: invalid values are stored as normal; blocked storage does not throw", () => {
    const storage = memoryStorage();
    assert.equal(writeDashboardTextSize(storage, "<script>"), "normal");
    assert.equal(storage.data.get(DASHBOARD_TEXT_SIZE_KEY), "normal");
    assert.equal(writeDashboardTextSize(blocked, "large"), "large");
    assert.equal(writeDashboardTextSize(null, "large"), "large");
});

test("text size: only scales the screen dashboard, never print or the document preview", () => {
    const css = readFileSync("src/app/dashboard/dashboard.css", "utf8");
    const at = css.indexOf("@media screen {\n .dashboard-appearance[data-text-size=\"large\"]");
    assert.ok(at >= 0, "text size rules live inside @media screen");
    const block = css.slice(at);
    assert.match(block, /\[data-text-size="large"\] main \{/);
    assert.match(block, /\[data-text-size="xlarge"\] main \{/);
    assert.doesNotMatch(css, /data-text-size="normal"/, "normal has no rules, so it renders unchanged");
    assert.doesNotMatch(block, /@media print/);
    const preview = readFileSync("src/components/dashboard/DocumentPreview.tsx", "utf8");
    assert.doesNotMatch(preview, /\btext-(xs|sm|base|lg|xl)\b/, "preview text uses its own pt sizes");
    const appearance = readFileSync("src/components/dashboard/DashboardAppearance.tsx", "utf8");
    assert.match(appearance, /data-text-size=\{textSize\}/);
});
