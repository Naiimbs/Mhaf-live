/**
 * Websites allowed to show a host's booking widget, the free/pro limit, and
 * the decision for a framed request of the booking page.
 *
 * Enforcement reads the browser's Sec-Fetch-Dest and Referer headers on the
 * iframe document request: a page cannot forge another site's Referer, so a
 * site that is not on the host's list gets a "book on meet" fallback instead
 * of the form. This is a plan limit, not a security boundary: the booking
 * page itself is public.
 */
export type HostPlan = "free" | "pro";

export const WIDGET_SITE_LIMITS: Record<HostPlan, number> = { free: 2, pro: 20 };

export function widgetSiteLimit(plan: HostPlan | undefined | null): number {
  return WIDGET_SITE_LIMITS[plan === "pro" ? "pro" : "free"];
}

/** "naiimbsili.com", "https://www.naiimbsili.com/contact" -> "https://naiimbsili.com" / "https://www.naiimbsili.com" */
export function normalizeSiteOrigin(input: string): string | null {
  let value = String(input || "").trim();
  if (!value || value.length > 253 + 12) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  // A real public domain: labels of letters, digits and dashes, with a dot.
  if (!/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return null;
  return `https://${host}`;
}

function bareHost(origin: string): string {
  return new URL(origin).hostname.replace(/^www\./, "");
}

/** naiimbsili.com and www.naiimbsili.com count as the same website. */
export function sameWebsite(a: string, b: string): boolean {
  try {
    return bareHost(a) === bareHost(b);
  } catch {
    return false;
  }
}

export interface FrameRequestInfo {
  secFetchDest: string | null;
  secFetchSite: string | null;
  referer: string | null;
  appOrigin: string;
}

export type FrameDecision =
  | { decision: "not-framed" }
  | { decision: "allow"; origin: string | null }
  | { decision: "block"; origin: string | null };

export function evaluateFrameRequest(info: FrameRequestInfo, allowedOrigins: string[]): FrameDecision {
  const dest = (info.secFetchDest || "").toLowerCase();
  // Old browsers do not send Sec-Fetch-Dest: let them through rather than break booking.
  if (dest !== "iframe" && dest !== "frame") return { decision: "not-framed" };
  if ((info.secFetchSite || "").toLowerCase() === "same-origin") return { decision: "allow", origin: null };

  let origin: string | null = null;
  try {
    origin = info.referer ? new URL(info.referer).origin : null;
  } catch {
    origin = null;
  }
  if (!origin) return { decision: "block", origin: null };
  if (origin === info.appOrigin) return { decision: "allow", origin: null };
  if (new URL(origin).protocol !== "https:") return { decision: "block", origin };
  return allowedOrigins.some((allowed) => sameWebsite(allowed, origin!))
    ? { decision: "allow", origin }
    : { decision: "block", origin };
}

/** Sites past the plan limit (oldest first are kept) do not work until the host upgrades. */
export function activeSiteOrigins(sites: Array<{ origin: string; createdAt: Date }>, plan: HostPlan | undefined | null): string[] {
  return [...sites]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, widgetSiteLimit(plan))
    .map((site) => site.origin);
}
