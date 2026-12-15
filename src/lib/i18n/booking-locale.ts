/**
 * Language of the public booking pages. They speak Arabic too (RTL), on top of
 * the app's English and French, because the booking widget runs on websites
 * in all three languages. The embedding website can switch it live.
 */
export type BookingLocale = "en" | "fr" | "ar";

export const BOOKING_LOCALES: readonly BookingLocale[] = ["en", "fr", "ar"];

export function parseBookingLocale(value: unknown): BookingLocale | null {
  if (typeof value !== "string") return null;
  const code = value.trim().slice(0, 2).toLowerCase();
  return (BOOKING_LOCALES as readonly string[]).includes(code) ? (code as BookingLocale) : null;
}

export function bookingDateLocale(locale: BookingLocale): string {
  // Latin digits keep times readable next to the slot buttons.
  return locale === "ar" ? "ar-TN-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-US";
}

/** Emails exist in French and English only; Arabic visitors get French. */
export function bookingEmailLocale(locale: BookingLocale): "en" | "fr" {
  return locale === "en" ? "en" : "fr";
}

/** Message the widget sends into the booking frame when the website's language changes. */
export function readSetLanguageMessage(data: unknown): BookingLocale | null {
  if (!data || typeof data !== "object") return null;
  const message = data as { source?: unknown; type?: unknown; lang?: unknown };
  if (message.source !== "mhaf-booking-host" || message.type !== "set-lang") return null;
  return parseBookingLocale(message.lang);
}

