"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Calendar, Clock, User, Mail, Video, ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageToggle } from "@/components/language-toggle";
import { useBookingLanguage } from "@/lib/i18n/booking-language";
import { useIsEmbedded } from "@/components/embed-bridge";
import { EARLY_JOIN_MINUTES, getJoinWindowState, type JoinWindowState } from "@/lib/scheduling/join-window";

interface ConfirmationViewProps {
  booking: {
    uid: string;
    attendeeName: string;
    attendeeEmail: string;
    startTime: string | Date;
    endTime: string | Date;
    status: string;
    confirmationEmailSentAt?: any;
    confirmationEmailError?: string | null;
  };
  host: {
    name: string | null;
    email: string;
    timezone?: string;
  } | null;
  /** Mirrors the server rule in /api/connection-details (ENFORCE_MEETING_TIME_WINDOW). */
  enforceJoinWindow?: boolean;
}

export function ConfirmationView({ booking, host, enforceJoinWindow = true }: ConfirmationViewProps) {
  const { isFr, isAr, l, dateLocale } = useBookingLanguage();
  const embedded = useIsEmbedded();
  const start = new Date(booking.startTime);
  const end = new Date(booking.endTime);
  const [activeTz, setActiveTz] = React.useState<string>(() => host?.timezone || "Europe/Paris");

  // Computed in the browser only (its clock decides), then refreshed so the
  // button appears by itself when the room opens.
  const [joinState, setJoinState] = React.useState<JoinWindowState | null>(null);
  React.useEffect(() => {
    const update = () =>
      setJoinState(enforceJoinWindow ? getJoinWindowState(start, end, new Date()) : { status: "open" });
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking.startTime, booking.endTime, enforceJoinWindow]);

  React.useEffect(() => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setActiveTz(detected);
    } catch {}
  }, []);

  return (
    <div className="min-h-screen embed-auto-height bg-background text-foreground flex flex-col" data-booking-start={start.toISOString()}>
      {/* Top Header */}
      <header className="embed-hide border-b border-border bg-card/80 backdrop-blur-md px-4 py-3">
        <div className="container max-w-3xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center" aria-label="meet home">
            <BrandLogo size="small" />
          </Link>
          <div className="flex items-center gap-3">
            <LanguageToggle variant="compact" />
            <span className="text-xs font-mono text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full font-semibold">
              {l("✓ Reservation Confirmed", "✓ Réservation confirmée", "✓ تم تأكيد الحجز")}
            </span>
          </div>
        </div>
      </header>

      {/* Main Card */}
      <main className="embed-tight flex-1 container max-w-3xl mx-auto px-4 py-10 sm:py-16">
        <div className="rounded-3xl border border-border bg-card shadow-sm p-6 sm:p-10 space-y-8">
          {/* Header Status */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-border pb-8">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shadow-sm">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                {l("You're Scheduled!", "Votre réunion est réservée !", "تم حجز موعدك!")}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {booking.confirmationEmailSentAt ? (
                  isAr ? (
                    <>تم إرسال بريد تأكيد يحتوي على رابط الدخول إلى <strong className="text-foreground">{booking.attendeeEmail}</strong>.</>
                  ) : isFr ? (
                    <>Un e-mail de confirmation contenant votre lien d'accès direct a été envoyé à <strong className="text-foreground">{booking.attendeeEmail}</strong>.</>
                  ) : (
                    <>Confirmation email sent to <strong className="text-foreground">{booking.attendeeEmail}</strong>.</>
                  )
                ) : booking.confirmationEmailError ? (
                  isAr ? (
                    <>تم تأكيد حجزك، لكن تعذّر إرسال بريد التأكيد إلى <strong className="text-foreground">{booking.attendeeEmail}</strong>. يرجى التواصل مع المضيف لإعادة إرساله.</>
                  ) : isFr ? (
                    <>Votre réservation est confirmée, mais l'e-mail de confirmation n'a pas pu être remis à <strong className="text-foreground">{booking.attendeeEmail}</strong>. Veuillez contacter votre hôte pour le renvoyer.</>
                  ) : (
                    <>Your booking is confirmed, but the confirmation email could not be delivered to <strong className="text-foreground">{booking.attendeeEmail}</strong>. Please contact your host to resend it.</>
                  )
                ) : (
                  isAr ? (
                    <>تم تأكيد حجزك لـ <strong className="text-foreground">{booking.attendeeEmail}</strong>.</>
                  ) : isFr ? (
                    <>Votre réservation est confirmée pour <strong className="text-foreground">{booking.attendeeEmail}</strong>.</>
                  ) : (
                    <>Your booking is confirmed for <strong className="text-foreground">{booking.attendeeEmail}</strong>.</>
                  )
                )}
              </p>
            </div>
          </div>

          {/* Booking Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-border bg-muted/20 p-5 space-y-3">
              <span className="text-xs font-mono uppercase text-muted-foreground">
                {l("Session Details", "Détails de la session", "تفاصيل الجلسة")}
              </span>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Calendar className="h-4 w-4 text-primary" />
                  <span>
                    {start.toLocaleDateString(dateLocale, { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: activeTz })}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm font-mono text-muted-foreground">
                  <Clock className="h-4 w-4 text-primary" />
                  <span>
                    {start.toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit", timeZone: activeTz })} – {end.toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit", timeZone: activeTz })} <span className="text-[11px] text-muted-foreground font-sans">({activeTz})</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-muted/20 p-5 space-y-3">
              <span className="text-xs font-mono uppercase text-muted-foreground">
                {l("Participants", "Participants", "المشاركون")}
              </span>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <User className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {l("Host: ", "Hôte : ", "المضيف: ")}
                    {host?.name || host?.email || "MHAF Host"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {l("Attendee: ", "Invité : ", "الضيف: ")}
                    {booking.attendeeName} ({booking.attendeeEmail})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Meeting Room Identity & High-Assurance Architecture Notice */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono uppercase text-muted-foreground">
                {l("Meeting Room Identifier", "Identifiant du salon", "معرّف قاعة الاجتماع")}
              </span>
              <span className="text-[11px] font-mono bg-primary/10 text-primary px-2.5 py-0.5 rounded-full font-semibold">
                UID: {booking.uid}
              </span>
            </div>

            <div className="rounded-xl bg-muted/60 p-3.5 flex items-start gap-3 text-xs text-muted-foreground font-mono">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
              <div>
                <p className="font-semibold text-foreground">
                  {l("End-to-End Meeting Room Provisioning", "Salon de réunion dédié & chiffré", "قاعة اجتماع خاصة ومشفّرة")}
                </p>
                <p className="mt-1 font-sans text-xs">
                  {isAr ? (
                    <>
                      هذه الجلسة مرتبطة بقاعة خاصة <strong>{booking.uid}</strong>.
                      في الموعد المحدد، يدخل المضيف والضيف مباشرة عبر WebRTC LiveKit دون أي إضافة.
                    </>
                  ) : isFr ? (
                    <>
                      Cette session est liée au jeton de salle <strong>{booking.uid}</strong>.
                      À l'heure convenue, l'hôte et l'invité rejoignent directement via WebRTC LiveKit
                      sans plugin externe.
                    </>
                  ) : (
                    <>
                      This session is bound to dedicated room token <strong>{booking.uid}</strong>.
                      Upon phase activation, both host and attendee join directly through WebRTC LiveKit
                      without external bridge plugins.
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Join Meeting Action: only while the room is open (15 min before → 1 h after) */}
          {joinState?.status === "open" && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-foreground">
                  {l("Ready for your call?", "Prêt pour votre rendez-vous ?", "جاهز لموعدك؟")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {l("Enter the PreJoin room to test your camera, microphone, and audio levels.", "Entrez dans la salle d'attente pour tester votre caméra, microphone et volume sonore.", "ادخل قاعة الانتظار لتجربة الكاميرا والميكروفون والصوت.")}
                </p>
              </div>
              <Button asChild size="default" className="gap-2 shadow-sm shrink-0 font-bold" id="enter-room-btn">
                <Link
                  href={`/rooms/${booking.uid}`}
                  // Inside the website widget, open the room in a new tab instead of inside the small frame.
                  target={embedded ? "_blank" : undefined}
                  rel={embedded ? "noopener" : undefined}
                >
                  <Video className="h-4 w-4" />
                  <span>{l("Enter PreJoin Room", "Entrer dans le salon", "دخول قاعة الانتظار")}</span>
                </Link>
              </Button>
            </div>
          )}

          {joinState?.status === "too-early" && (
            <div id="room-opens-notice" className="rounded-2xl border border-border bg-muted/30 p-6 space-y-1">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                {l("The meeting room opens soon before your call", "La salle ouvrira peu avant votre rendez-vous", "تُفتح قاعة الاجتماع قبيل موعدك")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {l("You can enter from", "Vous pourrez entrer à partir du", "يمكنك الدخول ابتداءً من")}{" "}
                <strong className="text-foreground">
                  {joinState.opensAt.toLocaleString(dateLocale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: activeTz })}
                </strong>{" "}
                ({l(`${EARLY_JOIN_MINUTES} min before the start`, `${EARLY_JOIN_MINUTES} min avant le début`, `قبل ${EARLY_JOIN_MINUTES} دقيقة من البداية`)}).{" "}
                {l(
                  "The join link is in your confirmation email, and we will remind you the day before and just before.",
                  "Le lien est dans votre e-mail de confirmation, et nous vous le rappellerons la veille et juste avant.",
                  "رابط الدخول موجود في بريد التأكيد، وسنذكّرك به قبل يوم وقبيل الموعد.",
                )}
              </p>
            </div>
          )}

          {joinState?.status === "ended" && (
            <div id="room-closed-notice" className="rounded-2xl border border-border bg-muted/30 p-6">
              <p className="text-sm text-muted-foreground">
                {l("This meeting has ended and its room is closed.", "Cette réunion est terminée et sa salle est fermée.", "انتهى هذا الاجتماع وأُغلقت قاعته.")}
              </p>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-border">
            <Button asChild variant="outline" size="sm" className="embed-hide gap-1.5 text-xs">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                {l("Return to Homepage", "Retour à l'accueil", "العودة إلى الصفحة الرئيسية")}
              </Link>
            </Button>

            <span className="text-xs text-muted-foreground font-mono">
              Status: <strong className="text-emerald-500 uppercase">{booking.status}</strong>
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
