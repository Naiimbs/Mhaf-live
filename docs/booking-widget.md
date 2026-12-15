# Booking widget for websites

The booking widget lets visitors of another website book a slot on a host's
public booking page (`/book/[hostId]/[eventSlug]`) without leaving that site.
It reuses the existing booking flow: the same slot checks, conflict handling,
confirmation email and reminders. No new API was added.

## Add it to a website

1. In the dashboard, copy the public booking link of an event type. It looks
   like `https://meet.naiimbsili.com/book/<hostId>/<eventSlug>`.
2. Paste this before `</body>` on the website:

```html
<script src="https://meet.naiimbsili.com/embed/booking.js"
        data-host="<hostId>" data-event="<eventSlug>" defer></script>
```

This shows a floating "Book a call" button (bottom right) that opens the
booking page in a dialog.

| Attribute | Values | Default |
|---|---|---|
| `data-mode` | `button` (floating button + dialog) or `inline` | `button` |
| `data-target` | CSS selector of the element for the inline widget | after the script |
| `data-label` | Button text | "Réserver un appel" / "Book a call" |
| `data-lang` | `fr` or `en` | the page's `lang` |
| `data-position` | `bottom-right` or `bottom-left` | `bottom-right` |
| `data-color` | `#rgb` or `#rrggbb` | `#2563eb` |
| `data-offset` | Distance from the bottom edge, px | `24` |
| `data-hide-button` | `true` to open it only from your own buttons | `false` |

Any element with `data-mhaf-booking-open` opens the dialog, and
`window.MhafBooking.open()` / `.close()` do the same from code. After a
booking the page receives a `mhaf-booking:booked` DOM event (no personal data).

## Which websites may show it

Browsers only show the booking pages inside a frame on the sites listed in the
`Content-Security-Policy: frame-ancestors` header of `/book/*`
(`next.config.mjs`): the app itself, `https://naiimbsili.com` and
`https://www.naiimbsili.com`. Add more with `BOOKING_EMBED_ALLOWED_ORIGINS`
(comma separated https origins) **at build time**. Wildcards, paths and plain
http (except localhost) are ignored.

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
