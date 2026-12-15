import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { berlinIsoDate, localIsoDate } from "../src/lib/localDate";
import { formatAmountGerman } from "../src/lib/currencyUtils";

describe("local calendar dates", () => {
    it("uses the German date shortly after midnight, when UTC is still on the day before", () => {
        assert.equal(berlinIsoDate(new Date("2026-01-14T23:30:00Z")), "2026-01-15");
        assert.equal(berlinIsoDate(new Date("2026-07-14T22:30:00Z")), "2026-07-15");
        assert.equal(berlinIsoDate(new Date("2026-07-14T21:30:00Z")), "2026-07-14");
    });

    it("formats a local date without going through UTC", () => {
        assert.equal(localIsoDate(new Date(2026, 0, 5, 0, 15)), "2026-01-05");
        assert.equal(localIsoDate(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
    });
});

describe("German amounts", () => {
    it("uses a thousands dot and a decimal comma", () => {
        assert.equal(formatAmountGerman(2715.2), "2.715,20");
        assert.equal(formatAmountGerman(0.1 + 0.2 - 0.3), "0,00");
        assert.equal(formatAmountGerman(-40), "-40,00");
    });
});
