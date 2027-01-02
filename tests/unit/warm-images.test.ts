import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryProducts = vi.fn();
let mode = "live";
vi.mock("@/lib/commerce", () => ({ commerceMode: () => mode, getCommerce: () => ({ queryProducts }) }));

import { WARM_WIDTHS, warmImages, warmImagesEnabled } from "@/lib/images/warm";

const photo = (n: number) => `https://bizweb.dktcdn.net/p${n}.jpg?v=${n}`;
let calls: string[];
let imageOk: boolean;
let loopbackOk: boolean;

beforeEach(() => {
  calls = []; imageOk = true; loopbackOk = true; mode = "live";
  vi.stubEnv("PORT", "4321");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example");
  queryProducts.mockResolvedValue({ items: [{ images: [{ url: photo(1) }, { url: photo(9) }] }, { images: [] }, { images: [{ url: photo(2) }] }, { images: [{ url: photo(1) }] }] });
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    if (url.endsWith("/api/health")) {
      if (url.startsWith("http://127") && !loopbackOk) throw new Error("refused");
      return Response.json({ ok: true });
    }
    return new Response("x", { status: imageOk ? 200 : 500 });
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("preparing product photos after a start", () => {
  it("asks only for widths the image route accepts", () => {
    // Read as text, never imported: Hostinger rewrites next.config.ts while it builds, and the build
    // type-checks the tests too, so importing it here stops the whole site from being deployed.
    const accepted = /^\s*deviceSizes: \[([\d, ]+)\]/m.exec(readFileSync("next.config.ts", "utf8"))?.[1]?.split(",").map(Number);
    for (const w of WARM_WIDTHS) expect(accepted).toContain(w);
  });

  it("prepares each main photo once per width, through its own port", async () => {
    expect(await warmImages(0)).toBe(2 * WARM_WIDTHS.length);
    const images = calls.filter((u) => u.includes("/_next/image"));
    expect(images[0]).toBe(`http://127.0.0.1:4321/_next/image?url=${encodeURIComponent(photo(1))}&w=1320&q=75`);
    expect(new Set(images).size).toBe(images.length);
    expect(images.join()).not.toContain("p9.jpg");
  });

  it("uses the public address when the server has no port of its own", async () => {
    loopbackOk = false;
    await warmImages(0);
    expect(calls.at(-1)).toMatch(/^https:\/\/shop\.example\/_next\/image/);
  });

  it("stops early when photos keep failing", async () => {
    imageOk = false;
    expect(await warmImages(0)).toBe(0);
    expect(calls.filter((u) => u.includes("/_next/image"))).toHaveLength(5);
  });

  it("stays off for sample data and when switched off", () => {
    expect(warmImagesEnabled()).toBe(true);
    vi.stubEnv("WARM_IMAGES", "false");
    expect(warmImagesEnabled()).toBe(false);
    vi.unstubAllEnvs();
    mode = "mock";
    expect(warmImagesEnabled()).toBe(false);
  });
});
