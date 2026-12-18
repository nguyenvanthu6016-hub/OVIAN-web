/**
 * "Mua đồng hồ, thêm 10 viên pin AAA chỉ 15.000" — agreed with the owner on 2026-12-18.
 *
 * The clock ships without batteries (its own description says so), so this answers a question
 * every buyer has. Decided with the owner:
 *  - Sapo has no pack of ten, so the deal is one pack of 6 and one pack of 4, which keeps Sapo's
 *    stock counts right without a new product.
 *  - Offered on the clock's page and again at the checkout.
 *  - One deal per order, however many clocks.
 *  - The batteries do not count towards "miễn ship từ 2 sản phẩm": a clock with the deal still
 *    pays the single-item delivery fee.
 *
 * Shared by the browser (to show the offer and a believable basket total) and the server (to
 * price it). As everywhere else, the browser only says the shopper wants it; the server checks
 * there is a clock in the basket and prices the packs itself.
 */

/** Clocks that earn the deal, by variant SKU as Sapo spells it. */
export const BATTERY_DEAL_FOR_SKUS: readonly string[] = ["dong-ho-01-tr", "dong-ho-01-d"];

/**
 * The packs that make up the ten, by Sapo variant id — the one key the catalogue lookup takes —
 * with the SKU kept beside it as a check: if Sapo ever reuses or renumbers the id, the SKU no
 * longer matches and the deal stands down rather than shipping the wrong thing.
 *
 * The 15.000 is split across the two packs in proportion to their shelf prices (24.000 and
 * 20.000), rounded to the thousand, so the order reads sensibly line by line.
 */
export const BATTERY_DEAL_PACKS: readonly { variantId: string; sku: string; count: number; price: number }[] = [
  { variantId: "234991531", sku: "Pin-3AA-6Vien", count: 6, price: 8_000 },
  { variantId: "234991532", sku: "Pin-3AA-4Vien", count: 4, price: 7_000 },
];

/** What the deal costs the shopper, all packs together. */
export const BATTERY_DEAL_PRICE = BATTERY_DEAL_PACKS.reduce((s, p) => s + p.price, 0);

/** How many batteries the deal adds. */
export const BATTERY_DEAL_COUNT = BATTERY_DEAL_PACKS.reduce((s, p) => s + p.count, 0);

const norm = (s: string) => s.trim().toUpperCase();

/** Does this SKU earn the deal? */
export function earnsBatteryDeal(sku: string | null | undefined): boolean {
  if (!sku) return false;
  const want = norm(sku);
  return BATTERY_DEAL_FOR_SKUS.some((s) => norm(s) === want);
}

/** Does a basket earn the deal? Any line with a qualifying clock is enough. */
export function basketEarnsBatteryDeal(lines: readonly { sku?: string | null; quantity: number }[]): boolean {
  return lines.some((l) => l.quantity > 0 && earnsBatteryDeal(l.sku));
}

export const isBatteryPackVariant = (variantId: string): boolean => BATTERY_DEAL_PACKS.some((p) => p.variantId === variantId);
