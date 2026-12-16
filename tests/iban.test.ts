import test from "node:test";
import assert from "node:assert/strict";
import { formatIban } from "../src/lib/iban";

test("groups an IBAN in blocks of four", () => {
    assert.equal(formatIban("DE89370400440532013000"), "DE89 3704 0044 0532 0130 00");
});

test("normalises spacing and case", () => {
    assert.equal(formatIban(" de89 3704 0044 0532013000 "), "DE89 3704 0044 0532 0130 00");
});

test("keeps short values intact", () => {
    assert.equal(formatIban("DE89"), "DE89");
    assert.equal(formatIban(""), "");
});
