import assert from "node:assert/strict";
import test from "node:test";
import { formatDateTime, formatTime, parseRupees, platformFee } from "../lib/money.ts";

test("the time and am or pm stay together on narrow screens", () => {
  for (const hour of [8, 20]) {
    const iso = new Date(2026, 5, 15, hour, 23).toISOString();
    for (const format of [formatTime, formatDateTime]) {
      assert.match(format(iso), /8:23[\u00a0\u202f][ap]m$/i);
    }
  }
});

test("rupees and Indian grouping preserve the exact amount in paise", () => {
  assert.equal(parseRupees("₹1,00,000.00"), 10000000);
  assert.equal(parseRupees(" 1,000.5 "), 100050);
  assert.equal(parseRupees("12,345.67"), 1234567);
  assert.equal(parseRupees("499.05"), 49905);
});

test("misplaced separators cannot silently increase a payment", () => {
  for (const amount of ["1,50", "1 50", "1₹50", "100,000", "1,,000", "₹₹100", "1.234"]) {
    assert.equal(parseRupees(amount), null, amount);
  }
});

test("amounts that cannot be represented exactly in paise are rejected", () => {
  assert.equal(parseRupees("90071992547409.91"), Number.MAX_SAFE_INTEGER);
  assert.equal(parseRupees("90071992547409.92"), null);
  assert.equal(parseRupees("90071992547409.93"), null);
  assert.equal(parseRupees("9".repeat(310)), null);
});

test("the platform fee rounds half up like the server's (amount * 200 + 5000) / 10000", () => {
  assert.equal(platformFee(25), 1);
  assert.equal(platformFee(75), 2);
  assert.equal(platformFee(89900), 1798);
  assert.equal(platformFee(12345), 247);
});
