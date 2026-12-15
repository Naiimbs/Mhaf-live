import * as React from "react";
import { headers } from "next/headers";
import { getCurrentHost } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { WidgetBuilder } from "./widget-builder";
import { getWidgetSitesOverview } from "@/lib/embed/widget-sites-server";

export const dynamic = "force-dynamic";

export default async function WidgetPage() {
  const host = await getCurrentHost();
  if (!host) return null;
  const eventTypes = (await db.getEventTypesByHostId(host.id)).filter((eventType) => eventType.isActive);

  let appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  if (!appUrl) {
    const h = await headers();
    const hostHeader = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
    const proto = h.get("x-forwarded-proto") || (hostHeader.startsWith("localhost") ? "http" : "https");
    appUrl = `${proto}://${hostHeader}`;
  }

  const sites = await getWidgetSitesOverview(host);

  return (
    <WidgetBuilder
      sites={sites}
      hostId={host.id}
      appUrl={appUrl}
      eventTypes={eventTypes.map((eventType) => ({ slug: eventType.slug, title: eventType.title }))}
    />
  );
}
