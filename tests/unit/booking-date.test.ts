import assert from "node:assert/strict";
import test from "node:test";
import { checkBookingDate } from "../../src/lib/scheduling/booking-date.ts";

test("accepts a complete date on or after the minimum", () => {
  assert.equal(checkBookingDate("2026-12-16", "2026-12-16"), "ok");
  assert.equal(checkBookingDate("2026-12-21", "2026-12-16"), "ok");
  assert.equal(checkBookingDate("2026-12-21"), "ok");
});

test("treats partial or impossible values from typing as incomplete", () => {
  assert.equal(checkBookingDate(""), "incomplete");
  assert.equal(checkBookingDate("0002-12-16"), "incomplete");
  assert.equal(checkBookingDate("2026-02-30"), "incomplete");
  assert.equal(checkBookingDate("212026-12-19"), "incomplete");
});

test("flags dates before the minimum as past", () => {
  assert.equal(checkBookingDate("2026-12-14", "2026-12-16"), "past");
});
