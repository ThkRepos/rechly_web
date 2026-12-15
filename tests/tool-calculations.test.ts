import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateGewerbesteuer } from "../src/lib/tools/taxRates";

describe("Gewerbesteuer calculator", () => {
    it("rounds the Gewerbeertrag down to full 100 € before the allowance (§ 11 Abs. 1 GewStG)", () => {
        // 60.099 € → 60.000 € − 24.500 € = 35.500 € × 3,5 % = 1.242,50 € Messbetrag
        const r = calculateGewerbesteuer(60_099, "einzelunternehmen", 400);
        assert.equal(r.taxableProfit, 35_500);
        assert.equal(r.steuermessbetrag, 1242.5);
        assert.equal(r.gewerbesteuer, 4970);
    });

    it("charges nothing below the allowance and for Freiberufler", () => {
        assert.equal(calculateGewerbesteuer(24_599, "einzelunternehmen", 400).gewerbesteuer, 0);
        assert.equal(calculateGewerbesteuer(90_000, "freiberufler", 400).gewerbesteuer, 0);
    });
});
