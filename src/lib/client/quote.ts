"use client";

import type { QuoteChange } from "@/lib/checkout/pricing";
import type { QuoteWithOffers } from "@/lib/checkout/quote";
import type { AcceptedUpsell, UpsellOffer } from "@/lib/checkout/upsell-offer";
import type { AcceptedTopup } from "@/lib/checkout/topup-offer";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { t, formatPrice } from "@/lib/i18n/format";
import type { CartLine } from "./stores";

export type QuoteResult = { ok: true; quote: QuoteWithOffers } | { ok: false; error: "unavailable" | "rate-limited" | "validation" | "network" };

export async function fetchQuote(body: {
  lines: CartLine[];
  couponCode: string | null;
  fulfillment: "delivery" | "pickup";
  provinceCode?: string | null;
  upsell?: AcceptedUpsell | null;
  topup?: AcceptedTopup | null;
  batteryDeal?: boolean | null;
  netLamp?: boolean | null;
}, signal?: AbortSignal): Promise<QuoteResult> {
  try {
    const res = await fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        lines: body.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity, seenPrice: l.price })),
        couponCode: body.couponCode || null,
        fulfillment: body.fulfillment,
        provinceCode: body.provinceCode || null,
        upsell: body.upsell ?? null,
        topup: body.topup ?? null,
        batteryDeal: !!body.batteryDeal,
        netLamp: !!body.netLamp,
      }),
    });
    if (res.ok) return { ok: true, quote: ((await res.json()) as { quote: QuoteWithOffers }).quote };
    if (res.status === 503) return { ok: false, error: "unavailable" };
    if (res.status === 429) return { ok: false, error: "rate-limited" };
    return { ok: false, error: "validation" };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    return { ok: false, error: "network" };
  }
}

export function describeChange(c: QuoteChange, locale: Locale, d: Pick<Dictionary, "checkout" | "cart">): string {
  switch (c.kind) {
    case "price": return t(d.checkout.changePrice, { name: c.name, from: formatPrice(c.from, locale), to: formatPrice(c.to, locale) });
    case "removed": return t(d.checkout.changeStock, { name: c.name });
    case "quantity": return t(d.checkout.changeQty, { name: c.name, count: c.to });
    case "coupon":
      if (c.reason === "bulk-active") return t(d.cart.couponBulkActive, { code: c.code });
      return c.reason === "min-subtotal"
        ? t(d.cart.couponMinSubtotal, { code: c.code, amount: formatPrice(c.minSubtotal ?? 0, locale) })
        : t(d.cart.couponInvalid, { code: c.code });
  }
}

/**
 * Asks the server whether this checkout has an offer. A missing or failed offer is not an error
 * worth showing anyone — the card simply does not appear.
 */
export async function fetchUpsellOffer(
  body: { checkoutId: string; locale: Locale; lines: CartLine[] },
  signal?: AbortSignal,
): Promise<UpsellOffer | null> {
  try {
    const res = await fetch("/api/checkout/upsell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        checkoutId: body.checkoutId,
        locale: body.locale,
        lines: body.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      }),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { offer: UpsellOffer | null }).offer;
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    return null;
  }
}
