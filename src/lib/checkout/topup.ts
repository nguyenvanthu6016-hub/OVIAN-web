import { offerLineTotal } from "./quantity-breaks";

/**
 * "Ưu đãi cho cái thứ 4" — offered at the checkout to a basket that already holds three of one
 * product, and only there.
 *
 * It is deliberately not part of the quantity table in ./quantity-breaks. A shopper who picks
 * four on the product page pays the ordinary 300.000; this is a nudge shown to someone who has
 * stopped at three, which is the moment the owner wants to act on. Keeping it out of the table is
 * what makes those two prices differ.
 *
 * Nothing here is decided by the browser. The checkout says only that it accepted the offer; the
 * server re-checks the basket, the price and the signature, and prices the line itself.
 */

/**
 * The products the offer is for, and what the extra one costs for each. Keyed by SKU like the
 * quantity table it rides on, which must also list the product — without it there is no ordinary
 * price to beat, and the offer stands down.
 */
export const TOPUP_OFFERS: readonly { sku: string; unitPrice: number }[] = [
  // 0.3W night light, agreed 2026-12-05.
  { sku: "DEN-ST-LN04", unitPrice: 59_000 },
  // 0.6W motion-sensor light, agreed 2026-12-14: 109.000 against the ordinary 119.000.
  { sku: "den-chuyen-dong-0.6w-02", unitPrice: 109_000 },
  // Mini plug-in night light, agreed 2026-12-15: 79.000 against the ordinary 89.000.
  { sku: "DEN-ST-LN02", unitPrice: 79_000 },
];

/** Offered only to a basket holding exactly this many of it. */
export const TOPUP_AT_QUANTITY = 3;

/** An offer the customer did not act on quickly is not honoured — prices move. */
export const TOPUP_TTL_MS = 6 * 3600_000;

/** What the extra one costs under the offer for this SKU, or null when it has none. */
export function topupUnitPrice(sku: string | null | undefined): number | null {
  if (!sku) return null;
  const want = sku.trim().toUpperCase();
  return TOPUP_OFFERS.find((o) => o.sku.toUpperCase() === want)?.unitPrice ?? null;
}

const isTopupSku = (sku: string | null | undefined): boolean => topupUnitPrice(sku) !== null;

/**
 * Is this line the basket the offer is for? True only at exactly the offered quantity: a basket
 * of four has either taken the offer already or chosen four outright, and neither is offered it
 * again.
 */
export function topupOffered(sku: string | null | undefined, quantity: number, listPrice: number): boolean {
  if (!isTopupSku(sku) || quantity !== TOPUP_AT_QUANTITY) return false;
  // Rides on the quantity table, so a price change in Sapo stands this down with everything else.
  return offerLineTotal(sku, quantity, listPrice) !== null;
}

/**
 * What the line costs once the offer is taken, or null when it does not apply.
 *
 * Honoured at exactly one quantity — the offered basket plus the one extra. Change the quantity
 * afterwards and the ordinary table takes over, so there is no way to carry a 59.000 unit into a
 * basket of ten.
 */
export function topupLineTotal(sku: string | null | undefined, quantity: number, listPrice: number): number | null {
  const unit = topupUnitPrice(sku);
  if (unit === null || quantity !== TOPUP_AT_QUANTITY + 1) return null;
  const base = offerLineTotal(sku, TOPUP_AT_QUANTITY, listPrice);
  if (base === null) return null;
  const total = base + unit;
  // Never dearer than simply buying that many: the offer can only ever be the better deal.
  const ordinary = offerLineTotal(sku, quantity, listPrice) ?? listPrice * quantity;
  return total < ordinary ? total : null;
}

/**
 * What one more would cost without the offer — the honest figure to strike through.
 *
 * Not the shelf price: a shopper who simply raised the quantity to four would pay the table's
 * fourth-unit price (71.000 for the night light, 119.000 for the motion light), so the shelf
 * price would advertise a saving nobody could otherwise have missed out on.
 */
export function topupOrdinaryUnitPrice(sku: string | null | undefined, listPrice: number): number {
  const three = offerLineTotal(sku, TOPUP_AT_QUANTITY, listPrice);
  const four = offerLineTotal(sku, TOPUP_AT_QUANTITY + 1, listPrice);
  if (three === null || four === null) return listPrice;
  return four - three;
}
