"use client";

import * as React from "react";
import { useLanguage } from "@/lib/i18n/language-context";

import {
  bookingDateLocale,
  parseBookingLocale,
  readSetLanguageMessage,
  type BookingLocale,
} from "@/lib/i18n/booking-locale";

export { bookingEmailLocale, type BookingLocale } from "@/lib/i18n/booking-locale";

/** Booking pages language (en / fr / ar), from ?lang, the widget, or the app toggle. */
interface BookingLanguageValue {
  locale: BookingLocale;
  isFr: boolean;
  isAr: boolean;
  dir: "ltr" | "rtl";
  dateLocale: string;
  /** Pick the text for the current language. */
  l: (en: string, fr: string, ar: string) => string;
}

const BookingLanguageContext = React.createContext<BookingLanguageValue | null>(null);

export function BookingLanguageProvider({ children }: { children: React.ReactNode }) {
  const app = useLanguage();
  const [override, setOverride] = React.useState<BookingLocale | null>(null);

  React.useEffect(() => {
    setOverride(parseBookingLocale(new URLSearchParams(window.location.search).get("lang")));
    const onMessage = (event: MessageEvent) => {
      // Only the page that frames us may switch the language; the value is checked.
      if (event.source !== window.parent || window.parent === window) return;
      const next = readSetLanguageMessage(event.data);
      if (next) setOverride(next);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // The page's own EN/FR toggle wins over ?lang once the visitor uses it.
  React.useEffect(() => {
    const onUserChoice = () => setOverride(null);
    window.addEventListener("mhaf:locale-set", onUserChoice);
    return () => window.removeEventListener("mhaf:locale-set", onUserChoice);
  }, []);

  const locale: BookingLocale = override ?? (app.locale === "fr" ? "fr" : "en");

  React.useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = locale === "ar" ? "rtl" : "ltr";
    return () => {
      root.dir = "ltr";
    };
    // app.locale: the app provider rewrites <html lang> when it settles; apply ours again.
  }, [locale, app.locale]);

  const value = React.useMemo<BookingLanguageValue>(
    () => ({
      locale,
      isFr: locale === "fr",
      isAr: locale === "ar",
      dir: locale === "ar" ? "rtl" : "ltr",
      dateLocale: bookingDateLocale(locale),
      l: (en, fr, ar) => (locale === "ar" ? ar : locale === "fr" ? fr : en),
    }),
    [locale],
  );

  return <BookingLanguageContext.Provider value={value}>{children}</BookingLanguageContext.Provider>;
}

export function useBookingLanguage(): BookingLanguageValue {
  const value = React.useContext(BookingLanguageContext);
  if (value) return value;
  return {
    locale: "en",
    isFr: false,
    isAr: false,
    dir: "ltr",
    dateLocale: "en-US",
    l: (en) => en,
  };
}
