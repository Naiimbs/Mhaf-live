import assert from "node:assert/strict";
import test from "node:test";
import { buildWidgetSnippet, cleanLabel, escapeAttribute } from "../../src/lib/embed/widget-snippet.ts";
import {
  bookingDateLocale,
  bookingEmailLocale,
  parseBookingLocale,
  readSetLanguageMessage,
} from "../../src/lib/i18n/booking-locale.ts";

const base = {
  appUrl: "https://meet.example.com/dashboard",
  hostId: "usr_123_abc",
  eventSlug: "diagnostic",
  mode: "button" as const,
  language: "auto" as const,
  position: "bottom-right" as const,
  color: "#2563eb",
  labels: {},
};

test("minimal snippet only carries the script, host and event", () => {
  assert.equal(
    buildWidgetSnippet(base),
    '<script\n  src="https://meet.example.com/embed/booking.js"\n  data-host="usr_123_abc"\n  data-event="diagnostic"\n  defer></script>',
  );
});

test("customized snippet carries color, position, language and per-language labels", () => {
  const snippet = buildWidgetSnippet({
    ...base,
    language: "ar",
    position: "bottom-left",
    color: "#087F66",
    labels: { fr: "Prendre RDV", ar: "احجز", en: "" },
  });
  assert.match(snippet, /data-position="bottom-left"/);
  assert.match(snippet, /data-color="#087f66"/);
  assert.match(snippet, /data-lang="ar"/);
  assert.match(snippet, /data-label-fr="Prendre RDV"/);
  assert.match(snippet, /data-label-ar="احجز"/);
  assert.doesNotMatch(snippet, /data-label-en/);
});

test("inline snippet includes its target element", () => {
  const snippet = buildWidgetSnippet({ ...base, mode: "inline", inlineTarget: "#mhaf-booking" });
  assert.match(snippet, /^<div id="mhaf-booking"><\/div>\n<script/);
  assert.match(snippet, /data-mode="inline"/);
  assert.match(snippet, /data-target="#mhaf-booking"/);
  assert.throws(() => buildWidgetSnippet({ ...base, mode: "inline", inlineTarget: "div > p" }));
});

test("labels cannot inject markup and bad slugs or http app URLs are refused", () => {
  const snippet = buildWidgetSnippet({ ...base, labels: { en: '"><script>alert(1)</script>' } });
  assert.doesNotMatch(snippet, /<script>alert/);
  assert.match(snippet, /data-label-en="&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;"/);
  assert.throws(() => buildWidgetSnippet({ ...base, hostId: "../x" }));
  assert.throws(() => buildWidgetSnippet({ ...base, appUrl: "http://meet.example.com" }));
  assert.equal(escapeAttribute('a&"<>'), "a&amp;&quot;&lt;&gt;");
  assert.equal(cleanLabel("  a\n b ".padEnd(80, "x")).length, 60);
});

test("booking languages: parsing, dates, emails and messages from the widget", () => {
  assert.equal(parseBookingLocale("ar-TN"), "ar");
  assert.equal(parseBookingLocale("de"), null);
  assert.equal(parseBookingLocale(42), null);
  assert.equal(bookingDateLocale("ar"), "ar-TN-u-nu-latn");
  assert.equal(bookingEmailLocale("ar"), "fr");
  assert.equal(bookingEmailLocale("en"), "en");
  assert.equal(readSetLanguageMessage({ source: "mhaf-booking-host", type: "set-lang", lang: "ar" }), "ar");
  assert.equal(readSetLanguageMessage({ source: "other", type: "set-lang", lang: "ar" }), null);
  assert.equal(readSetLanguageMessage({ source: "mhaf-booking-host", type: "set-lang", lang: "<x>" }), null);
  assert.equal(readSetLanguageMessage("ar"), null);
});
