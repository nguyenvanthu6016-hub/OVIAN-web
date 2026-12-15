/**
 * Giá theo số lượng: mua càng nhiều, mỗi cái thêm vào càng rẻ.
 *
 * Keyed by SKU, because that is the identifier the owner reads in Sapo and the one that survives a
 * product being renamed or re-aliased. The price is never taken from the browser: the cart sends
 * quantities, and `priceCart` looks the rate up here and recomputes.
 *
 * The rate is *marginal* — each unit is priced by its position in the basket, not by one flat rate
 * for the whole line. That is what lets "mua 2 giảm 40.000" keep its value when a third is added
 * instead of being traded away for a smaller per-unit discount.
 */
export interface QuantityOffer {
  /** The variant SKU exactly as Sapo spells it. */
  sku: string;
  /**
   * The shop price this offer was agreed against. If Sapo no longer says this, the offer stands
   * down entirely rather than charging a figure nobody agreed to. Changing the price in Sapo
   * therefore turns the promotion off, visibly, instead of quietly mispricing it.
   */
  listPrice: number;
  /**
   * What each unit costs by its position in the basket. The last entry repeats for every further
   * unit, so a three-entry table prices a basket of any size.
   */
  unitPrices: readonly number[];
}

/**
 * Agreed with the owner on 2026-12-05 for the 0.3W night light, replacing the 2026-12-04 table:
 *
 *   1 cái  →  99.000
 *   2 cái  → 158.000   (giảm 40.000 — 79.000 mỗi cái)
 *   3 cái  → 229.000   (tiết kiệm 68.000 — khoảng 76.333 mỗi cái)
 *   4 cái  → 300.000
 *   n cái  → 158.000 + (n−2) × 71.000
 *
 * The second entry is 59.000 because that is what the second unit costs once the agreed 40.000
 * comes off the pair: 99.000 − 40.000. Neither it nor the 71.000 is a price shown anywhere; only
 * line totals are. A fourth bought outright costs the ordinary 71.000 — the cheaper fourth is a
 * checkout offer, and lives in ./topup.
 */
export const QUANTITY_OFFERS: readonly QuantityOffer[] = [
  { sku: "DEN-ST-LN04", listPrice: 99_000, unitPrices: [99_000, 59_000, 71_000] },
  /**
   * Agreed with the owner on 2026-12-14 for the 0.6W motion-sensor light (40/60lm):
   *
   *   1 cái  → 140.000
   *   2 cái  → 258.000   (129.000 mỗi cái)
   *   3 cái  → 357.000   (119.000 mỗi cái)
   *   n cái  → 119.000 × n from three on
   *
   * The owner stated per-unit prices for each basket size; the entries are the marginal costs
   * that reproduce them: 258.000 − 140.000 = 118.000 for the second, 357.000 − 258.000 = 99.000
   * for the third, then 119.000 for every further one so the per-unit price holds at 119.000.
   * The cheaper fourth (109.000) is a checkout offer and lives in ./topup.
   */
  { sku: "den-chuyen-dong-0.6w-02", listPrice: 140_000, unitPrices: [140_000, 118_000, 99_000, 119_000] },
  /**
   * Agreed with the owner on 2026-12-15 for the mini plug-in light-sensor night light (0.6W):
   *
   *   1 cái  → 112.000 (the Sapo price)
   *   2 cái  → 198.000   (99.000 mỗi cái)
   *   3 cái  → 267.000   (89.000 mỗi cái)
   *   n cái  →  89.000 × n from three on
   *
   * Marginal entries as for the motion light: 198.000 − 112.000 = 86.000, 267.000 − 198.000 =
   * 69.000, then 89.000 so the per-unit price holds. The 79.000 fourth is a checkout offer in
   * ./topup.
   */
  { sku: "DEN-ST-LN02", listPrice: 112_000, unitPrices: [112_000, 86_000, 69_000, 89_000] },
];

/** The offer attached to a SKU, whatever the basket holds — for telling a shopper it exists. */
export function offerForSku(sku: string | null | undefined): QuantityOffer | null {
  if (!sku) return null;
  const want = sku.trim().toUpperCase();
  return QUANTITY_OFFERS.find((o) => o.sku.toUpperCase() === want) ?? null;
}

/**
 * What the whole line costs at this quantity, or null when no offer applies and the shop's own
 * price stands.
 *
 * Null, never a higher number: if the owner drops the list price, or the offer would work out
 * dearer than simply paying the shelf price, the offer stops applying rather than charging a
 * customer more for buying more.
 */
export function offerLineTotal(sku: string | null | undefined, quantity: number, listPrice: number): number | null {
  const offer = offerForSku(sku);
  if (!offer || quantity < 1) return null;
  if (listPrice !== offer.listPrice) return null;
  const last = offer.unitPrices.length - 1;
  let total = 0;
  for (let i = 0; i < quantity; i += 1) total += offer.unitPrices[Math.min(i, last)]!;
  return total < listPrice * quantity ? total : null;
}

/** What this quantity saves against paying the shelf price for each; 0 when no offer applies. */
export function offerDiscount(sku: string | null | undefined, quantity: number, listPrice: number): number {
  const total = offerLineTotal(sku, quantity, listPrice);
  return total === null ? 0 : listPrice * quantity - total;
}

export interface OfferRow {
  quantity: number;
  /** What the products cost at this quantity, delivery excluded. */
  total: number;
  /** Against paying the shelf price for each; 0 on the row that earns nothing. */
  saving: number;
}

/**
 * The offer written out as a ladder the shopper can compare, starting at one.
 *
 * The first row earns nothing and is there precisely so the others have something to be cheaper
 * than. Empty for a product with no offer, so a page can ask without checking first.
 *
 * Stops at `upTo` because a product page is not a price list: a few rungs show the shape of the
 * deal, and the checkout charges the real figure however many they take.
 */
export function offerTable(sku: string | null | undefined, listPrice: number, upTo = 3): OfferRow[] {
  if (!offerForSku(sku)) return [];
  const rows: OfferRow[] = [];
  for (let q = 1; q <= upTo; q += 1) {
    const total = offerLineTotal(sku, q, listPrice) ?? listPrice * q;
    rows.push({ quantity: q, total, saving: listPrice * q - total });
  }
  // Nothing to compare: the offer has stood down, so the page should show no ladder at all.
  return rows.some((r) => r.saving > 0) ? rows : [];
}
