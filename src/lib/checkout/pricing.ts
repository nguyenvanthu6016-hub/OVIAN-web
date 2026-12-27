import type { Coupon, FulfillmentMethod, OrderLine, Product, Variant } from "@/lib/commerce/types";
import { quoteShipping, type ShippingQuote, type ShippingRuleSet } from "./shipping";
import { isUpsellEligible, upsellUnitPrice, type UpsellQuantity } from "./upsell";
import { offerLineTotal } from "./quantity-breaks";
import { topupLineTotal } from "./topup";
import { BATTERY_DEAL_PACKS, earnsBatteryDeal, isBatteryPackVariant } from "./battery-deal";
import { isDealNet, NET_LAMP, netPairDiscount } from "./net-deal";

export type QuoteChange =
  | { kind: "price"; variantId: string; name: string; from: number; to: number }
  | { kind: "removed"; variantId: string; name: string }
  | { kind: "quantity"; variantId: string; name: string; from: number; to: number }
  | { kind: "coupon"; code: string; reason: "invalid" | "min-subtotal" | "bulk-active"; minSubtotal?: number };

export interface Quote {
  lines: OrderLine[];
  subtotal: number;
  coupon: { code: string; discount: number; freeShipping: boolean } | null;
  discount: number;
  shipping: ShippingQuote | { status: "pickup"; fee: 0 };
  shippingFee: number;
  total: number;
  changes: QuoteChange[];
  /** Set when the upsell offer was accepted and honoured: that line is cheaper and delivery is free. */
  upsell: { variantId: string; quantity: number } | null;
  /** Total taken off by quantity offers, across every line that earned one. */
  bulkSavings: number;
  /** true when the checkout's "one more for 59.000" offer was accepted and honoured. */
  topupApplied: boolean;
  /**
   * The clock's "10 viên pin chỉ 15.000" deal. `offered` when this basket earns it and the packs
   * are in stock; `applied` when the shopper asked for it and it was added. `regularPrice` is
   * what the packs cost at the shelf price, for the strike-through.
   */
  batteryDeal: { offered: boolean; applied: boolean; price: number; regularPrice: number };
  /** "Mua 2 màn giảm 20.000", once per order. Part of `discount`, kept apart so it can be named. */
  netDiscount: number;
  /**
   * The lamp at 89.000 for a basket holding a net; `offered` and `applied` as for the battery deal.
   * `shipsFree` when the lamp is the one more product that earns free delivery.
   */
  netLamp: { offered: boolean; applied: boolean; price: number; regularPrice: number; shipsFree: boolean };
  /** false when the order cannot be placed as-is (empty after changes, or delivery unavailable) */
  orderable: boolean;
}

export interface PricingInput {
  lines: { variantId: string; quantity: number; seenPrice?: number }[];
  variants: Map<string, { product: Product; variant: Variant }>;
  coupon: Coupon | null;
  couponCode?: string | null;
  fulfillment: FulfillmentMethod;
  provinceCode?: string | null;
  shippingRules: ShippingRuleSet;
  /** An upsell offer whose signature the caller has already verified. */
  upsell?: { variantId: string; quantity: UpsellQuantity } | null;
  /** A "one more for 59.000" offer whose signature the caller has already verified. */
  topup?: { variantId: string } | null;
  /**
   * The shopper wants the clock's battery deal. Only a wish: it is honoured when the basket holds
   * a clock and the packs are in `variants` and in stock, and ignored otherwise.
   */
  batteryDeal?: boolean;
  /** The shopper wants the lamp that goes with a net. A wish, like `batteryDeal`. */
  netLamp?: boolean;
}

/** Pure, deterministic pricing — the single source of truth for totals (server-side). */
export function priceCart(input: PricingInput): Quote {
  const changes: QuoteChange[] = [];
  const lines: OrderLine[] = [];
  let topupApplied = false;
  const merged = new Map<string, { quantity: number; seenPrice?: number }>();
  for (const l of input.lines) {
    const prev = merged.get(l.variantId);
    merged.set(l.variantId, { quantity: (prev?.quantity ?? 0) + l.quantity, seenPrice: l.seenPrice ?? prev?.seenPrice });
  }

  for (const [variantId, l] of merged) {
    const hit = input.variants.get(variantId);
    if (!hit || !hit.variant.available) {
      changes.push({ kind: "removed", variantId, name: hit ? hit.product.name.value : variantId });
      continue;
    }
    const { product, variant } = hit;
    let quantity = l.quantity;
    if (variant.inventoryQuantity !== null && quantity > variant.inventoryQuantity) {
      changes.push({ kind: "quantity", variantId, name: product.name.value, from: quantity, to: variant.inventoryQuantity });
      quantity = variant.inventoryQuantity;
    }
    if (l.seenPrice !== undefined && l.seenPrice !== variant.price) {
      changes.push({ kind: "price", variantId, name: product.name.value, from: l.seenPrice, to: variant.price });
    }
    // "Mua 2 giảm 40.000, từ cái thứ 3 mỗi cái 89.000": looked up here from the quantity, never
    // sent by the browser. The unit price stays the shelf price; what the offer takes off is a
    // discount on the line, because the rate is marginal and does not multiply out.
    const unitPrice = variant.price;
    // The accepted checkout offer prices this line ahead of the ordinary table; it is only ever
    // cheaper, and only at the one quantity it was issued for.
    const takenTopup = input.topup?.variantId === variantId ? topupLineTotal(variant.sku, quantity, unitPrice) : null;
    const offerTotal = takenTopup ?? offerLineTotal(variant.sku, quantity, unitPrice);
    if (takenTopup !== null) topupApplied = true;
    const bulkDiscount = offerTotal === null ? 0 : unitPrice * quantity - offerTotal;
    lines.push({
      variantId,
      productId: product.id,
      sku: variant.sku,
      name: product.name.value,
      variantTitle: Object.keys(variant.options).length ? variant.title : "",
      quantity,
      unitPrice,
      ...(variant.compareAtPrice && variant.compareAtPrice > unitPrice ? { compareAtPrice: variant.compareAtPrice } : {}),
      ...(bulkDiscount > 0 ? { bulk: true as const, listUnitPrice: unitPrice, bulkDiscount } : {}),
      lineTotal: offerTotal ?? unitPrice * quantity,
    });
  }

  // The upsell rides alongside the cart rather than inside it, so accepting the offer cannot
  // disturb what the customer already chose, and dropping the offer cannot empty the order.
  let upsell: Quote["upsell"] = null;
  const wanted = input.upsell;
  const hit = wanted ? input.variants.get(wanted.variantId) : undefined;
  if (
    wanted &&
    hit &&
    lines.length > 0 &&
    // Already bought at the normal price in this cart: one line, not two prices for one product.
    !merged.has(wanted.variantId) &&
    isUpsellEligible(hit.variant, wanted.quantity)
  ) {
    const unitPrice = upsellUnitPrice(hit.variant);
    if (unitPrice !== null) {
      lines.push({
        variantId: wanted.variantId,
        productId: hit.product.id,
        sku: hit.variant.sku,
        name: hit.product.name.value,
        variantTitle: Object.keys(hit.variant.options).length ? hit.variant.title : "",
        quantity: wanted.quantity,
        unitPrice,
        ...(hit.variant.compareAtPrice ? { compareAtPrice: hit.variant.compareAtPrice } : {}),
        upsell: true,
        lineTotal: unitPrice * wanted.quantity,
      });
      upsell = { variantId: wanted.variantId, quantity: wanted.quantity };
    }
  }

  // The clock's battery deal. Decided with the owner on 2026-12-18: one per order, however many
  // clocks; not offered to a basket that already buys either pack at the shelf price, for the
  // same reason as the upsell — one line per product, not two prices for it.
  const earnsDeal = lines.some((l) => !l.upsell && earnsBatteryDeal(l.sku));
  const packs = BATTERY_DEAL_PACKS.map((p) => ({ pack: p, hit: input.variants.get(p.variantId) }));
  const packsReady = packs.every(
    ({ pack, hit }) =>
      !!hit &&
      hit.variant.available &&
      hit.variant.sku.trim().toUpperCase() === pack.sku.toUpperCase() &&
      (hit.variant.inventoryQuantity === null || hit.variant.inventoryQuantity >= 1),
  );
  const packAlreadyBought = lines.some((l) => isBatteryPackVariant(l.variantId));
  const batteryDeal: Quote["batteryDeal"] = {
    offered: earnsDeal && packsReady && !packAlreadyBought,
    applied: false,
    price: BATTERY_DEAL_PACKS.reduce((s, p) => s + p.price, 0),
    regularPrice: packsReady ? packs.reduce((s, { hit }) => s + hit!.variant.price, 0) : 0,
  };
  if (batteryDeal.offered && input.batteryDeal) {
    for (const { pack, hit } of packs) {
      const { product, variant } = hit!;
      lines.push({
        variantId: variant.id,
        productId: product.id,
        sku: variant.sku,
        name: product.name.value,
        // Written into the order sheet beside the name, so whoever packs it knows why a 24.000
        // pack went out at 8.000.
        variantTitle: `${variant.title || `${pack.count} viên`}, deal kèm đồng hồ`,
        quantity: 1,
        unitPrice: pack.price,
        ...(variant.price > pack.price ? { compareAtPrice: variant.price } : {}),
        bundle: true,
        lineTotal: pack.price,
      });
    }
    batteryDeal.applied = true;
  }
  // The nets' lamp. One per order, and not for a basket already buying this lamp, for the same
  // reason as the batteries: one line per product, not two prices for it.
  const lampHit = input.variants.get(NET_LAMP.variantId);
  const lampReady =
    !!lampHit &&
    lampHit.variant.available &&
    lampHit.variant.sku.trim().toUpperCase() === NET_LAMP.sku &&
    (lampHit.variant.inventoryQuantity === null || lampHit.variant.inventoryQuantity >= 1) &&
    // Should the shelf price ever drop to the deal price, there is no deal to offer.
    lampHit.variant.price > NET_LAMP.price;
  const netLamp: Quote["netLamp"] = {
    offered:
      lampReady &&
      lines.some((l) => !l.upsell && isDealNet(l.sku)) &&
      !lines.some((l) => l.variantId === NET_LAMP.variantId),
    applied: false,
    price: NET_LAMP.price,
    regularPrice: lampReady ? lampHit!.variant.price : 0,
    shipsFree: false,
  };
  if (netLamp.offered && input.netLamp) {
    const { product, variant } = lampHit!;
    lines.push({
      variantId: variant.id,
      productId: product.id,
      sku: variant.sku,
      name: product.name.value,
      // Beside the name in the order sheet, so the packer knows why it went out at 89.000.
      variantTitle: "deal kèm màn",
      quantity: 1,
      unitPrice: NET_LAMP.price,
      compareAtPrice: variant.price,
      netLamp: true,
      lineTotal: NET_LAMP.price,
    });
    netLamp.applied = true;
  }

  // Already a deal price: the voucher is not earned on these.
  const dealTotal = lines.reduce((s, l) => s + (l.bundle || l.netLamp ? l.lineTotal : 0), 0);

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const couponBase = subtotal - dealTotal;

  // Decided with the owner on 2026-11-30: a basket already on a quantity offer does not also
  // take the voucher. One discount at a time, and the checkout says so rather than letting the
  // shopper tap a voucher that quietly does nothing.
  const bulkSavings = lines.reduce((s, l) => s + (l.bulkDiscount ?? 0), 0);
  // The nets' 20.000 is a quantity offer too. It belongs to the order and not to a line, since the
  // two nets may be different products.
  const netDiscount = netPairDiscount(lines.filter((l) => !l.upsell));
  const bulkActive = bulkSavings > 0 || netDiscount > 0;

  let coupon: Quote["coupon"] = null;
  if (input.couponCode) {
    const c = input.coupon;
    if (bulkActive) changes.push({ kind: "coupon", code: input.couponCode, reason: "bulk-active" });
    else if (!c) changes.push({ kind: "coupon", code: input.couponCode, reason: "invalid" });
    else if (couponBase < c.minSubtotal) changes.push({ kind: "coupon", code: c.code, reason: "min-subtotal", minSubtotal: c.minSubtotal });
    else {
      let discount = 0;
      if (c.kind === "percentage") discount = Math.floor((couponBase * c.value) / 100);
      if (c.kind === "fixed") discount = c.value;
      if (c.maxDiscount !== undefined) discount = Math.min(discount, c.maxDiscount);
      discount = Math.min(discount, couponBase);
      coupon = { code: c.code, discount, freeShipping: c.kind === "free_shipping" };
    }
  }
  const discount = (coupon?.discount ?? 0) + netDiscount;

  let shipping: Quote["shipping"];
  if (input.fulfillment === "pickup") shipping = { status: "pickup", fee: 0 };
  else {
    // The upsell line counts: a shopper who took the second product has two items in the box.
    // So does the lamp that goes with a net. The battery packs do not: the owner decided a clock with the deal still pays delivery.
    const itemCount = lines.reduce((n, l) => n + (l.bundle ? 0 : l.quantity), 0);
    const freeFrom = input.shippingRules.freeFromItems ?? null;
    netLamp.shipsFree = netLamp.offered && !netLamp.applied && freeFrom !== null && itemCount + 1 === freeFrom;
    shipping = quoteShipping(input.shippingRules, input.provinceCode ?? undefined, couponBase - discount, itemCount);
    if (shipping.status === "ok" && (coupon?.freeShipping || upsell)) shipping = { ...shipping, fee: 0, freeApplied: true };
  }
  const shippingFee = shipping.status === "ok" ? shipping.fee : 0;
  const total = subtotal - discount + shippingFee;
  const orderable = lines.length > 0 && (shipping.status === "ok" || shipping.status === "pickup");

  return { lines, subtotal, coupon, discount, shipping, shippingFee, total, changes, upsell, bulkSavings, topupApplied, batteryDeal, netDiscount, netLamp, orderable };
}
