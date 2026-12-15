import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentHost } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { normalizeSiteOrigin, widgetSiteLimit } from "@/lib/embed/widget-sites";
import { getWidgetSitesOverview } from "@/lib/embed/widget-sites-server";

export const dynamic = "force-dynamic";

const SiteSchema = z.object({
  website: z.string().trim().min(1).max(300),
  label: z.string().trim().max(60).optional().or(z.literal("")),
});

export async function GET() {
  const host = await getCurrentHost();
  if (!host) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getWidgetSitesOverview(host));
}

export async function POST(request: Request) {
  const host = await getCurrentHost();
  if (!host) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = SiteSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_WEBSITE" }, { status: 400 });
  const origin = normalizeSiteOrigin(parsed.data.website);
  if (!origin) return NextResponse.json({ error: "INVALID_WEBSITE" }, { status: 400 });
  try {
    await db.addWidgetSite({ hostId: host.id, origin, label: parsed.data.label || null, limit: widgetSiteLimit(host.plan) });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "WIDGET_SITE_LIMIT") return NextResponse.json({ error: code }, { status: 402 });
    if (code === "WIDGET_SITE_EXISTS") return NextResponse.json({ error: code }, { status: 409 });
    throw error;
  }
  return NextResponse.json(await getWidgetSitesOverview(host), { status: 201 });
}
