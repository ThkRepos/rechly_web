import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_NUMBER_PATTERN,
    DEFAULT_NUMBER_PREFIX,
    formatInvoiceNumber,
    readSequence,
    suggestNextSequence,
    validateNumberPattern,
} from "../src/lib/invoiceNumbering";

describe("validateNumberPattern", () => {
    it("accepts the default pattern", () => {
        assert.equal(validateNumberPattern(DEFAULT_NUMBER_PATTERN), null);
    });

    it("rejects empty and oversized patterns", () => {
        assert.equal(validateNumberPattern(""), "empty");
        assert.equal(validateNumberPattern("   "), "empty");
        assert.equal(validateNumberPattern(undefined), "empty");
        assert.equal(validateNumberPattern("x".repeat(65)), "tooLong");
    });

    it("requires a NUM token", () => {
        assert.equal(validateNumberPattern("{PREFIX}-{YYYY}"), "missingNumber");
    });

    it("rejects unknown tokens and bad widths", () => {
        assert.equal(validateNumberPattern("{PREFIX}-{FOO}"), "unknownToken");
        assert.equal(validateNumberPattern("{NUM:0}"), "invalidWidth");
        assert.equal(validateNumberPattern("{NUM:9}"), "invalidWidth");
        assert.equal(validateNumberPattern("{YYYY:4}"), "widthOnlyOnNum");
    });

    it("rejects unsafe literal characters", () => {
        assert.equal(validateNumberPattern("RE;{NUM}"), "invalidChars");
        assert.equal(validateNumberPattern("RE$<b>{NUM}"), "invalidChars");
        assert.equal(validateNumberPattern("{NUM}$"), "invalidChars");
    });

    it("accepts common German numbering schemes", () => {
        assert.equal(validateNumberPattern("RE-{YYYY}-{NUM:4}"), null);
        assert.equal(validateNumberPattern("{YYYY}-{NUM:3}"), null);
        assert.equal(validateNumberPattern("R-{NUM}/{YY}"), null);
        assert.equal(validateNumberPattern("{NUM}"), null);
    });
});

describe("formatInvoiceNumber", () => {
    it("formats the default pattern", () => {
        assert.equal(
            formatInvoiceNumber({
                pattern: DEFAULT_NUMBER_PATTERN,
                prefix: DEFAULT_NUMBER_PREFIX,
                dateISO: "2026-03-05",
                seq: 42,
            }),
            "RE-2026-0042",
        );
    });

    it("supports all tokens and zero padding", () => {
        assert.equal(
            formatInvoiceNumber({
                pattern: "R-{NUM}/{YY}",
                prefix: "ignored",
                dateISO: "2026-03-05",
                seq: 7,
            }),
            "R-7/26",
        );
        assert.equal(
            formatInvoiceNumber({ pattern: "{YYYY}{MM}{NUM:6}", prefix: "", dateISO: "2026-12-01", seq: 123 }),
            "202612000123",
        );
    });

    it("does not pad beyond the requested width and never produces negative sequences", () => {
        assert.equal(
            formatInvoiceNumber({ pattern: "{NUM:2}", prefix: "", dateISO: "2026-01-01", seq: 123 }),
            "123",
        );
        assert.equal(
            formatInvoiceNumber({ pattern: "{NUM}", prefix: "", dateISO: "2026-01-01", seq: -5 }),
            "0",
        );
    });

    it("keeps unknown tokens verbatim instead of corrupting output", () => {
        assert.equal(
            formatInvoiceNumber({ pattern: "RE-{FOO}-{NUM}", prefix: "RE", dateISO: "2026-01-01", seq: 3 }),
            "RE-{FOO}-3",
        );
    });
});

describe("readSequence", () => {
    const format = { pattern: DEFAULT_NUMBER_PATTERN, prefix: DEFAULT_NUMBER_PREFIX };

    it("reads the running number of the owner's format only", () => {
        assert.equal(readSequence("RE-2026-0042", format), 42);
        assert.equal(readSequence(" RE-2026-12345 ", format), 12345);
        for (const other of ["GS-2026-0042", "RE-202612-347", "RE-2026-0042-A", "R-42", ""]) {
            assert.equal(readSequence(other, format), null, other);
        }
    });

    it("can be limited to the period of a date", () => {
        assert.equal(readSequence("RE-2025-0042", { ...format, dateISO: "2026-03-05" }), null);
        assert.equal(readSequence("26/03-7", { pattern: "{YY}/{MM}-{NUM}", prefix: "", dateISO: "2026-03-05" }), 7);
        assert.equal(readSequence("26/02-7", { pattern: "{YY}/{MM}-{NUM}", prefix: "", dateISO: "2026-03-05" }), null);
    });

    it("does not guess for a format that repeats the running number", () => {
        const started = Date.now();
        assert.equal(readSequence("1".repeat(63) + "x", { pattern: "{NUM}".repeat(12), prefix: "" }), null);
        assert.equal(readSequence("77", { pattern: "{NUM}{NUM}", prefix: "" }), null);
        assert.ok(Date.now() - started < 1000);
    });

    it("treats special characters in prefix and pattern as plain text", () => {
        assert.equal(readSequence("A.(1)-7/26", { pattern: "{PREFIX}-{NUM}/{YY}", prefix: "A.(1)" }), 7);
        assert.equal(readSequence("Ax(1)-7/26", { pattern: "{PREFIX}-{NUM}/{YY}", prefix: "A.(1)" }), null);
    });
});

describe("suggestNextSequence", () => {
    const format = { pattern: DEFAULT_NUMBER_PATTERN, prefix: DEFAULT_NUMBER_PREFIX };

    it("continues after the highest trailing number", () => {
        assert.equal(suggestNextSequence(["RE-2025-0041", "RE-2025-0042", "RE-2024-1200"], format), 1201);
    });

    it("starts at 1 for empty or numberless history", () => {
        assert.equal(suggestNextSequence([], format), 1);
        assert.equal(suggestNextSequence(["Rechnung", ""], format), 1);
    });

    it("ignores non-trailing and unsafe numbers", () => {
        assert.equal(suggestNextSequence(["2026 fix", "abc"], format), 1);
    });
});
