/**
 * Any https website may show the public booking pages inside the booking
 * widget (public/embed/booking.js), like Calendly (decision by Naiim,
 * 2026-12-15). Plain http sites are refused: they would expose the visitor's
 * booking details on an unencrypted page. localhost stays allowed for tests.
 * The booking pages need no login and do no host action, so framing them does
 * not put an account at risk.
 */
export const BOOKING_FRAME_ANCESTORS =
  "frame-ancestors 'self' https: http://localhost:* http://127.0.0.1:*";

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
            value: BOOKING_FRAME_ANCESTORS,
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
