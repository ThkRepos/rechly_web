import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

// Public tool pages use the formal "Sie" form and make no pricing guarantees.
const root = path.resolve(__dirname, "..");
const dirs = ["src/lib/tools", "src/components/tools", "src/app/tools"];

function files(dir: string): string[] {
    return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
        const rel = path.join(dir, e.name);
        if (e.isDirectory()) return files(rel);
        return /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
    });
}

const sources = dirs.flatMap(files).map((f) => ({ file: f, text: readFileSync(path.join(root, f), "utf8") }));

// Words that only occur in informal address. Slugs such as "euer-rechner" do not match (word boundary + case).
const DU_FORM = /\b(?:du|Du|dich|dir|Dir|dein|Dein|deine|Deine|deinen|deinem|deiner|deines)\b/;
const IMPERATIVE_DU =
    /["'`>]\s*(?:Berechne|Erstelle|Ermittle|Validiere|Überprüfe|Prüfe|Öffne|Trage|Wähle|Teile|Beschreibe|Passe|Ersetze|Ergänze|Nutze|Drucke|Bewahre|Speichere|Finde|Simuliere|Dokumentiere|Rechne|Ziehe)\b/;
const GUARANTEE = /100\s?%\s*(?:kostenlos|kostenlose|lokal|Lokale)|komplett kostenlos|immer kostenlos|für immer kostenlos|Zero-Data|versteckte Kosten/i;

describe("tool pages copy", () => {
    for (const { file, text } of sources) {
        const lines = text.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/^import /.test(l));
        it(`${file} uses the Sie-form`, () => {
            const hit = lines.find((l) => DU_FORM.test(l) || IMPERATIVE_DU.test(l));
            assert.equal(hit, undefined, `du-form found: ${hit?.trim().slice(0, 140)}`);
        });
        it(`${file} makes no free-forever or 100 % guarantees`, () => {
            const hit = lines.find((l) => GUARANTEE.test(l));
            assert.equal(hit, undefined, `guarantee found: ${hit?.trim().slice(0, 140)}`);
        });
    }
});
