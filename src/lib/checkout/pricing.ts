import type { Coupon, FulfillmentMethod, OrderLine, Product, Variant } from "@/lib/commerce/types";
import { quoteShipping, type ShippingQuote, type ShippingRuleSet } from "./shipping";
import { isUpsellEligible, upsellUnitPrice, type UpsellQuantity } from "./upsell";
import { offerLineTotal } from "./quantity-breaks";
import { topupLineTotal } from "./topup";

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

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);

  // Decided with the owner on 2026-11-30: a basket already on a quantity offer does not also
  // take the voucher. One discount at a time, and the checkout says so rather than letting the
  // shopper tap a voucher that quietly does nothing.
  const bulkSavings = lines.reduce((s, l) => s + (l.bulkDiscount ?? 0), 0);
  const bulkActive = bulkSavings > 0;

  let coupon: Quote["coupon"] = null;
  if (input.couponCode) {
    const c = input.coupon;
    if (bulkActive) changes.push({ kind: "coupon", code: input.couponCode, reason: "bulk-active" });
    else if (!c) changes.push({ kind: "coupon", code: input.couponCode, reason: "invalid" });
    else if (subtotal < c.minSubtotal) changes.push({ kind: "coupon", code: c.code, reason: "min-subtotal", minSubtotal: c.minSubtotal });
    else {
      let discount = 0;
      if (c.kind === "percentage") discount = Math.floor((subtotal * c.value) / 100);
      if (c.kind === "fixed") discount = c.value;
      if (c.maxDiscount !== undefined) discount = Math.min(discount, c.maxDiscount);
      discount = Math.min(discount, subtotal);
      coupon = { code: c.code, discount, freeShipping: c.kind === "free_shipping" };
    }
  }
  const discount = coupon?.discount ?? 0;

  let shipping: Quote["shipping"];
  if (input.fulfillment === "pickup") shipping = { status: "pickup", fee: 0 };
  else {
    // The upsell line counts: a shopper who took the second product has two items in the box.
    const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
    shipping = quoteShipping(input.shippingRules, input.provinceCode ?? undefined, subtotal - discount, itemCount);
    if (shipping.status === "ok" && (coupon?.freeShipping || upsell)) shipping = { ...shipping, fee: 0, freeApplied: true };
  }
  const shippingFee = shipping.status === "ok" ? shipping.fee : 0;
  const total = subtotal - discount + shippingFee;
  const orderable = lines.length > 0 && (shipping.status === "ok" || shipping.status === "pickup");

  return { lines, subtotal, coupon, discount, shipping, shippingFee, total, changes, upsell, bulkSavings, topupApplied, orderable };
}
