import "server-only";
import { getCommerce } from "@/lib/commerce";
import { getContent } from "@/lib/cms";
import { priceCart, type Quote } from "./pricing";
import { buildTopupOffer, verifyTopup, type AcceptedTopup, type TopupOffer } from "./topup-offer";
import { verifyUpsell, type AcceptedUpsell } from "./upsell-offer";
import { findHouseVoucher } from "./voucher";
import { BATTERY_DEAL_PACKS, earnsBatteryDeal } from "./battery-deal";

export interface QuoteInput {
  lines: { variantId: string; quantity: number; seenPrice?: number }[];
  couponCode?: string | null;
  fulfillment: "delivery" | "pickup";
  provinceCode?: string | null;
  /** Straight from the browser — the signature is checked here, never trusted. */
  upsell?: AcceptedUpsell | null;
  /** Likewise: the "one more for 59.000" offer the checkout says it accepted. */
  topup?: AcceptedTopup | null;
  /** The shopper wants the clock's battery deal; honoured only if the basket earns it. */
  batteryDeal?: boolean | null;
}

/** A quote, plus the checkout offer this basket has earned but not yet taken. */
export interface QuoteWithOffers extends Quote {
  topupOffer: TopupOffer | null;
}

/** Authoritative server-side quote: fresh stock & prices, verified coupon, configured shipping. */
export async function buildQuote(req: QuoteInput): Promise<QuoteWithOffers> {
  const commerce = getCommerce();
  const upsell = verifyUpsell(req.upsell);
  const topup = verifyTopup(req.topup);
  // One lookup covers the cart and the upsell, so the offer is priced from live data like any line.
  const variantIds = [...new Set([...req.lines.map((l) => l.variantId), ...(upsell ? [upsell.variantId] : [])])];
  const [variants, coupon, shippingRules] = await Promise.all([
    commerce.getVariantsFresh(variantIds),
    // OVIAN's own voucher is resolved here, not in Sapo: the checkout offers it before the
    // shopper has heard of it, so the site has to know its terms. Anything else is Sapo's.
    req.couponCode ? (findHouseVoucher(req.couponCode) ?? commerce.findCoupon(req.couponCode)) : Promise.resolve(null),
    getContent().shippingRules(),
  ]);
  // The battery packs are read only for a basket holding a clock: each variant is its own Sapo
  // request, and every other basket would pay for them for nothing. A failure here costs the
  // shopper the deal, never the checkout.
  const hasClock = req.lines.some((l) => earnsBatteryDeal(variants.get(l.variantId)?.variant.sku));
  if (hasClock) {
    const packIds = BATTERY_DEAL_PACKS.map((p) => p.variantId).filter((id) => !variants.has(id));
    if (packIds.length) {
      const packs = await commerce.getVariantsFresh(packIds).catch(() => new Map<string, never>());
      for (const [id, hit] of packs) variants.set(id, hit);
    }
  }
  const quote = priceCart({
    lines: req.lines,
    variants,
    coupon,
    couponCode: req.couponCode,
    fulfillment: req.fulfillment,
    provinceCode: req.provinceCode,
    shippingRules,
    upsell,
    topup,
    batteryDeal: !!req.batteryDeal,
  });

  // Drawn from the priced lines, so the card can never quote a basket the quote disagrees with.
  // Signed here because eligibility is a fact about the basket *before* the extra one was added,
  // which the next request can no longer show on its own.
  let topupOffer: TopupOffer | null = null;
  if (!topup) {
    for (const l of quote.lines) {
      if (l.upsell || l.bundle) continue;
      const hit = variants.get(l.variantId);
      if (!hit) continue;
      topupOffer = buildTopupOffer(l.variantId, l.sku, l.quantity, hit.variant.price, l.lineTotal);
      if (topupOffer) break;
    }
  }
  return { ...quote, topupOffer };
}
