import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildBookingFrameAncestors } from "../../next.config.mjs";
import { clampEmbedHeight, isEmbeddedWindow } from "../../src/lib/embed/booking-embed.ts";

test("booking pages may only be framed by the app and the allowed websites", () => {
  assert.equal(
    buildBookingFrameAncestors(""),
    "frame-ancestors 'self' https://naiimbsili.com https://www.naiimbsili.com",
  );
});

test("extra embed origins are added when they are plain https origins", () => {
  assert.equal(
    buildBookingFrameAncestors("https://client.example, http://localhost:5173"),
    "frame-ancestors 'self' https://naiimbsili.com https://www.naiimbsili.com https://client.example http://localhost:5173",
  );
});

test("wildcards, paths, plain http and junk never widen the embed policy", () => {
  assert.equal(
    buildBookingFrameAncestors("* https://*.example.com http://evil.example https://a.example/path javascript:alert(1) 'none'"),
    "frame-ancestors 'self' https://naiimbsili.com https://www.naiimbsili.com",
  );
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
