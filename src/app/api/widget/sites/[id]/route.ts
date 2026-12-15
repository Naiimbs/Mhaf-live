import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentHost } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { normalizeSiteOrigin } from "@/lib/embed/widget-sites";
import { getWidgetSitesOverview } from "@/lib/embed/widget-sites-server";

export const dynamic = "force-dynamic";

const SiteSchema = z.object({
  website: z.string().trim().min(1).max(300),
  label: z.string().trim().max(60).optional().or(z.literal("")),
});

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const host = await getCurrentHost();
  if (!host) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = SiteSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_WEBSITE" }, { status: 400 });
  const origin = normalizeSiteOrigin(parsed.data.website);
  if (!origin) return NextResponse.json({ error: "INVALID_WEBSITE" }, { status: 400 });
  try {
    await db.updateWidgetSite({ id, hostId: host.id, origin, label: parsed.data.label || null });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "WIDGET_SITE_NOT_FOUND") return NextResponse.json({ error: code }, { status: 404 });
    if (code === "WIDGET_SITE_EXISTS") return NextResponse.json({ error: code }, { status: 409 });
    throw error;
  }
  return NextResponse.json(await getWidgetSitesOverview(host));
}

export async function DELETE(_request: Request, { params }: Context) {
  const host = await getCurrentHost();
  if (!host) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const deleted = await db.deleteWidgetSite(id, host.id);
  if (!deleted) return NextResponse.json({ error: "WIDGET_SITE_NOT_FOUND" }, { status: 404 });
  return NextResponse.json(await getWidgetSitesOverview(host));
}
