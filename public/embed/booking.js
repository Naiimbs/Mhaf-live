/*!
 * mhaf meet - booking widget
 *
 * Lets any visitor of a website book a meeting slot from a host's public
 * booking page, without leaving the site. The booking itself (slots, checks,
 * confirmation email, reminders) is done by mhaf meet; this file only shows
 * the page in a dialog or inline.
 *
 * Usage (floating button):
 *   <script src="https://meet.naiimbsili.com/embed/booking.js"
 *           data-host="your-host-slug" data-event="your-event-slug" defer></script>
 *
 * Optional attributes:
 *   data-mode       "button" (default, floating button + dialog) or "inline"
 *   data-target     CSS selector of the element that holds the inline widget
 *   data-label      Button text (all languages), or data-label-fr / -ar / -en
 *   data-lang       "auto" (default: follows the page's <html lang>, live),
 *                   or "fr", "ar", "en" to force one
 *   data-position   "bottom-right" (default) or "bottom-left"
 *   data-color      Button color as #rgb or #rrggbb
 *   data-offset     Distance from the bottom edge in px (default 24)
 *   data-hide-button  "true" to only open the dialog from your own buttons
 *
 * Any element with the attribute data-mhaf-booking-open opens the dialog,
 * and window.MhafBooking.open() / .close() do the same from code.
 * The page receives a "mhaf-booking:booked" DOM event after a booking.
 */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script || window.MhafBooking) return;

  var SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
  var COLOR = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

  function attr(name, fallback) {
    var value = script.getAttribute("data-" + name);
    return value === null || value === "" ? fallback : value;
  }

  var origin;
  try {
    origin = new URL(script.src).origin;
  } catch (e) {
    return;
  }

  var host = attr("host", "");
  var eventSlug = attr("event", "");
  if (!SLUG.test(host) || !SLUG.test(eventSlug)) {
    console.error("[mhaf booking] data-host and data-event must be the slugs of a public booking page.");
    return;
  }

  var LANGS = ["en", "fr", "ar"];
  function normalizeLang(value) {
    var code = String(value || "").trim().slice(0, 2).toLowerCase();
    return LANGS.indexOf(code) >= 0 ? code : null;
  }
  var forcedLang = normalizeLang(attr("lang", "auto"));
  function pageLang() {
    return forcedLang || normalizeLang(document.documentElement.lang) || normalizeLang(navigator.language) || "en";
  }
  var lang = pageLang();
  var mode = attr("mode", "button") === "inline" ? "inline" : "button";
  var position = attr("position", "bottom-right") === "bottom-left" ? "bottom-left" : "bottom-right";
  var color = attr("color", "#2563eb");
  if (!COLOR.test(color)) color = "#2563eb";
  var offset = parseInt(attr("offset", "24"), 10);
  if (!(offset >= 0 && offset <= 400)) offset = 24;
  var hideButton = attr("hide-button", "false") === "true";

  var TEXT = {
    fr: { button: "R\u00e9server un appel", close: "Fermer", loading: "Chargement\u2026" },
    en: { button: "Book a call", close: "Close", loading: "Loading\u2026" },
    ar: { button: "\u0627\u062d\u062c\u0632 \u0645\u0648\u0639\u062f\u064b\u0627", close: "\u0625\u063a\u0644\u0627\u0642", loading: "\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u062d\u0645\u064a\u0644\u2026" },
  };
  function textFor(code) {
    var base = TEXT[code];
    var label = attr("label-" + code, attr("label", base.button)).slice(0, 60);
    return { button: label, title: label, close: base.close, loading: base.loading };
  }
  var text = textFor(lang);
  var label = text.button;

  function bookingUrl() {
    return origin + "/book/" + encodeURIComponent(host) + "/" + encodeURIComponent(eventSlug) + "?embed=1&lang=" + lang;
  }

  var langListeners = [];
  function onLangChange(fn) {
    langListeners.push(fn);
  }
  function sendLang(frame) {
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage({ source: "mhaf-booking-host", type: "set-lang", lang: lang }, origin);
    }
  }
  if (!forcedLang && window.MutationObserver) {
    // Follow the website when its language switcher changes <html lang>.
    new MutationObserver(function () {
      var next = pageLang();
      if (next === lang) return;
      lang = next;
      text = textFor(lang);
      label = text.button;
      for (var i = 0; i < langListeners.length; i++) langListeners[i]();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  }

  function createFrame(title) {
    var frame = document.createElement("iframe");
    frame.src = bookingUrl();
    frame.title = title;
    frame.loading = "lazy";
    frame.setAttribute("allow", "clipboard-write");
    frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    frame.style.cssText = "border:0;width:100%;display:block;background:transparent;color-scheme:normal;";
    return frame;
  }

  function fromFrame(event, frame) {
    var data = event.data;
    return (
      frame &&
      event.origin === origin &&
      event.source === frame.contentWindow &&
      data &&
      typeof data === "object" &&
      data.source === "mhaf-booking"
    );
  }

  function announceBooked() {
    var evt;
    try {
      evt = new CustomEvent("mhaf-booking:booked", { bubbles: true });
    } catch (e) {
      evt = document.createEvent("Event");
      evt.initEvent("mhaf-booking:booked", true, false);
    }
    document.dispatchEvent(evt);
  }

  // ---------------------------------------------------------------- inline
  if (mode === "inline") {
    var targetSelector = attr("target", "");
    var mount = function () {
      var target = targetSelector ? document.querySelector(targetSelector) : null;
      if (!target) {
        target = document.createElement("div");
        script.parentNode.insertBefore(target, script);
      }
      var frame = createFrame(text.title);
      frame.style.height = "720px";
      frame.style.minHeight = "480px";
      frame.style.borderRadius = "16px";
      target.appendChild(frame);
      onLangChange(function () {
        frame.title = text.title;
        sendLang(frame);
      });
      window.addEventListener("message", function (event) {
        if (!fromFrame(event, frame)) return;
        if (event.data.type === "ready") sendLang(frame);
        else if (event.data.type === "resize" && typeof event.data.height === "number" && event.data.height > 0) {
          frame.style.height = Math.min(Math.max(event.data.height, 480), 4000) + "px";
        } else if (event.data.type === "booked") {
          announceBooked();
        }
      });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
    else mount();
    window.MhafBooking = { open: function () {}, close: function () {} };
    return;
  }

  // ---------------------------------------------------------------- dialog
  var hostEl = document.createElement("div");
  hostEl.setAttribute("data-mhaf-booking-widget", "");
  var root = hostEl.attachShadow ? hostEl.attachShadow({ mode: "open" }) : hostEl;

  var side = position === "bottom-left" ? "left" : "right";
  var style = document.createElement("style");
  style.textContent =
    ":host{all:initial}" +
    ".mb-btn{position:fixed;" + side + ":24px;bottom:" + offset + "px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;" +
    "padding:12px 18px;border:0;border-radius:999px;background:" + color + ";color:#fff;font:600 15px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;" +
    "box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer;min-height:44px}" +
    ".mb-btn:hover{filter:brightness(1.08)}" +
    ".mb-btn:focus-visible,.mb-close:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 6px " + color + "}" +
    ".mb-btn svg{width:18px;height:18px;flex:none}" +
    ".mb-overlay{position:fixed;inset:0;z-index:2147483001;background:rgba(9,9,11,.6);display:none;align-items:center;justify-content:center;padding:16px}" +
    ".mb-overlay[data-open]{display:flex}" +
    ".mb-dialog{position:relative;width:min(1040px,100%);height:min(820px,100%);background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.4);display:flex;flex-direction:column}" +
    ".mb-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px 10px 18px;background:#09090b;color:#fafafa;font:600 15px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
    ".mb-close{all:unset;cursor:pointer;width:40px;height:40px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;color:#fafafa}" +
    ".mb-close:hover{background:rgba(255,255,255,.12)}" +
    ".mb-body{position:relative;flex:1;min-height:0;background:#09090b}" +
    ".mb-body iframe{height:100%!important}" +
    ".mb-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#a1a1aa;font:14px system-ui,sans-serif}" +
    "@media (max-width:640px){.mb-overlay{padding:0}.mb-dialog{width:100%;height:100%;border-radius:0}.mb-btn{" + side + ":16px}}" +
    "@media (prefers-reduced-motion:no-preference){.mb-overlay[data-open] .mb-dialog{animation:mb-in .18s ease-out}}" +
    "@keyframes mb-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}";
  root.appendChild(style);

  var calendarIcon =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';

  var button = document.createElement("button");
  button.type = "button";
  button.className = "mb-btn";
  button.setAttribute("aria-haspopup", "dialog");
  button.innerHTML = calendarIcon;
  var buttonText = document.createElement("span");
  buttonText.textContent = label;
  button.appendChild(buttonText);
  if (hideButton) button.style.display = "none";

  var overlay = document.createElement("div");
  overlay.className = "mb-overlay";
  var dialog = document.createElement("div");
  dialog.className = "mb-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "mb-title");
  var bar = document.createElement("div");
  bar.className = "mb-bar";
  var title = document.createElement("span");
  title.id = "mb-title";
  title.textContent = label;
  var close = document.createElement("button");
  close.type = "button";
  close.className = "mb-close";
  close.setAttribute("aria-label", text.close);
  close.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  bar.appendChild(title);
  bar.appendChild(close);
  var body = document.createElement("div");
  body.className = "mb-body";
  var loading = document.createElement("div");
  loading.className = "mb-loading";
  loading.textContent = text.loading;
  body.appendChild(loading);
  dialog.appendChild(bar);
  dialog.appendChild(body);
  overlay.appendChild(dialog);

  root.appendChild(button);
  root.appendChild(overlay);

  var frame = null;
  var lastFocus = null;
  var savedOverflow = "";

  function open() {
    if (overlay.hasAttribute("data-open")) return;
    if (!frame) {
      frame = createFrame(text.title);
      frame.addEventListener("load", function () {
        loading.style.display = "none";
      });
      body.appendChild(frame);
    }
    // Focus inside the widget's shadow root shows up as the host element on document.
    lastFocus = document.activeElement === hostEl && root.activeElement ? root.activeElement : document.activeElement;
    savedOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    overlay.setAttribute("data-open", "");
    button.setAttribute("aria-expanded", "true");
    close.focus();
  }

  function shut() {
    if (!overlay.hasAttribute("data-open")) return;
    overlay.removeAttribute("data-open");
    button.setAttribute("aria-expanded", "false");
    document.documentElement.style.overflow = savedOverflow;
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  button.addEventListener("click", open);
  close.addEventListener("click", shut);
  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) shut();
  });
  document.addEventListener("keydown", function (event) {
    if (!overlay.hasAttribute("data-open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      shut();
    } else if (event.key === "Tab") {
      // Keep focus inside the dialog: the close button and the booking frame.
      var active = root.activeElement || document.activeElement;
      if (event.shiftKey && active === close) {
        event.preventDefault();
        if (frame) frame.focus();
      } else if (!event.shiftKey && active === frame) {
        event.preventDefault();
        close.focus();
      }
    }
  });
  document.addEventListener("click", function (event) {
    var el = event.target;
    while (el && el !== document) {
      if (el.hasAttribute && el.hasAttribute("data-mhaf-booking-open")) {
        event.preventDefault();
        open();
        return;
      }
      el = el.parentNode;
    }
  });
  function applyText() {
    buttonText.textContent = label;
    title.textContent = label;
    close.setAttribute("aria-label", text.close);
    loading.textContent = text.loading;
    var dir = lang === "ar" ? "rtl" : "ltr";
    button.setAttribute("dir", dir);
    bar.setAttribute("dir", dir);
    button.setAttribute("lang", lang);
    dialog.setAttribute("lang", lang);
    if (frame) frame.title = text.title;
  }
  applyText();
  onLangChange(function () {
    applyText();
    sendLang(frame);
  });

  window.addEventListener("message", function (event) {
    if (!fromFrame(event, frame)) return;
    if (event.data.type === "ready") sendLang(frame);
    else if (event.data.type === "booked") announceBooked();
  });

  function mount() {
    document.body.appendChild(hostEl);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);

  window.MhafBooking = { open: open, close: shut };
})();
