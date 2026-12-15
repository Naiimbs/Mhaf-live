import assert from "node:assert/strict";
import test from "node:test";
import {
  activeSiteOrigins,
  evaluateFrameRequest,
  normalizeSiteOrigin,
  sameWebsite,
  widgetSiteLimit,
} from "../../src/lib/embed/widget-sites.ts";

test("website input is normalized to an https origin", () => {
  assert.equal(normalizeSiteOrigin("naiimbsili.com"), "https://naiimbsili.com");
  assert.equal(normalizeSiteOrigin(" https://WWW.Naiimbsili.com/contact?x=1 "), "https://www.naiimbsili.com");
  assert.equal(normalizeSiteOrigin("http://naiimbsili.com"), null);
  assert.equal(normalizeSiteOrigin("https://naiimbsili.com:8443"), null);
  assert.equal(normalizeSiteOrigin("https://user:pw@naiimbsili.com"), null);
  assert.equal(normalizeSiteOrigin("localhost"), null);
  assert.equal(normalizeSiteOrigin("https://*.example.com"), null);
  assert.equal(normalizeSiteOrigin("javascript:alert(1)"), null);
  assert.equal(normalizeSiteOrigin(""), null);
});

test("apex and www are the same website", () => {
  assert.equal(sameWebsite("https://naiimbsili.com", "https://www.naiimbsili.com"), true);
  assert.equal(sameWebsite("https://naiimbsili.com", "https://evilnaiimbsili.com"), false);
  assert.equal(sameWebsite("https://naiimbsili.com", "https://naiimbsili.com.evil.io"), false);
});

test("free plan keeps the two oldest websites, pro allows more", () => {
  assert.equal(widgetSiteLimit(undefined), 2);
  assert.equal(widgetSiteLimit("pro"), 20);
  const sites = [
    { origin: "https://c.com", createdAt: new Date("2026-03-01") },
    { origin: "https://a.com", createdAt: new Date("2026-01-01") },
    { origin: "https://b.com", createdAt: new Date("2026-02-01") },
  ];
  assert.deepEqual(activeSiteOrigins(sites, "free"), ["https://a.com", "https://b.com"]);
  assert.equal(activeSiteOrigins(sites, "pro").length, 3);
});

const app = "https://meet.example.com";
const allowed = ["https://naiimbsili.com"];

test("framed requests from listed websites are allowed, others blocked", () => {
  assert.deepEqual(
    evaluateFrameRequest({ secFetchDest: "iframe", secFetchSite: "cross-site", referer: "https://www.naiimbsili.com/", appOrigin: app }, allowed),
    { decision: "allow", origin: "https://www.naiimbsili.com" },
  );
  assert.deepEqual(
    evaluateFrameRequest({ secFetchDest: "iframe", secFetchSite: "cross-site", referer: "https://other.com/page", appOrigin: app }, allowed),
    { decision: "block", origin: "https://other.com" },
  );
  assert.deepEqual(
    evaluateFrameRequest({ secFetchDest: "iframe", secFetchSite: "cross-site", referer: null, appOrigin: app }, allowed),
    { decision: "block", origin: null },
  );
});

test("direct visits, the app itself and old browsers are never blocked", () => {
  assert.deepEqual(evaluateFrameRequest({ secFetchDest: "document", secFetchSite: "none", referer: null, appOrigin: app }, []), { decision: "not-framed" });
  assert.deepEqual(evaluateFrameRequest({ secFetchDest: null, secFetchSite: null, referer: "https://x.com", appOrigin: app }, []), { decision: "not-framed" });
  assert.deepEqual(evaluateFrameRequest({ secFetchDest: "iframe", secFetchSite: "same-origin", referer: null, appOrigin: app }, []), { decision: "allow", origin: null });
});
