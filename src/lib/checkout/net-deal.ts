import type { OfferRow } from "./quantity-breaks";

/**
 * The mosquito-net promotion, agreed with the owner on 2026-12-27:
 *
 *  - Four Tyn52 nets take part — C1B, C3B, Q1B, Q3B — in any size and colour. The dearer Tyn62
 *    net, whose SKUs also begin with "Q3B", does not.
 *  - From two nets the order is 20.000 cheaper: once per order, whether it holds two or five, and
 *    the two may be different sizes, colours or models.
 *  - A basket holding one of them is offered one light-sensor lamp at the checkout for 89.000. The
 *    lamp counts as a product, so one net plus the lamp ships free ("miễn ship từ 2 sản phẩm").
 *
 * Shared by the browser (to show the offer) and the server (to price it). The browser only ever
 * says the shopper wants the lamp; the server checks the basket and sets both amounts itself.
 */

/** Nets in the order before the discount applies. */
export const NET_PAIR_MIN = 2;
/** What it takes off, once per order. */
export const NET_PAIR_DISCOUNT = 20_000;
/** Recorded against the order where a voucher code would go, so staff can see why it is cheaper. */
export const NET_PAIR_CODE = "MUA2MAN";

/** Sapo's id for the lamp, with the SKU beside it as a check should the id ever be reused. */
export const NET_LAMP = { variantId: "216296538", sku: "DEN-ST-LN02", price: 89_000 } as const;

/**
 * Model, then the M that starts the size: C1BM2B, Q3BM8TR. Requiring the M straight after the
 * model is what leaves out "Q3B-Tyn62-m6".
 */
const NET_SKU = /^(C1B|C3B|Q1B|Q3B)M\d/;
/** One C3B variant is spelled this way in Sapo. */
const NET_SKU_AS_TYPED: readonly string[] = ["CB3M6T"];

const norm = (sku: string) => sku.trim().toUpperCase();

/** Is this SKU one of the nets in the promotion? */
export function isDealNet(sku: string | null | undefined): boolean {
  if (!sku) return false;
  const s = norm(sku);
  return NET_SKU.test(s) || NET_SKU_AS_TYPED.includes(s);
}

/** What the nets in this basket take off the order: 20.000 from two of them, otherwise nothing. */
export function netPairDiscount(lines: readonly { sku?: string | null; quantity: number }[]): number {
  const nets = lines.reduce((n, l) => n + (isDealNet(l.sku) ? l.quantity : 0), 0);
  return nets >= NET_PAIR_MIN ? NET_PAIR_DISCOUNT : 0;
}

/** The promotion as a ladder for the product page; empty for a product that is not in it. */
export function netOfferTable(sku: string | null | undefined, price: number): OfferRow[] {
  if (!isDealNet(sku)) return [];
  return Array.from({ length: NET_PAIR_MIN }, (_, i) => {
    const quantity = i + 1;
    const saving = netPairDiscount([{ sku, quantity }]);
    return { quantity, total: price * quantity - saving, saving };
  });
}
