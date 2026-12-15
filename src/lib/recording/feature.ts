/**
 * In-room recording stays hidden until it has participant consent, a visible
 * indicator for everyone in the room, and retention rules (CLAUDE.md rule 7).
 * Turn it on only for local testing with NEXT_PUBLIC_MEETING_RECORDING_ENABLED=true.
 */
export function isInRoomRecordingEnabled(flag: string | undefined): boolean {
  return flag?.trim().toLowerCase() === "true";
}
