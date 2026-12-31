import "server-only";
import { commerceMode, getCommerce } from "@/lib/commerce";
import { siteUrl } from "@/lib/seo";

/**
 * Prepares each product's main photo before a customer asks for it.
 *
 * The first request for a photo at a given width makes the server download and compress it, which
 * takes 0.7 to 1.5 s; every later one is served from disk in 0.2 s. A deploy empties that store, so
 * without this the first visitor to each product after every deploy, often one an advert paid for,
 * is the one who waits.
 *
 * One photo at a time with a pause between, so real visitors keep the processor. Photos already
 * prepared cost next to nothing, which is why it is safe to go round again for new products.
 */

/** Main photo on 3x phones, then on 2x phones, then product cards. All are in deviceSizes. */
export const WARM_WIDTHS = [1320, 828, 640];

const FIRST_AFTER_MS = 5_000;
const EVERY_MS = 60 * 60_000;
const PAUSE_MS = 250;
const TIMEOUT_MS = 20_000;
/** Something is wrong beyond one bad photo; try again next round rather than keep knocking. */
const GIVE_UP_AFTER = 5;

/** WARM_IMAGES=false turns it off. */
export function warmImagesEnabled(): boolean {
  return commerceMode() === "live" && process.env.WARM_IMAGES?.trim() !== "false";
}

const get = (url: string) => fetch(url, { cache: "no-store", headers: { Accept: "image/avif,image/webp,*/*" }, signal: AbortSignal.timeout(TIMEOUT_MS) });

/** This server's own address: directly when it listens on a port, else the public one. */
async function ownAddress(): Promise<string | null> {
  const port = process.env.PORT ?? "";
  const candidates = [/^\d+$/.test(port) ? `http://127.0.0.1:${port}` : "", siteUrl()].filter((u) => /^https?:\/\//.test(u));
  for (const base of candidates) {
    const ok = await get(`${base}/api/health`).then(async (r) => r.ok && ((await r.json()) as { ok?: boolean }).ok === true).catch(() => false);
    if (ok) return base;
  }
  return null;
}

/** One round. Returns how many photos are ready. */
export async function warmImages(pauseMs = PAUSE_MS): Promise<number> {
  const base = await ownAddress();
  if (!base) return 0;
  const { items } = await getCommerce().queryProducts({ locale: "vi", pageSize: 1000 });
  const photos = [...new Set(items.map((p) => p.images[0]?.url).filter((u): u is string => !!u && !u.endsWith(".svg")))];
  let ready = 0;
  let failed = 0;
  // By width first, so the size most phones need is ready for every product soonest.
  for (const width of WARM_WIDTHS) {
    for (const photo of photos) {
      const ok = await get(`${base}/_next/image?url=${encodeURIComponent(photo)}&w=${width}&q=75`)
        .then(async (r) => { await r.arrayBuffer(); return r.ok; })
        .catch(() => false);
      if (ok) { ready++; failed = 0; }
      else if (++failed >= GIVE_UP_AFTER) return ready;
      await new Promise((r) => setTimeout(r, pauseMs));
    }
  }
  return ready;
}

let running = false;

async function round(): Promise<void> {
  if (running) return;
  running = true;
  try {
    await warmImages();
  } catch {
    // Only a head start: a photo that was not prepared is prepared when someone opens it.
  } finally {
    running = false;
  }
}

export function startImageWarming(): void {
  if (!warmImagesEnabled()) return;
  setTimeout(() => {
    void round();
    setInterval(round, EVERY_MS).unref();
  }, FIRST_AFTER_MS).unref();
}
