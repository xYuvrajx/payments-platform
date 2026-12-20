import assert from "node:assert/strict";
import test from "node:test";
import { formatDateTime, formatTime, parseRupees, platformFee } from "../lib/money.ts";

test("no line break before am/pm", () => {
  for (const hour of [8, 20]) {
    const iso = new Date(2026, 5, 15, hour, 23).toISOString();
    for (const format of [formatTime, formatDateTime]) {
      assert.match(format(iso), /8:23[\u00a0\u202f][ap]m$/i);
    }
  }
});

test("parses rupees to exact paise", () => {
  assert.equal(parseRupees("₹1,00,000.00"), 10000000);
  assert.equal(parseRupees(" 1,000.5 "), 100050);
  assert.equal(parseRupees("12,345.67"), 1234567);
  assert.equal(parseRupees("499.05"), 49905);
});

test("rejects misplaced separators", () => {
  for (const amount of ["1,50", "1 50", "1₹50", "100,000", "1,,000", "₹₹100", "1.234"]) {
    assert.equal(parseRupees(amount), null, amount);
  }
});

test("rejects amounts too large", () => {
  assert.equal(parseRupees("90071992547409.91"), Number.MAX_SAFE_INTEGER);
  assert.equal(parseRupees("90071992547409.92"), null);
  assert.equal(parseRupees("90071992547409.93"), null);
  assert.equal(parseRupees("9".repeat(310)), null);
});

test("platform fee rounds half up", () => {
  assert.equal(platformFee(25), 1);
  assert.equal(platformFee(75), 2);
  assert.equal(platformFee(89900), 1798);
  assert.equal(platformFee(12345), 247);
});
