"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Clock,
  Calendar,
  Globe,
  User,
  Mail,
  FileText,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ChevronLeft
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getLocalDateString } from "@/lib/scheduling/timezone";
import { checkBookingDate } from "@/lib/scheduling/booking-date";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageToggle } from "@/components/language-toggle";
import { useBookingLanguage, bookingEmailLocale } from "@/lib/i18n/booking-language";
import { postToEmbedParent } from "@/lib/embed/booking-embed";

interface SlotItem {
  slotId: string;
  startTimeUtc: string;
  endTimeUtc: string;
  displayTime: string;
  durationMinutes: number;
  available: boolean;
}

function addIsoDays(dateString: string, days: number): string {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

const COMMON_TIMEZONES = [
  "Europe/Paris",
  "Africa/Tunis",
  "Africa/Casablanca",
  "Africa/Algiers",
  "Europe/Brussels",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Madrid",
  "Europe/Rome",
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Montreal",
  "Africa/Cairo",
  "Asia/Riyadh",
  "Asia/Qatar",
  "Asia/Kuwait",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export default function PublicBookingPage() {
  const params = useParams();
  const router = useRouter();
  const { locale, l, dateLocale } = useBookingLanguage();
  const hostSlug = params.hostSlug as string;
  const eventSlug = params.eventSlug as string;

  // Selected state
  const [selectedDate, setSelectedDate] = React.useState<string>(() => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    return addIsoDays(getLocalDateString(new Date(), timezone), 1);
  });
  // What the date field shows; selectedDate only takes complete, valid values.
  const [dateInput, setDateInput] = React.useState<string>(selectedDate);
  const [dateHint, setDateHint] = React.useState<"past" | null>(null);
  const userSelectedDate = React.useRef(false);
  const initializedHostDate = React.useRef(false);
  const [attendeeTimezone, setAttendeeTimezone] = React.useState("UTC");
  const [selectedSlot, setSelectedSlot] = React.useState<SlotItem | null>(null);

  // Form inputs
  const [attendeeName, setAttendeeName] = React.useState("");
  const [attendeeEmail, setAttendeeEmail] = React.useState("");
  const [attendeeNotes, setAttendeeNotes] = React.useState("");

  // Async state
  const [hostInfo, setHostInfo] = React.useState<{ id: string; name: string | null; timezone: string } | null>(null);
  const [eventType, setEventType] = React.useState<any | null>(null);
  const [slots, setSlots] = React.useState<SlotItem[]>([]);
  const [loadingSlots, setLoadingSlots] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [conflictError, setConflictError] = React.useState<string | null>(null);
  const [generalError, setGeneralError] = React.useState<string | null>(null);

  const minBookingDate = getLocalDateString(new Date(), hostInfo?.timezone || "UTC");

  // Auto-detect browser timezone
  React.useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) setAttendeeTimezone(tz);
    } catch {
      // fallback to UTC
    }
  }, []);

  // Fetch slots whenever date or timezone changes
  const fetchSlots = React.useCallback(async () => {
    if (!hostSlug || !eventSlug || !selectedDate) return;

    setLoadingSlots(true);
    setConflictError(null);
    setGeneralError(null);
    setSelectedSlot(null);

    try {
      const query = new URLSearchParams({
        hostId: hostSlug,
        eventSlug,
        date: selectedDate,
        timezone: attendeeTimezone,
      });

      const res = await fetch(`/api/schedule/slots?${query.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        // A date the API could not read gets plain words instead of the API's message.
        throw new Error(
          !data.error || /date/i.test(data.error)
            ? l("We couldn't load times for this date. Please try another day.", "Impossible de charger les créneaux de cette date. Essayez un autre jour.", "تعذّر تحميل المواعيد لهذا اليوم. جرّب يومًا آخر.")
            : data.error
        );
      }

      setHostInfo(data.host);
      if (!initializedHostDate.current) {
        initializedHostDate.current = true;
        if (!userSelectedDate.current) {
          const hostDate = addIsoDays(getLocalDateString(new Date(), data.host.timezone || "UTC"), 1);
          setSelectedDate(hostDate);
          setDateInput(hostDate);
        }
      }
      setEventType(data.eventType);
      setSlots(data.slots || []);
    } catch (err: any) {
      setGeneralError(err.message || l("We couldn't load times for this date. Please try another day.", "Impossible de charger les créneaux de cette date. Essayez un autre jour.", "تعذّر تحميل المواعيد لهذا اليوم. جرّب يومًا آخر."));
    } finally {
      setLoadingSlots(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostSlug, eventSlug, selectedDate, attendeeTimezone]);

  React.useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  // Handle Booking Submission
  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !eventType || !hostInfo) return;

    setSubmitting(true);
    setConflictError(null);
    setGeneralError(null);

    try {
      const payload = {
        eventTypeId: eventType.id,
        hostId: hostInfo.id,
        startTimeUtc: selectedSlot.startTimeUtc,
        endTimeUtc: selectedSlot.endTimeUtc,
        attendeeName,
        attendeeEmail,
        attendeeNotes: attendeeNotes || null,
        locale: bookingEmailLocale(locale),
        attendeeTimezone,
      };

      const res = await fetch("/api/schedule/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          setConflictError(
            data.error || l("Someone just booked this time. Please pick another one.", "Ce créneau vient d'être réservé. Choisissez-en un autre.", "تم حجز هذا الموعد للتو. يرجى اختيار موعد آخر.")
          );
          // Refresh slots so conflicted slot disappears
          fetchSlots();
          return;
        }
        throw new Error(data.error || l("The booking didn't go through. Please try again.", "La réservation n'a pas abouti. Veuillez réessayer.", "لم يكتمل الحجز. يرجى المحاولة مرة أخرى."));
      }

      // Success -> Redirect to confirmation (and tell the website widget, if any)
      postToEmbedParent({ type: "booked" });
      router.push(`/book/confirmation/${data.booking.uid}`);
    } catch (err: any) {
      setGeneralError(err.message || l("The booking didn't go through. Please try again.", "La réservation n'a pas abouti. Veuillez réessayer.", "لم يكتمل الحجز. يرجى المحاولة مرة أخرى."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen embed-auto-height bg-background text-foreground flex flex-col">
      {/* Top Bar */}
      <header className="embed-hide border-b border-border bg-card/80 backdrop-blur-md px-4 py-3">
        <div className="container max-w-5xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center" aria-label="meet home">
            <BrandLogo size="small" />
          </Link>
          <div className="flex items-center gap-3">
            <LanguageToggle variant="compact" />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="embed-tight flex-1 container max-w-5xl mx-auto px-4 py-8 sm:py-12">
        <div className="rounded-3xl border border-border bg-card shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[580px]">
          {/* Left Column: Host & Event Context */}
          <div className="p-6 sm:p-8 md:col-span-5 border-b md:border-b-0 md:border-r border-border bg-muted/20 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-xs uppercase font-mono tracking-wider text-muted-foreground">
                  {l("Meeting Host", "Hôte de la réunion", "المضيف")}
                </span>
                {hostInfo ? (
                  <h2 className="text-lg font-bold text-foreground">
                    {hostInfo.name || l("Your host", "Votre hôte", "المضيف")}
                  </h2>
                ) : (
                  <div className="h-6 w-40 rounded bg-muted animate-pulse" aria-hidden="true" />
                )}
              </div>

              {eventType ? (
                <>
                  <div className="space-y-2">
                    <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{eventType.title}</h1>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {eventType.description ||
                        l("Pick a time below to book a video call.", "Choisissez un créneau pour réserver un appel vidéo.", "اختر موعدًا لحجز مكالمة فيديو.")}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 pt-2 text-xs text-muted-foreground font-mono">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      <span>
                        {eventType.durationMinutes} {l("minutes", "minutes", "دقيقة")}
                      </span>
                    </div>
                    {hostInfo?.timezone && (
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-primary" />
                        <span>{l("Host's time zone: ", "Fuseau horaire de l'hôte : ", "توقيت المضيف: ")}{hostInfo.timezone}</span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-3" aria-busy="true" aria-label={l("Loading", "Chargement", "جارٍ التحميل")}>
                  <div className="h-8 w-3/4 rounded bg-muted animate-pulse" />
                  <div className="h-3 w-full rounded bg-muted animate-pulse" />
                  <div className="h-3 w-5/6 rounded bg-muted animate-pulse" />
                  <div className="h-3 w-1/3 rounded bg-muted animate-pulse" />
                </div>
              )}
            </div>

            {/* Timezone Selector for Attendee */}
            <div className="pt-6 border-t border-border space-y-2">
              <label
                htmlFor="attendee-tz-select"
                className="text-xs font-semibold text-foreground flex items-center gap-1.5"
              >
                <Globe className="h-3.5 w-3.5 text-primary" />
                {l("Your Viewing Timezone", "Votre fuseau horaire", "منطقتك الزمنية")}
              </label>
              <select
                id="attendee-tz-select"
                value={attendeeTimezone}
                onChange={(e) => setAttendeeTimezone(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:ring-2 focus:ring-ring"
              >
                {!COMMON_TIMEZONES.includes(attendeeTimezone) && (
                  <option value={attendeeTimezone}>{attendeeTimezone}</option>
                )}
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right Column: Slot Picker / Booking Form */}
          <div className="p-6 sm:p-8 md:col-span-7 flex flex-col justify-between">
            {conflictError && (
              <div
                className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive"
                role="alert"
                id="booking-conflict-alert"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold">{l("This time is no longer free", "Ce créneau n'est plus libre", "هذا الموعد لم يعد متاحًا")}</span>
                  <p>{conflictError}</p>
                </div>
              </div>
            )}

            {generalError && (
              <div
                className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive"
                role="alert"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{generalError}</span>
              </div>
            )}

            {!selectedSlot ? (
              // Step 1: Pick Date & Slot
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-primary" />
                    {l("Select a Date", "Sélectionnez une date", "اختر التاريخ")}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {l("Dates follow the host's time zone. Times are shown in ", "Les dates suivent le fuseau de l'hôte. Les horaires sont affichés en ", "تتبع التواريخ توقيت المضيف، وتظهر المواعيد بتوقيت ")}{attendeeTimezone}.
                  </p>

                  <div className="mt-3 max-w-xs">
                    <input
                      type="date"
                      id="booking-date-picker"
                      value={dateInput}
                      min={minBookingDate}
                      aria-label={l("Date", "Date", "التاريخ")}
                      aria-describedby={dateHint ? "booking-date-hint" : undefined}
                      aria-invalid={dateHint ? true : undefined}
                      onChange={(e) => {
                        const value = e.target.value;
                        setDateInput(value);
                        const check = checkBookingDate(value, minBookingDate);
                        if (check === "ok") {
                          userSelectedDate.current = true;
                          setDateHint(null);
                          setSelectedDate(value);
                        } else {
                          // Partial values arrive while typing; wait for a full date.
                          setDateHint(check === "past" ? "past" : null);
                        }
                      }}
                      onBlur={() => {
                        if (checkBookingDate(dateInput, minBookingDate) !== "ok") {
                          setDateInput(selectedDate);
                          setDateHint(null);
                        }
                      }}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:ring-2 focus:ring-ring"
                    />
                    {dateHint === "past" && (
                      <p id="booking-date-hint" className="mt-1.5 text-xs text-destructive">
                        {l("That day has passed. Please pick a later date.", "Ce jour est passé. Choisissez une date ultérieure.", "هذا اليوم قد مضى. يرجى اختيار تاريخ لاحق.")}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-foreground mb-3 flex items-center justify-between">
                    <span>{l("Available Time Slots", "Créneaux horaires disponibles", "المواعيد المتاحة")}</span>
                    <span className="text-xs font-mono font-normal text-muted-foreground">
                      {slots.filter((slot) => slot.available).length} {l("available", "disponibles", "متاح")}
                    </span>
                  </h3>

                  {loadingSlots ? (
                    <div className="py-12 text-center text-xs text-muted-foreground animate-pulse font-mono">
                      {l("Loading available times...", "Chargement des créneaux...", "جارٍ تحميل المواعيد المتاحة...")}
                    </div>
                  ) : slots.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground text-xs space-y-1">
                      <p className="font-semibold text-foreground">
                        {l("No available slots on this date.", "Aucun créneau disponible pour cette date.", "لا توجد مواعيد متاحة في هذا اليوم.")}
                      </p>
                      <p>
                        {l("Try another day using the date field above.", "Essayez un autre jour avec le champ de date ci-dessus.", "جرّب يومًا آخر من حقل التاريخ أعلاه.")}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                      {slots.map((slot) => (
                        <button
                          key={slot.slotId}
                          type="button"
                          id={`slot-btn-${slot.slotId}`}
                          onClick={() => {
                            if (slot.available) setSelectedSlot(slot);
                          }}
                          disabled={!slot.available}
                          aria-disabled={!slot.available}
                          aria-label={`${slot.displayTime}, ${new Intl.DateTimeFormat(dateLocale, { dateStyle: "full", timeZone: attendeeTimezone }).format(new Date(slot.startTimeUtc))}, ${attendeeTimezone}${slot.available ? "" : `, ${l("unavailable", "indisponible", "غير متاح")}`}`}
                          title={slot.available ? (l("Available", "Disponible", "متاح")) : (l("This time is unavailable", "Indisponible", "هذا الموعد غير متاح"))}
                          className={slot.available
                            ? "px-4 py-2.5 rounded-xl border border-border bg-card hover:border-primary hover:bg-primary/5 text-sm font-semibold text-foreground transition-all flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-ring"
                            : "px-4 py-2.5 rounded-xl border border-border/60 bg-muted/60 text-sm font-medium text-muted-foreground/60 line-through cursor-not-allowed opacity-60 flex items-center justify-center gap-1.5"}
                        >
                          <Clock className={`h-3.5 w-3.5 ${slot.available ? "text-primary" : "text-muted-foreground/50"}`} />
                          <span>{slot.displayTime}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              // Step 2: Attendee Details Form
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <span className="text-xs uppercase font-mono text-muted-foreground">
                      {l("Selected Time", "Horaire sélectionné", "الموعد المختار")}
                    </span>
                    <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      {selectedSlot.displayTime}–{new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: attendeeTimezone }).format(new Date(selectedSlot.endTimeUtc))} ({attendeeTimezone})
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {l("Date: ", "Date : ", "التاريخ: ")}
                      {new Intl.DateTimeFormat(dateLocale, { dateStyle: "full", timeZone: attendeeTimezone }).format(new Date(selectedSlot.startTimeUtc))}
                    </p>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedSlot(null)}
                    className="text-xs gap-1"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    {l("Change Time", "Changer d'horaire", "تغيير الموعد")}
                  </Button>
                </div>

                <form onSubmit={handleBookingSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="attendee-name-input"
                      className="text-xs font-semibold text-foreground uppercase tracking-wider"
                    >
                      {l("Your Full Name *", "Votre nom et prénom *", "الاسم واللقب *")}
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <input
                        id="attendee-name-input"
                        type="text"
                        required
                        value={attendeeName}
                        onChange={(e) => setAttendeeName(e.target.value)}
                        autoComplete="name"
                        placeholder={l("First and last name", "Prénom et nom", "الاسم واللقب")}
                        className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm text-foreground focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="attendee-email-input"
                      className="text-xs font-semibold text-foreground uppercase tracking-wider"
                    >
                      {l("Email Address *", "Adresse e-mail *", "البريد الإلكتروني *")}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <input
                        id="attendee-email-input"
                        type="email"
                        required
                        value={attendeeEmail}
                        onChange={(e) => setAttendeeEmail(e.target.value)}
                        autoComplete="email"
                        placeholder={l("you@example.com", "vous@exemple.com", "you@example.com")}
                        className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm text-foreground focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="attendee-notes-input"
                      className="text-xs font-semibold text-foreground uppercase tracking-wider"
                    >
                      {l("Meeting Notes or Agenda (Optional)", "Notes ou ordre du jour (facultatif)", "ملاحظات أو جدول أعمال (اختياري)")}
                    </label>
                    <div className="relative">
                      <FileText className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <textarea
                        id="attendee-notes-input"
                        rows={3}
                        value={attendeeNotes}
                        onChange={(e) => setAttendeeNotes(e.target.value)}
                        placeholder={l("Please share what you would like to discuss...", "Partagez les sujets que vous souhaitez aborder...", "شاركنا المواضيع التي تودّ مناقشتها...")}
                        className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm text-foreground focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full gap-2 mt-4"
                    id="confirm-booking-btn"
                  >
                    {submitting
                      ? (l("Booking...", "Réservation en cours...", "جارٍ الحجز..."))
                      : (l("Confirm & Schedule Meeting", "Confirmer et planifier la réunion", "تأكيد وحجز الموعد"))}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    {l(
                      "You'll get a confirmation email with the link to join. It opens in your browser, with nothing to install.",
                      "Vous recevrez un e-mail de confirmation avec le lien pour rejoindre. Il s'ouvre dans votre navigateur, sans rien à installer.",
                      "ستصلك رسالة تأكيد بالبريد الإلكتروني فيها رابط الانضمام. يفتح في المتصفح دون الحاجة إلى تثبيت أي شيء."
                    )}
                  </p>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
