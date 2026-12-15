# Booking widget for websites

The booking widget lets visitors of another website book a slot on a host's
public booking page (`/book/[hostId]/[eventSlug]`) without leaving that site.
It reuses the existing booking flow: the same slot checks, conflict handling,
confirmation email and reminders. No new API was added.

## Add it to a website

Every host gets the code from **Dashboard → Website widget** (`/dashboard/widget`):
pick the event, floating button or inline, language, position, color and the
button text per language, check the live preview, then **Copy code** and paste
it before `</body>` on any https website. Minimal form:

```html
<script src="https://meet.naiimbsili.com/embed/booking.js"
        data-host="<hostId>" data-event="<eventSlug>" defer></script>
```

| Attribute | Values | Default |
|---|---|---|
| `data-mode` | `button` (floating button + dialog) or `inline` | `button` |
| `data-target` | `#id` of the element for the inline widget | after the script |
| `data-lang` | `auto`, `fr`, `ar` or `en` | `auto` |
| `data-label` / `data-label-fr` / `-ar` / `-en` | Button text | "Réserver un appel" / "احجز موعدًا" / "Book a call" |
| `data-position` | `bottom-right` or `bottom-left` | `bottom-right` |
| `data-color` | `#rgb` or `#rrggbb` | `#2563eb` |
| `data-offset` | Distance from the bottom edge, px | `24` |
| `data-hide-button` | `true` to open it only from your own buttons | `false` |

Any element with `data-mhaf-booking-open` opens the dialog, and
`window.MhafBooking.open()` / `.close()` do the same from code. After a
booking the page receives a `mhaf-booking:booked` DOM event (no personal data).

## Language

With `data-lang="auto"` the widget reads the website's `<html lang>` (fr, ar,
en; anything else falls back to the browser language, then English) and
watches it: when the site's language switcher changes `lang`, the button text
and the open booking page switch too, without reloading. The booking and
confirmation pages exist in French, Arabic (right to left) and English.
Emails are sent in French or English; Arabic visitors get French emails.

## Which websites may show it

Each host lists their websites in **Dashboard → Website widget → My websites**
(add, edit, remove). The free plan allows **2 websites**; the Pro plan (20) is
not sold yet: `User.plan` is `"free"` unless set to `"pro"` in the data, and the
dashboard shows a "See plans" card at the limit. `naiimbsili.com` and
`www.naiimbsili.com` count as one website.

How it is enforced: the browser only lets https sites frame `/book/*`
(`frame-ancestors 'self' https: http://localhost:* http://127.0.0.1:*`). When the
booking page is loaded as an iframe (`Sec-Fetch-Dest: iframe`), the server reads
the `Referer` (the embedding site's origin, sent by the widget's
`referrerpolicy`) and shows the form only for listed sites within the plan.
Any other site gets a "Book on mhaf meet" link that opens the booking page in a
new tab, so no visitor loses the booking. Direct visits are never affected.
This is a plan limit, not a security boundary.

The dashboard also shows, per website, when the widget was last really shown
there ("Installed, last seen …" or "Not detected yet"), and the websites that
tried to show it without being listed, with a one-click "Allow".

## Reminders

Attendees get reminder emails 1 day, 15 minutes and 5 minutes before the
meeting. The day-before reminder is skipped for bookings made less than a day
ahead, and it is sent within one hour of its target time so a short outage does
not lose it. Rescheduling resets all reminders. Emails go through the existing
`mhaf-live-reminders` scheduler container and SMTP settings.

## Privacy and security

- The widget only takes slugs that match `[A-Za-z0-9_-]`; anything else stops it.
- Messages from the frame are accepted only from the meet origin and from the
  widget's own frame. The frame only sends `ready`, `resize` (height) and
  `booked`; it never sends the booking UID, name or email to the parent page.
- Inside the widget, "Enter room" opens a new tab instead of the small frame.
