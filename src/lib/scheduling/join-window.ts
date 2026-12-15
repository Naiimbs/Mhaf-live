/**
 * When a scheduled meeting room can be entered. The server enforces this in
 * /api/connection-details; the booking pages use the same rule to decide
 * whether to show the "enter room" button.
 */
export const EARLY_JOIN_MINUTES = 15;
export const LATE_JOIN_MINUTES = 60;

export type JoinWindowState =
  | { status: "too-early"; opensAt: Date }
  | { status: "open" }
  | { status: "ended" };

export function getJoinWindowState(
  startTime: Date,
  endTime: Date,
  now: Date,
  options: { instant?: boolean } = {},
): JoinWindowState {
  const start = startTime.getTime();
  const end = endTime.getTime();
  const at = now.getTime();
  const opensAt = start - EARLY_JOIN_MINUTES * 60_000;
  const closesAt = end + (options.instant ? 0 : LATE_JOIN_MINUTES * 60_000);
  if (!options.instant && at < opensAt) return { status: "too-early", opensAt: new Date(opensAt) };
  if (at > closesAt) return { status: "ended" };
  return { status: "open" };
}
