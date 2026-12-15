/**
 * Builds the <script> tag a host pastes on their website to show the booking
 * widget (public/embed/booking.js). Every value is checked and escaped, so the
 * snippet can never carry markup the host did not mean to paste.
 */
export type WidgetMode = "button" | "inline";
export type WidgetLanguage = "auto" | "en" | "fr" | "ar";
export type WidgetPosition = "bottom-right" | "bottom-left";

export interface WidgetOptions {
  appUrl: string;
  hostId: string;
  eventSlug: string;
  mode: WidgetMode;
  language: WidgetLanguage;
  position: WidgetPosition;
  color: string;
  labels: Partial<Record<"en" | "fr" | "ar", string>>;
  inlineTarget?: string;
}

export const DEFAULT_WIDGET_COLOR = "#2563eb";
const SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const COLOR = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
const TARGET = /^#[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function cleanLabel(value: string | undefined): string {
  return (value || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function widgetScriptUrl(appUrl: string): string {
  const url = new URL(appUrl);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("The app URL must use https.");
  }
  return `${url.origin}/embed/booking.js`;
}

export function buildWidgetSnippet(options: WidgetOptions): string {
  if (!SLUG.test(options.hostId) || !SLUG.test(options.eventSlug)) {
    throw new Error("Invalid host or event.");
  }
  const attrs: Array<[string, string]> = [
    ["src", widgetScriptUrl(options.appUrl)],
    ["data-host", options.hostId],
    ["data-event", options.eventSlug],
  ];
  if (options.mode === "inline") {
    attrs.push(["data-mode", "inline"]);
    const target = (options.inlineTarget || "").trim();
    if (target) {
      if (!TARGET.test(target)) throw new Error("The inline target must be an element id such as #booking.");
      attrs.push(["data-target", target]);
    }
  } else {
    if (options.position === "bottom-left") attrs.push(["data-position", "bottom-left"]);
    const color = COLOR.test(options.color) ? options.color.toLowerCase() : DEFAULT_WIDGET_COLOR;
    if (color !== DEFAULT_WIDGET_COLOR) attrs.push(["data-color", color]);
  }
  if (options.language !== "auto") attrs.push(["data-lang", options.language]);
  for (const code of ["fr", "ar", "en"] as const) {
    const label = cleanLabel(options.labels[code]);
    if (label) attrs.push([`data-label-${code}`, label]);
  }

  const lines = attrs.map(([key, value]) => `  ${key}="${escapeAttribute(value)}"`);
  const target = options.mode === "inline" && options.inlineTarget ? `<div id="${escapeAttribute(options.inlineTarget.slice(1))}"></div>\n` : "";
  return `${target}<script\n${lines.join("\n")}\n  defer></script>`;
}
