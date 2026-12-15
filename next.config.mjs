/**
 * Sites that may show the public booking pages inside the booking widget
 * (public/embed/booking.js). Every other site is refused by the browser
 * through the CSP `frame-ancestors` directive, which also protects the
 * booking form against clickjacking.
 *
 * Add more sites with BOOKING_EMBED_ALLOWED_ORIGINS (comma or space separated
 * https origins). Next.js reads this value when the app is built.
 */
export const DEFAULT_BOOKING_EMBED_ORIGINS = [
  "https://naiimbsili.com",
  "https://www.naiimbsili.com",
];

/**
 * Builds the `frame-ancestors` source list. Anything that is not a plain
 * https origin (or http://localhost for local testing) is dropped so a typo in
 * the variable can never open the booking pages to every site.
 */
export function buildBookingFrameAncestors(extraOrigins = "") {
  const sources = new Set(["'self'", ...DEFAULT_BOOKING_EMBED_ORIGINS]);
  for (const raw of String(extraOrigins).split(/[\s,]+/)) {
    const value = raw.trim();
    if (!value) continue;
    let url;
    try {
      url = new URL(value);
    } catch {
      continue;
    }
    const isLocal = url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (url.protocol !== "https:" && !isLocal) continue;
    if (url.hostname.includes("*") || url.username || url.password) continue;
    if (url.origin !== value.replace(/\/$/, "")) continue;
    sources.add(url.origin);
  }
  return `frame-ancestors ${[...sources].join(" ")}`;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/book/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: buildBookingFrameAncestors(process.env.BOOKING_EMBED_ALLOWED_ORIGINS),
          },
        ],
      },
      {
        source: "/embed/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
  },
};

export default nextConfig;
