import assert from "node:assert/strict";
import test from "node:test";
import { isInRoomRecordingEnabled } from "../../src/lib/recording/feature.ts";

test("in-room recording is hidden unless explicitly enabled", () => {
  assert.equal(isInRoomRecordingEnabled(undefined), false);
  assert.equal(isInRoomRecordingEnabled(""), false);
  assert.equal(isInRoomRecordingEnabled("false"), false);
  assert.equal(isInRoomRecordingEnabled("1"), false);
  assert.equal(isInRoomRecordingEnabled("true"), true);
  assert.equal(isInRoomRecordingEnabled(" TRUE "), true);
});
