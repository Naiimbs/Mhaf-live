import { db } from "@/lib/db";
import type { User } from "@/lib/db/types";
import { activeSiteOrigins, widgetSiteLimit } from "@/lib/embed/widget-sites";

/** What the dashboard shows about a host's widget websites. */
export async function getWidgetSitesOverview(host: Pick<User, "id" | "plan">) {
  const [sites, blocked] = await Promise.all([db.getWidgetSites(host.id), db.getWidgetBlockedOrigins(host.id)]);
  const active = new Set(activeSiteOrigins(sites, host.plan));
  return {
    plan: host.plan === "pro" ? "pro" : "free",
    limit: widgetSiteLimit(host.plan),
    sites: sites.map((site) => ({
      id: site.id,
      origin: site.origin,
      label: site.label,
      createdAt: site.createdAt.toISOString(),
      lastSeenAt: site.lastSeenAt ? site.lastSeenAt.toISOString() : null,
      active: active.has(site.origin),
    })),
    blocked: blocked.map((item) => ({ origin: item.origin, count: item.count, lastSeenAt: item.lastSeenAt.toISOString() })),
  };
}

export type WidgetSitesOverview = Awaited<ReturnType<typeof getWidgetSitesOverview>>;
