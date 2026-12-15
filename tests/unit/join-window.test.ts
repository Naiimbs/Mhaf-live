import assert from "node:assert/strict";
import test from "node:test";
import { getJoinWindowState } from "../../src/lib/scheduling/join-window.ts";

const start = new Date("2030-01-01T10:00:00.000Z");
const end = new Date("2030-01-01T10:30:00.000Z");

test("room is closed until 15 minutes before the start", () => {
  const state = getJoinWindowState(start, end, new Date("2029-12-31T10:00:00.000Z"));
  assert.equal(state.status, "too-early");
  assert.equal(state.status === "too-early" && state.opensAt.toISOString(), "2030-01-01T09:45:00.000Z");
  assert.equal(getJoinWindowState(start, end, new Date("2030-01-01T09:44:59.000Z")).status, "too-early");
});

test("room is open from 15 minutes before until one hour after the end", () => {
  assert.equal(getJoinWindowState(start, end, new Date("2030-01-01T09:45:00.000Z")).status, "open");
  assert.equal(getJoinWindowState(start, end, new Date("2030-01-01T11:30:00.000Z")).status, "open");
  assert.equal(getJoinWindowState(start, end, new Date("2030-01-01T11:30:01.000Z")).status, "ended");
});

test("instant meetings open at once and close at their end", () => {
  assert.equal(getJoinWindowState(start, end, new Date("2029-12-31T10:00:00.000Z"), { instant: true }).status, "open");
  assert.equal(getJoinWindowState(start, end, new Date("2030-01-01T10:30:01.000Z"), { instant: true }).status, "ended");
});
