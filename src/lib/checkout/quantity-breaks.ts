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
 * Agreed with the owner on 2026-12-04 for the 0.3W night light, replacing the flat "two or more at
 * 79.000" of 2026-11-30:
 *
 *   1 cái  →  99.000
 *   2 cái  → 158.000   (giảm 40.000 cho cặp — tức 79.000 mỗi cái)
 *   3 cái  → 247.000   (cái thứ ba trở đi: 89.000, giảm 10%)
 *   4 cái  → 336.000
 *   n cái  → 158.000 + (n−2) × 89.000
 *
 * The second entry is 59.000 because that is what the second unit costs once the agreed 40.000
 * comes off the pair: 99.000 − 40.000. It is not a price shown anywhere; only the line total is.
 */
export const QUANTITY_OFFERS: readonly QuantityOffer[] = [
  { sku: "DEN-ST-LN04", listPrice: 99_000, unitPrices: [99_000, 59_000, 89_000] },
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
  total: number;
  saving: number;
}

/**
 * The offer written out as the shopper reads it — one row per quantity that saves something.
 *
 * Stops at `upTo` because a product page is not a price list: the first few rows show the shape of
 * the deal, and the checkout charges the real figure however many they take.
 */
export function offerTable(sku: string | null | undefined, listPrice: number, upTo = 4): OfferRow[] {
  const rows: OfferRow[] = [];
  for (let q = 2; q <= upTo; q += 1) {
    const total = offerLineTotal(sku, q, listPrice);
    if (total === null) continue;
    rows.push({ quantity: q, total, saving: listPrice * q - total });
  }
  return rows;
}
