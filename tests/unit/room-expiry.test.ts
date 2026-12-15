import assert from "node:assert/strict";
import test from "node:test";
import { canCloseOlderInstantRoom, shouldExpireEmptyRoom } from "../../src/lib/rooms/expiry.ts";

const minutes = (n: number) => n * 60_000;
const now = new Date("2026-12-16T10:00:00Z");

test("a scheduled room stays open before its end even after 15 empty minutes", () => {
  // Host tested the room early and left 20 minutes ago; the meeting ends in 30 minutes.
  assert.equal(
    shouldExpireEmptyRoom({
      lastLeftAt: new Date(now.getTime() - minutes(20)),
      scheduledEnd: new Date(now.getTime() + minutes(30)),
      isInstant: false,
      now,
    }),
    false
  );
});

test("a scheduled room closes after its end once empty for 15 minutes", () => {
  assert.equal(
    shouldExpireEmptyRoom({
      lastLeftAt: new Date(now.getTime() - minutes(16)),
      scheduledEnd: new Date(now.getTime() - minutes(5)),
      isInstant: false,
      now,
    }),
    true
  );
});

test("a scheduled room past its end stays open while the empty grace period runs", () => {
  assert.equal(
    shouldExpireEmptyRoom({
      lastLeftAt: new Date(now.getTime() - minutes(10)),
      scheduledEnd: new Date(now.getTime() - minutes(5)),
      isInstant: false,
      now,
    }),
    false
  );
});

test("an instant room closes once empty for 15 minutes", () => {
  assert.equal(
    shouldExpireEmptyRoom({
      lastLeftAt: new Date(now.getTime() - minutes(16)),
      scheduledEnd: new Date(now.getTime() + minutes(90)),
      isInstant: true,
      now,
    }),
    true
  );
});

test("a room nobody has left yet never expires from emptiness", () => {
  assert.equal(
    shouldExpireEmptyRoom({ lastLeftAt: null, scheduledEnd: new Date(now.getTime() - minutes(60)), isInstant: false, now }),
    false
  );
});

test("a new instant room only closes older instant rooms that are empty", () => {
  assert.equal(canCloseOlderInstantRoom({ source: "INSTANT", status: "SCHEDULED", lastLeftAt: now }), true);
  assert.equal(canCloseOlderInstantRoom({ source: "INSTANT", status: "SCHEDULED", lastLeftAt: null }), false);
  assert.equal(canCloseOlderInstantRoom({ source: "MANUAL", status: "SCHEDULED", lastLeftAt: now }), false);
  assert.equal(canCloseOlderInstantRoom({ source: "INSTANT", status: "CANCELLED", lastLeftAt: now }), false);
});
