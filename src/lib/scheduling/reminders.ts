/** Minutes before the meeting at which the attendee gets a reminder email. */
export type BookingReminderOffset = 1440 | 15 | 5;

export const ONE_DAY_REMINDER_MINUTES = 1440;

/**
 * How long after its target time a reminder may still be sent. The scheduler
 * calls the endpoint every minute; the day-before reminder gets a wider window
 * so a short outage or deploy does not skip it.
 */
const DISPATCH_WINDOW_MINUTES: Record<BookingReminderOffset, number> = {
  1440: 60,
  15: 3,
  5: 3,
};

export function getDueBookingReminderOffsets(
  startTime: Date,
  now: Date,
  sent: { oneDay?: boolean; fifteenMinute: boolean; fiveMinute: boolean },
  createdAt?: Date | null,
): BookingReminderOffset[] {
  if (!Number.isFinite(startTime.getTime()) || !Number.isFinite(now.getTime()) || startTime.getTime() <= now.getTime()) {
    return [];
  }

  const due: BookingReminderOffset[] = [];
  const windows: Array<{ offset: BookingReminderOffset; sent: boolean }> = [
    { offset: 1440, sent: Boolean(sent.oneDay) },
    { offset: 15, sent: sent.fifteenMinute },
    { offset: 5, sent: sent.fiveMinute },
  ];

  for (const window of windows) {
    const target = startTime.getTime() - window.offset * 60_000;
    // A booking made less than a day ahead already got its confirmation email
    // moments ago: a "tomorrow" reminder would only repeat it.
    if (
      window.offset === ONE_DAY_REMINDER_MINUTES &&
      createdAt &&
      Number.isFinite(createdAt.getTime()) &&
      createdAt.getTime() > target
    ) {
      continue;
    }
    const windowMs = DISPATCH_WINDOW_MINUTES[window.offset] * 60_000;
    if (!window.sent && now.getTime() >= target && now.getTime() < target + windowMs) {
      due.push(window.offset);
    }
  }

  return due;
}
