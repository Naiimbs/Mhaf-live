"use client";

import * as React from "react";
import { Check, Copy, Code2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  buildWidgetSnippet,
  DEFAULT_WIDGET_COLOR,
  type WidgetLanguage,
  type WidgetMode,
  type WidgetPosition,
} from "@/lib/embed/widget-snippet";
import type { WidgetSitesOverview } from "@/lib/embed/widget-sites-server";
import { WidgetSitesPanel } from "./widget-sites-panel";

interface WidgetBuilderProps {
  hostId: string;
  appUrl: string;
  eventTypes: Array<{ slug: string; title: string }>;
  sites: WidgetSitesOverview;
}

const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";
const labelCls = "block text-xs font-semibold text-muted-foreground mb-1.5";

export function WidgetBuilder({ hostId, appUrl, eventTypes, sites }: WidgetBuilderProps) {
  const { isFr } = useLanguage();
  const tr = (en: string, fr: string) => (isFr ? fr : en);

  const [eventSlug, setEventSlug] = React.useState(eventTypes[0]?.slug || "");
  const [mode, setMode] = React.useState<WidgetMode>("button");
  const [language, setLanguage] = React.useState<WidgetLanguage>("auto");
  const [position, setPosition] = React.useState<WidgetPosition>("bottom-right");
  const [color, setColor] = React.useState(DEFAULT_WIDGET_COLOR);
  const [labels, setLabels] = React.useState({ fr: "", ar: "", en: "" });
  const [copied, setCopied] = React.useState(false);
  const [previewLang, setPreviewLang] = React.useState<"fr" | "ar" | "en">("fr");

  const options = {
    appUrl,
    hostId,
    eventSlug,
    mode,
    language,
    position,
    color,
    labels,
    inlineTarget: mode === "inline" ? "#mhaf-booking" : undefined,
  };

  let snippet = "";
  let error: string | null = null;
  try {
    snippet = eventSlug ? buildWidgetSnippet(options) : "";
  } catch (err) {
    error = err instanceof Error ? err.message : "Invalid settings.";
  }

  // The preview loads the real widget from this app, inside a sandbox page that
  // can switch its <html lang> to show how the widget follows the site's language.
  const previewSnippet = React.useMemo(() => {
    if (!eventSlug) return "";
    try {
      return buildWidgetSnippet({ ...options, appUrl: window.location.origin });
    } catch {
      return "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventSlug, mode, language, position, color, labels.fr, labels.ar, labels.en]);

  const previewDoc = previewSnippet
    ? `<!doctype html><html lang="${previewLang}" dir="${previewLang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><style>body{margin:0;font-family:system-ui,sans-serif;background:#f4f4f5;color:#18181b;min-height:100vh}main{padding:24px}h1{font-size:20px;margin:0 0 8px}p{color:#52525b;font-size:14px}</style></head><body><main><h1>${
        previewLang === "ar" ? "موقعك" : previewLang === "fr" ? "Votre site" : "Your website"
      }</h1><p>${
        previewLang === "ar" ? "معاينة الأداة كما سيراها زوّارك." : previewLang === "fr" ? "Aperçu du widget tel que vos visiteurs le verront." : "Preview of the widget as your visitors will see it."
      }</p>${mode === "inline" ? "" : ""}</main>${previewSnippet}</body></html>`
    : "";

  const copy = async () => {
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (eventTypes.length === 0) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <h1 className="text-2xl font-bold mb-2">{tr("Website widget", "Widget site web")}</h1>
        <p className="text-sm text-muted-foreground">
          {tr(
            "Create an event type in the calendar first. The widget lets visitors book it from your website.",
            "Créez d'abord un type d'événement dans le calendrier. Le widget permet de le réserver depuis votre site.",
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Code2 className="h-6 w-6 text-primary" aria-hidden="true" />
          {tr("Website widget", "Widget site web")}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {tr(
            "Let visitors book you from your websites. Add them below, customize the widget, then paste the code before </body>.",
            "Vos visiteurs réservent depuis vos sites. Ajoutez-les ci-dessous, personnalisez le widget, puis collez le code avant </body>.",
          )}
        </p>
      </div>

      <WidgetSitesPanel initial={sites} />

      <div className="grid gap-6 lg:grid-cols-2">
        <form className="space-y-4 rounded-2xl border border-border bg-card p-5" onSubmit={(e) => e.preventDefault()}>
          <div>
            <label htmlFor="widget-event" className={labelCls}>{tr("Event", "Événement")}</label>
            <select id="widget-event" className={field} value={eventSlug} onChange={(e) => setEventSlug(e.target.value)}>
              {eventTypes.map((eventType) => (
                <option key={eventType.slug} value={eventType.slug}>{eventType.title}</option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className={labelCls}>{tr("Display", "Affichage")}</legend>
            <div className="flex gap-2">
              {(["button", "inline"] as const).map((value) => (
                <label key={value} className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-sm ${mode === value ? "border-primary bg-primary/10 font-semibold" : "border-border"}`}>
                  <input type="radio" name="widget-mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />
                  {value === "button" ? tr("Floating button", "Bouton flottant") : tr("Inside a page", "Dans une page")}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="widget-language" className={labelCls}>{tr("Language", "Langue")}</label>
              <select id="widget-language" className={field} value={language} onChange={(e) => setLanguage(e.target.value as WidgetLanguage)}>
                <option value="auto">{tr("Follow the website", "Suivre le site")}</option>
                <option value="fr">Français</option>
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
            </div>
            {mode === "button" && (
              <div>
                <label htmlFor="widget-position" className={labelCls}>{tr("Position", "Position")}</label>
                <select id="widget-position" className={field} value={position} onChange={(e) => setPosition(e.target.value as WidgetPosition)}>
                  <option value="bottom-right">{tr("Bottom right", "En bas à droite")}</option>
                  <option value="bottom-left">{tr("Bottom left", "En bas à gauche")}</option>
                </select>
              </div>
            )}
          </div>

          {mode === "button" && (
            <div>
              <label htmlFor="widget-color" className={labelCls}>{tr("Button color", "Couleur du bouton")}</label>
              <div className="flex items-center gap-2">
                <input id="widget-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 rounded border border-border bg-background" />
                <span className="font-mono text-sm">{color}</span>
              </div>
            </div>
          )}

          <fieldset className="space-y-2">
            <legend className={labelCls}>{tr("Button text (optional)", "Texte du bouton (facultatif)")}</legend>
            {(["fr", "ar", "en"] as const).map((code) => (
              <input
                key={code}
                aria-label={`${tr("Button text", "Texte du bouton")} (${code.toUpperCase()})`}
                dir={code === "ar" ? "rtl" : "ltr"}
                maxLength={60}
                className={field}
                value={labels[code]}
                placeholder={code === "fr" ? "Réserver un appel" : code === "ar" ? "احجز موعدًا" : "Book a call"}
                onChange={(e) => setLabels((prev) => ({ ...prev, [code]: e.target.value }))}
              />
            ))}
          </fieldset>
        </form>

        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{tr("Code to paste", "Code à coller")}</h2>
              <Button type="button" size="sm" onClick={copy} disabled={!snippet} className="gap-1.5" id="copy-widget-code">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? tr("Copied", "Copié") : tr("Copy code", "Copier le code")}
              </Button>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">{error}</p>
            ) : (
              <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed" dir="ltr"><code id="widget-code">{snippet}</code></pre>
            )}
            <p className="text-xs text-muted-foreground">
              {mode === "inline"
                ? tr("Put the <div> where the booking form should appear.", "Placez le <div> là où le formulaire doit apparaître.")
                : tr("Your own buttons can open it too: add data-mhaf-booking-open to them.", "Vos propres boutons peuvent aussi l'ouvrir : ajoutez-leur data-mhaf-booking-open.")}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{tr("Preview", "Aperçu")}</h2>
              <div role="group" aria-label={tr("Website language", "Langue du site")} className="flex gap-1">
                {(["fr", "ar", "en"] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={previewLang === code}
                    onClick={() => setPreviewLang(code)}
                    className={`rounded-md px-2 py-1 text-xs font-semibold ${previewLang === code ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            {previewDoc && (
              <iframe
                key={previewDoc}
                title={tr("Widget preview", "Aperçu du widget")}
                srcDoc={previewDoc}
                className="w-full h-[420px] rounded-lg border border-border bg-white"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
