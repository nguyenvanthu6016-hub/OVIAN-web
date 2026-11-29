import type { ShippingRuleSet } from "@/lib/checkout/shipping";
import { HOUSE_VOUCHER, voucherEnabled } from "@/lib/checkout/voucher";

/**
 * The four things OVIAN promises a shopper, read from the same configuration that charges them.
 *
 * Every surface that states a promise — the bar at the top of the page, the line under a price,
 * the checkout — asks this. The point is that nothing can advertise a deal the checkout will not
 * honour: turn the voucher off and the bar stops mentioning it, change the delivery fee and the
 * product page changes with it.
 */
export interface ShopPromises {
  /** Flat delivery fee charged everywhere, or null when customers pay the zone fee. */
  shipFee: number | null;
  /** Items in the basket that earn free delivery, or null when that offer is off. */
  freeFromItems: number | null;
  /** Percentage off at checkout, or null when the voucher is withdrawn. */
  voucherPercent: number | null;
  voucherMax: number | null;
  voucherMinSubtotal: number | null;
  /** Days to return an order, or null when the shop has not stated one. */
  returnDays: number | null;
  /** The widest honest delivery window across all zones, [min, max] days. */
  deliveryRange: [number, number] | null;
}

export function shopPromises(rules: ShippingRuleSet | null, returnDays?: number | null): ShopPromises {
  const voucher = voucherEnabled() ? HOUSE_VOUCHER : null;
  // A product page does not know where the parcel is going, so it quotes the span of every zone
  // rather than one zone's figure. Derived, so adding a slower zone widens the promise by itself.
  const spans = (rules?.rules ?? []).map((r) => r.deliveryDays).filter((d): d is [number, number] => !!d);
  const deliveryRange: [number, number] | null = spans.length
    ? [Math.min(...spans.map((d) => d[0])), Math.max(...spans.map((d) => d[1]))]
    : null;
  return {
    returnDays: returnDays ?? null,
    deliveryRange,
    shipFee: rules?.promoFee ?? null,
    freeFromItems: rules?.freeFromItems ?? null,
    voucherPercent: voucher ? voucher.value : null,
    voucherMax: voucher?.maxDiscount ?? null,
    voucherMinSubtotal: voucher ? voucher.minSubtotal : null,
  };
}

/** True when there is at least one promise worth taking up a line of the page for. */
export const hasPromises = (p: ShopPromises): boolean =>
  p.shipFee !== null || p.freeFromItems !== null || p.voucherPercent !== null;
