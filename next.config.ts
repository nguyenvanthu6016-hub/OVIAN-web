import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Meta Pixel hosts, added only when NEXT_PUBLIC_FACEBOOK_PIXEL_ID is set at build time.
 * Without them the browser blocks the pixel outright, which is the usual reason a pixel
 * installed on a site with a strict policy never reports anything.
 */
const pixelOn = !!process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID?.trim();
const fbScript = pixelOn ? " https://connect.facebook.net" : "";
const fbConnect = pixelOn ? " https://www.facebook.com https://connect.facebook.net" : "";
const fbImg = pixelOn ? " https://www.facebook.com" : "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${fbScript}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://cdn.sanity.io https://*.dktcdn.net https://*.mysapo.net${fbImg}`,
  "font-src 'self'",
  `connect-src 'self'${fbConnect}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  experimental: {
    /**
     * Ship the stylesheet inside the HTML instead of as a separate <link>.
     *
     * The browser cannot paint anything until the stylesheet arrives, and on a phone that is a
     * whole extra round trip after the HTML has already landed — measured at roughly 300 ms on
     * ordinary 4G. Next recommends this exactly for a shop like this one: Tailwind, a 10 KB
     * stylesheet, and visitors who arrive once from an advert rather than returning daily.
     *
     * The cost is that the 10 KB is no longer cached on its own and rides with every page.
     */
    inlineCss: true,
  },
  /**
   * The transcribed marketplace reviews are read from disk at runtime, and standalone output only
   * ships files it can see being imported. Without this the folder is missing on Hostinger and
   * every product page quietly loses its reviews.
   */
  outputFileTracingIncludes: {
    "/[locale]/products/[handle]": ["./content/reviews/**"],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    /**
     * Fewer widths than Next's default eight. Shop photos are 1024 px wide and are never enlarged,
     * so 1080, 1200, 1920, 2048 and 3840 all gave the same file, compressed again for each one
     * while a customer waited. 1320 covers every 3x phone; 1920 serves the few larger originals.
     */
    deviceSizes: [640, 828, 1320, 1920],
    minimumCacheTTL: 2_592_000,
    remotePatterns: [
      { protocol: "https", hostname: "cdn.sanity.io" },
      { protocol: "https", hostname: "**.dktcdn.net" },
      { protocol: "https", hostname: "**.mysapo.net" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
