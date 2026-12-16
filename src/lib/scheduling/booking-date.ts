/**
 * Checks a value from the booking page's date field before it is sent to the
 * slots API. Typing into a native date input passes through partial values
 * (for example "0002-12-16"), which the API rejects. The page only fetches
 * slots for a complete, real date that is not before `minDate`.
 */
export type BookingDateCheck = "ok" | "incomplete" | "past";

export function checkBookingDate(value: string, minDate?: string): BookingDateCheck {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "incomplete";
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 2000) return "incomplete";
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return "incomplete";
  }
  if (minDate && value < minDate) return "past";
  return "ok";
}
