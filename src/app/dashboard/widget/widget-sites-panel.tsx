"use client";

import * as React from "react";
import Link from "next/link";
import { Globe, Pencil, Plus, Trash2, ShieldAlert, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import type { WidgetSitesOverview } from "@/lib/embed/widget-sites-server";

const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";

const ERRORS: Record<string, [string, string]> = {
  INVALID_WEBSITE: ["Enter a website address such as example.com (https only).", "Entrez une adresse comme exemple.com (https uniquement)."],
  WIDGET_SITE_EXISTS: ["This website is already in your list.", "Ce site est déjà dans votre liste."],
  WIDGET_SITE_LIMIT: ["You reached the limit of your plan.", "Vous avez atteint la limite de votre plan."],
  WIDGET_SITE_NOT_FOUND: ["This website no longer exists.", "Ce site n'existe plus."],
};

export function WidgetSitesPanel({ initial }: { initial: WidgetSitesOverview }) {
  const { isFr, locale } = useLanguage();
  const tr = (en: string, fr: string) => (isFr ? fr : en);
  const [data, setData] = React.useState(initial);
  const [website, setWebsite] = React.useState("");
  const [label, setLabel] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editWebsite, setEditWebsite] = React.useState("");
  const [editLabel, setEditLabel] = React.useState("");
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const used = data.sites.length;
  const atLimit = used >= data.limit;

  const call = async (url: string, init: RequestInit) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const pair = ERRORS[body.error as string];
        setError(pair ? tr(pair[0], pair[1]) : tr("Something went wrong. Please retry.", "Une erreur est survenue. Réessayez."));
        return false;
      }
      setData(body as WidgetSitesOverview);
      return true;
    } finally {
      setBusy(false);
    }
  };

  const add = async (value: string, name = "") => {
    if (await call("/api/widget/sites", { method: "POST", body: JSON.stringify({ website: value, label: name }) })) {
      setWebsite("");
      setLabel("");
    }
  };

  const save = async (id: string) => {
    if (await call(`/api/widget/sites/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ website: editWebsite, label: editLabel }) })) {
      setEditingId(null);
    }
  };

  const remove = async (id: string) => {
    if (await call(`/api/widget/sites/${encodeURIComponent(id)}`, { method: "DELETE" })) setConfirmDeleteId(null);
  };

  const when = (iso: string) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  return (
    <section aria-labelledby="widget-sites-title" className="rounded-2xl border border-border bg-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="widget-sites-title" className="text-base font-bold flex items-center gap-2">
          <Globe className="h-5 w-5 text-primary" aria-hidden="true" />
          {tr("My websites", "Mes sites web")}
        </h2>
        <span id="widget-sites-usage" className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
          {used} / {data.limit} {tr("websites", "sites")} · {data.plan === "pro" ? "Pro" : tr("Free", "Gratuit")}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {tr(
          "The widget only shows the booking form on these websites. Other sites get a link to your booking page instead.",
          "Le widget n'affiche le formulaire que sur ces sites. Les autres sites montrent un lien vers votre page de réservation.",
        )}
      </p>

      {error && <p role="alert" id="widget-sites-error" className="text-sm text-destructive">{error}</p>}

      {data.sites.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border" id="widget-sites-list">
          {data.sites.map((site) => (
            <li key={site.id} className="p-3 space-y-2" data-site={site.origin}>
              {editingId === site.id ? (
                <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); save(site.id); }}>
                  <input aria-label={tr("Website", "Site web")} className={field} value={editWebsite} onChange={(e) => setEditWebsite(e.target.value)} />
                  <input aria-label={tr("Name (optional)", "Nom (facultatif)")} className={field} value={editLabel} maxLength={60} onChange={(e) => setEditLabel(e.target.value)} />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={busy}>{tr("Save", "Enregistrer")}</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}>{tr("Cancel", "Annuler")}</Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" dir="ltr">{site.label ? `${site.label} · ` : ""}{site.origin.replace("https://", "")}</p>
                    <p className="text-xs">
                      {!site.active ? (
                        <span className="text-amber-600">{tr("Paused: over your plan limit", "En pause : au-delà de la limite du plan")}</span>
                      ) : site.lastSeenAt ? (
                        <span className="text-emerald-600">● {tr("Installed, last seen", "Installé, vu le")} {when(site.lastSeenAt)}</span>
                      ) : (
                        <span className="text-muted-foreground">○ {tr("Not detected yet: paste the code on this site", "Pas encore détecté : collez le code sur ce site")}</span>
                      )}
                    </p>
                  </div>
                  {confirmDeleteId === site.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs">{tr("Remove this website?", "Retirer ce site ?")}</span>
                      <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => remove(site.id)}>{tr("Remove", "Retirer")}</Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDeleteId(null)}>{tr("Keep", "Garder")}</Button>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      <Button type="button" size="sm" variant="ghost" aria-label={`${tr("Edit", "Modifier")} ${site.origin}`}
                        onClick={() => { setEditingId(site.id); setEditWebsite(site.origin); setEditLabel(site.label || ""); setConfirmDeleteId(null); }}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" aria-label={`${tr("Remove", "Retirer")} ${site.origin}`}
                        onClick={() => { setConfirmDeleteId(site.id); setEditingId(null); }}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {atLimit ? (
        <div id="widget-upgrade" className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-2">
          <p className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            {data.plan === "pro"
              ? tr("You use all the websites of your plan.", "Vous utilisez tous les sites de votre plan.")
              : tr(`The free plan includes ${data.limit} websites.`, `Le plan gratuit inclut ${data.limit} sites.`)}
          </p>
          {data.plan !== "pro" && (
            <>
              <p className="text-xs text-muted-foreground">
                {tr("The Pro plan (more websites) is coming soon. Tell us if you need it now.", "Le plan Pro (plus de sites) arrive bientôt. Dites-nous si vous en avez besoin dès maintenant.")}
              </p>
              <Button asChild size="sm" variant="outline"><Link href="/#tiers">{tr("See plans", "Voir les plans")}</Link></Button>
            </>
          )}
        </div>
      ) : (
        <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); add(website, label); }}>
          <input id="widget-site-input" aria-label={tr("Website address", "Adresse du site")} className={field} placeholder="example.com" dir="ltr" value={website} onChange={(e) => setWebsite(e.target.value)} />
          <input aria-label={tr("Name (optional)", "Nom (facultatif)")} className={field} placeholder={tr("Name (optional)", "Nom (facultatif)")} maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
          <Button type="submit" size="sm" disabled={busy || !website.trim()} className="gap-1.5" id="widget-site-add">
            <Plus className="h-4 w-4" /> {tr("Add", "Ajouter")}
          </Button>
        </form>
      )}

      {data.blocked.length > 0 && (
        <div className="space-y-2" id="widget-blocked">
          <h3 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            {tr("Websites that tried to show your widget", "Sites qui ont essayé d'afficher votre widget")}
          </h3>
          <ul className="space-y-1">
            {data.blocked.map((item) => (
              <li key={item.origin} className="flex items-center justify-between gap-2 text-xs">
                <span dir="ltr">{item.origin.replace("https://", "")} · {item.count}× · {when(item.lastSeenAt)}</span>
                {!atLimit && (
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => add(item.origin)}>
                    {tr("Allow", "Autoriser")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
