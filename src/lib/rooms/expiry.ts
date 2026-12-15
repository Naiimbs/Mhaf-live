/** How long an empty room stays open before its link expires. */
export const EMPTY_ROOM_GRACE_MS = 15 * 60 * 1000;

export interface EmptyRoomExpiryInput {
  /** When the last participant left (null while someone is in the room or nobody joined yet). */
  lastLeftAt: Date | null | undefined;
  /** Scheduled end of the booking or meeting. */
  scheduledEnd: Date;
  /** Instant rooms have no real schedule: they close as soon as they stay empty. */
  isInstant: boolean;
  now: Date;
}

/**
 * Decide whether an empty room should be closed for good.
 *
 * A scheduled room must never close before its scheduled end: a host who tests
 * the room early, or a call cut by a network drop, must not lock the guest out
 * (and must not free the slot for another booking). After the scheduled end,
 * and for instant rooms at any time, the room closes once it has stayed empty
 * for the grace period.
 */
export function shouldExpireEmptyRoom({ lastLeftAt, scheduledEnd, isInstant, now }: EmptyRoomExpiryInput): boolean {
  if (!lastLeftAt) return false;
  const leftMs = new Date(lastLeftAt).getTime();
  const nowMs = now.getTime();
  if (!Number.isFinite(leftMs) || !Number.isFinite(nowMs)) return false;
  if (nowMs - leftMs <= EMPTY_ROOM_GRACE_MS) return false;
  if (isInstant) return true;
  const endMs = new Date(scheduledEnd).getTime();
  if (!Number.isFinite(endMs)) return false;
  return nowMs >= endMs;
}

/**
 * When a host opens a new instant room, older instant rooms are tidied up only
 * if they are empty right now (everyone has left). A room with people in it,
 * or one whose link was just shared and nobody has joined yet, keeps working
 * until its own window ends.
 */
export function canCloseOlderInstantRoom(room: {
  source: string;
  status: string;
  lastLeftAt?: Date | null;
}): boolean {
  return room.source === "INSTANT" && room.status === "SCHEDULED" && Boolean(room.lastLeftAt);
}
