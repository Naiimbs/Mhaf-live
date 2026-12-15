/**
 * Messages the booking pages send to the page that embeds them through
 * public/embed/booking.js. They never carry personal data or the booking UID,
 * because the parent page's origin is not known to the iframe.
 */
export const BOOKING_EMBED_SOURCE = "mhaf-booking";

export type BookingEmbedMessage =
  | { source: typeof BOOKING_EMBED_SOURCE; type: "ready" }
  | { source: typeof BOOKING_EMBED_SOURCE; type: "resize"; height: number }
  | { source: typeof BOOKING_EMBED_SOURCE; type: "booked" };

export function isEmbeddedWindow(win: { self: unknown; top: unknown } | undefined | null): boolean {
  if (!win) return false;
  try {
    return win.self !== win.top;
  } catch {
    // Reading window.top across origins can throw in old browsers: that means we are framed.
    return true;
  }
}

export function clampEmbedHeight(height: number): number {
  if (!Number.isFinite(height)) return 0;
  return Math.min(Math.max(Math.ceil(height), 0), 4000);
}

export function postToEmbedParent(message: Omit<BookingEmbedMessage, "source"> & Record<string, unknown>): void {
  if (typeof window === "undefined" || !isEmbeddedWindow(window)) return;
  // "*" is safe here: messages hold no personal data, only a type and a height.
  window.parent.postMessage({ source: BOOKING_EMBED_SOURCE, ...message }, "*");
}
