import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { HELP_GUIDE_VIDEOS, TUTORIALS, getTutorial, isoDuration, formatDuration, tutorialVideoSchema, youtubeEmbedUrl } from "../src/lib/tutorials";
import { HELP_GUIDES } from "../src/lib/help/guides";

const root = join(__dirname, "..");

/** Every first-level route folder under src/app, e.g. "rechnung-schreiben". */
function routeExists(path: string): boolean {
    const clean = path.split("#")[0].split("?")[0];
    const [, first, second] = clean.split("/");
    if (first === "hilfe") return !second || HELP_GUIDES.some(guide => guide.slug === second);
    if (first === "tutorials") return !second || Boolean(getTutorial(second));
    if (!existsSync(join(root, "src/app", first))) return false;
    if (!second) return existsSync(join(root, "src/app", first, "page.tsx"));
    const dir = join(root, "src/app", first);
    return existsSync(join(dir, second)) || readdirSync(dir).some(name => name.startsWith("["));
}

test("tutorials have unique numbers, slugs and YouTube ids", () => {
    assert.equal(TUTORIALS.length, 10);
    assert.deepEqual(TUTORIALS.map(t => t.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(new Set(TUTORIALS.map(t => t.slug)).size, TUTORIALS.length);
    assert.equal(new Set(TUTORIALS.map(t => t.youtubeId)).size, TUTORIALS.length);
    for (const t of TUTORIALS) {
        assert.match(t.slug, /^[a-z0-9-]+$/);
        assert.match(t.youtubeId, /^[A-Za-z0-9_-]{11}$/);
        assert.ok(t.description.length >= 80 && t.description.length <= 200, `${t.slug} description length`);
        assert.ok(t.transcript.length >= 3, `${t.slug} transcript`);
    }
});

test("chapters start at 0, ascend, are at least 10 s long and end before the video ends", () => {
    for (const t of TUTORIALS) {
        assert.equal(t.chapters[0].start, 0, t.slug);
        t.chapters.forEach((chapter, i) => {
            const end = t.chapters[i + 1]?.start ?? t.durationSeconds;
            assert.ok(end - chapter.start >= 10, `${t.slug}: chapter "${chapter.title}" is shorter than 10 s`);
        });
    }
});

test("self-hosted thumbnails exist for every tutorial", () => {
    for (const t of TUTORIALS) assert.ok(existsSync(join(root, "public/images/tutorials", `${t.slug}.jpg`)), t.slug);
});

test("related links and help-guide mappings point to real pages", () => {
    for (const t of TUTORIALS) for (const link of t.related) assert.ok(routeExists(link.href), `${t.slug}: ${link.href}`);
    for (const [slug, numbers] of Object.entries(HELP_GUIDE_VIDEOS)) {
        assert.ok(HELP_GUIDES.some(guide => guide.slug === slug), `unknown help guide ${slug}`);
        for (const n of numbers) assert.ok(TUTORIALS.some(t => t.number === n), `${slug}: tutorial ${n}`);
    }
});

test("durations and embed URLs are formatted correctly", () => {
    assert.equal(formatDuration(156), "2:36");
    assert.equal(formatDuration(94), "1:34");
    assert.equal(isoDuration(156), "PT2M36S");
    assert.equal(isoDuration(120), "PT2M");
    assert.equal(isoDuration(9), "PT9S");
    const url = new URL(youtubeEmbedUrl("as7rf4q4xfU", 41));
    assert.equal(url.hostname, "www.youtube-nocookie.com");
    assert.equal(url.searchParams.get("start"), "41");
    assert.equal(new URL(youtubeEmbedUrl("as7rf4q4xfU")).searchParams.has("start"), false);
});

test("VideoObject schema has the fields Google requires", () => {
    for (const t of TUTORIALS) {
        const video = tutorialVideoSchema(t);
        assert.equal(video["@type"], "VideoObject");
        assert.ok(video.name && video.description && video.uploadDate && video.thumbnailUrl.length);
        assert.ok(video.thumbnailUrl[0].startsWith("http"));
        assert.equal(video.hasPart.length, t.chapters.length);
        assert.equal(video.hasPart.at(-1)?.endOffset, t.durationSeconds);
    }
});

test("site links the tutorials and the privacy policy covers YouTube", () => {
    const sitemap = readFileSync(join(root, "src/app/sitemap.ts"), "utf8");
    assert.match(sitemap, /TUTORIALS\.map\(tutorialPath\)/);
    const privacy = readFileSync(join(root, "src/app/datenschutz/DatenschutzClient.tsx"), "utf8");
    assert.match(privacy, /youtube-nocookie\.com/);
    assert.match(privacy, /Video tutorials from YouTube/);
    assert.match(readFileSync(join(root, "public/llms.txt"), "utf8"), /rechly\.de\/tutorials/);
});
