import * as React from "react";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { activeSiteOrigins, evaluateFrameRequest } from "@/lib/embed/widget-sites";
import { EmbedNotAllowed } from "@/components/embed-not-allowed";

export const dynamic = "force-dynamic";

/**
 * Inside the website widget, only the host's listed websites (within their
 * plan) get the booking form. Other sites get a link to book on meet instead,
 * so no visitor is left without a way to book. Direct visits are untouched.
 */
export default async function BookingEventLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ hostSlug: string; eventSlug: string }>;
}) {
  const { hostSlug, eventSlug } = await params;
  const h = await headers();
  const forwardedHost = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || "https";
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin : `${proto}://${forwardedHost}`;

  const frame = { secFetchDest: h.get("sec-fetch-dest"), secFetchSite: h.get("sec-fetch-site"), referer: h.get("referer"), appOrigin };
  if (frame.secFetchDest !== "iframe" && frame.secFetchDest !== "frame") return <>{children}</>;

  const host = await db.findUserById(hostSlug);
  if (!host) return <>{children}</>; // the page shows its own "host not found" state

  const sites = await db.getWidgetSites(host.id);
  const result = evaluateFrameRequest(frame, activeSiteOrigins(sites, host.plan));
  if (result.decision === "allow") {
    if (result.origin) await db.recordWidgetFrame(host.id, result.origin, true).catch(() => undefined);
    return <>{children}</>;
  }
  if (result.decision === "block") {
    if (result.origin) await db.recordWidgetFrame(host.id, result.origin, false).catch(() => undefined);
    const bookingUrl = `${appOrigin}/book/${encodeURIComponent(hostSlug)}/${encodeURIComponent(eventSlug)}`;
    return <EmbedNotAllowed bookingUrl={bookingUrl} />;
  }
  return <>{children}</>;
}
