import assert from "node:assert/strict";
import test from "node:test";
import { getDueBookingReminderOffsets } from "../../src/lib/scheduling/reminders.ts";

const start = new Date("2030-01-01T10:00:00.000Z");

test("booking reminder is due in the 15-minute window", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2030-01-01T09:45:00.000Z"), { fifteenMinute: false, fiveMinute: false }),
    [15],
  );
});

test("booking reminder is due in the 5-minute window", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2030-01-01T09:55:00.000Z"), { fifteenMinute: true, fiveMinute: false }),
    [5],
  );
});

test("sent reminders are never selected again", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2030-01-01T09:55:00.000Z"), { fifteenMinute: true, fiveMinute: true }),
    [],
  );
});

test("reminders outside the three-minute dispatch window are skipped", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2030-01-01T09:48:01.000Z"), { fifteenMinute: false, fiveMinute: false }),
    [],
  );
});

test("past or invalid meeting times are never reminded", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2030-01-01T10:00:00.000Z"), { fifteenMinute: false, fiveMinute: false }),
    [],
  );
  assert.deepEqual(
    getDueBookingReminderOffsets(new Date("invalid"), new Date("2030-01-01T09:45:00.000Z"), { fifteenMinute: false, fiveMinute: false }),
    [],
  );
});

test("day-before reminder is due 24 hours ahead", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(
      start,
      new Date("2029-12-31T10:20:00.000Z"),
      { oneDay: false, fifteenMinute: false, fiveMinute: false },
      new Date("2029-12-20T08:00:00.000Z"),
    ),
    [1440],
  );
});

test("day-before reminder is not sent twice or after its one-hour window", () => {
  const created = new Date("2029-12-20T08:00:00.000Z");
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2029-12-31T10:20:00.000Z"), { oneDay: true, fifteenMinute: false, fiveMinute: false }, created),
    [],
  );
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2029-12-31T11:00:00.000Z"), { oneDay: false, fifteenMinute: false, fiveMinute: false }, created),
    [],
  );
});

test("bookings made less than a day ahead skip the day-before reminder", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(
      start,
      new Date("2029-12-31T10:20:00.000Z"),
      { oneDay: false, fifteenMinute: false, fiveMinute: false },
      new Date("2029-12-31T10:10:00.000Z"),
    ),
    [],
  );
});

test("bookings stored before the day-before reminder existed still get minute reminders", () => {
  assert.deepEqual(
    getDueBookingReminderOffsets(start, new Date("2030-01-01T09:45:00.000Z"), { fifteenMinute: false, fiveMinute: false }),
    [15],
  );
});
