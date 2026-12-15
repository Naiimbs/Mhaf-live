import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BOOKING_FRAME_ANCESTORS } from "../../next.config.mjs";
import { clampEmbedHeight, isEmbeddedWindow } from "../../src/lib/embed/booking-embed.ts";

test("any https website may frame the booking pages, plain http may not", () => {
  assert.equal(BOOKING_FRAME_ANCESTORS, "frame-ancestors 'self' https: http://localhost:* http://127.0.0.1:*");
  assert.doesNotMatch(BOOKING_FRAME_ANCESTORS, /\bhttp:(?!\/\/(localhost|127\.0\.0\.1))/);
  assert.doesNotMatch(BOOKING_FRAME_ANCESTORS, / \*( |$)/);
});

test("framed windows are detected, top-level windows are not", () => {
  const top = {};
  assert.equal(isEmbeddedWindow({ self: top, top }), false);
  assert.equal(isEmbeddedWindow({ self: {}, top }), true);
  assert.equal(isEmbeddedWindow(null), false);
});

test("reported iframe heights are bounded", () => {
  assert.equal(clampEmbedHeight(812.2), 813);
  assert.equal(clampEmbedHeight(-5), 0);
  assert.equal(clampEmbedHeight(Number.NaN), 0);
  assert.equal(clampEmbedHeight(99999), 4000);
});

test("widget script checks slugs and only trusts messages from its own frame", () => {
  const source = readFileSync(path.join(process.cwd(), "public/embed/booking.js"), "utf8");
  assert.match(source, /SLUG\.test\(host\)/);
  assert.match(source, /event\.origin === origin/);
  assert.match(source, /event\.source === frame\.contentWindow/);
  assert.doesNotMatch(source, /innerHTML\s*=\s*[^'"]*label/);
});
