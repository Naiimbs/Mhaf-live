"use client";

import * as React from "react";
import { CalendarDays, ExternalLink } from "lucide-react";
import { useBookingLanguage } from "@/lib/i18n/booking-language";

/** Shown in the widget on a website the host has not listed. */
export function EmbedNotAllowed({ bookingUrl }: { bookingUrl: string }) {
  const { l } = useBookingLanguage();
  return (
    <main id="embed-not-allowed" className="embed-auto-height min-h-screen flex items-center justify-center p-6 bg-background text-foreground">
      <div className="max-w-sm text-center space-y-4">
        <CalendarDays className="h-10 w-10 text-primary mx-auto" aria-hidden="true" />
        <h1 className="text-lg font-bold">
          {l("Book on mhaf meet", "Réservez sur mhaf meet", "احجز عبر mhaf meet")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {l(
            "Booking is not available inside this website. You can book the same slot on the host's page.",
            "La réservation n'est pas disponible dans ce site. Vous pouvez réserver le même créneau sur la page de l'hôte.",
            "الحجز غير متاح داخل هذا الموقع. يمكنك حجز نفس الموعد من صفحة المضيف.",
          )}
        </p>
        <a
          href={bookingUrl}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          {l("Open the booking page", "Ouvrir la page de réservation", "فتح صفحة الحجز")}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </main>
  );
}
