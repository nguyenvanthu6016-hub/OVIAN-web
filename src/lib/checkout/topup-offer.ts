import "server-only";
import { signPayload, verifyPayload } from "@/lib/security/signing";
import { TOPUP_TTL_MS, topupLineTotal, topupOffered, topupOrdinaryUnitPrice, topupUnitPrice } from "./topup";

/**
 * Issuing and re-checking the "one more, cheaper" offer at the checkout.
 *
 * The offer is signed for the same reason the cross-sell is: a basket of four priced at the
 * ordinary 300.000 and one priced at 288.000 are told apart only by whether the shopper was
 * shown the offer and took it. That is a fact about the past, which the request itself cannot
 * prove, so the server issues a token when it draws the offer and checks it when it prices.
 */

/** Everything the checkout needs to draw the offer. Prices are for display; the server re-prices. */
export interface TopupOffer {
  variantId: string;
  /** What the extra one costs under the offer. */
  unitPrice: number;
  /** What it would cost by simply raising the quantity — the figure to strike through. */
  ordinaryUnitPrice: number;
  /** What the whole line becomes if taken. */
  lineTotal: number;
  /** What the whole line costs now, before taking it. */
  lineTotalNow: number;
  issuedAt: number;
  signature: string;
}

/** What comes back from the browser when the offer is accepted. */
export interface AcceptedTopup {
  variantId: string;
  issuedAt: number;
  signature: string;
}

const payloadFor = (variantId: string, issuedAt: number) => `topup|${variantId}|${issuedAt}`;

/**
 * Draw the offer for a basket, or null when this line is not the one it is for.
 *
 * `lineTotalNow` is passed in rather than recomputed so the card can never disagree with the
 * quote it sits beside.
 */
export function buildTopupOffer(
  variantId: string,
  sku: string | null | undefined,
  quantity: number,
  listPrice: number,
  lineTotalNow: number,
  now = Date.now(),
): TopupOffer | null {
  if (!topupOffered(sku, quantity, listPrice)) return null;
  const lineTotal = topupLineTotal(sku, quantity + 1, listPrice);
  const unitPrice = topupUnitPrice(sku);
  if (lineTotal === null || unitPrice === null) return null;
  return {
    variantId,
    unitPrice,
    ordinaryUnitPrice: topupOrdinaryUnitPrice(sku, listPrice),
    lineTotal,
    lineTotalNow,
    issuedAt: now,
    signature: signPayload(payloadFor(variantId, now)),
  };
}

/**
 * Re-check an accepted offer. Returns what to price, or null — in which case the basket is priced
 * from the ordinary table rather than refused, so a stale tab never costs a customer their order.
 */
export function verifyTopup(accepted: AcceptedTopup | null | undefined, now = Date.now()): { variantId: string } | null {
  if (!accepted) return null;
  if (!Number.isFinite(accepted.issuedAt)) return null;
  const age = now - accepted.issuedAt;
  if (age < 0 || age > TOPUP_TTL_MS) return null;
  if (!verifyPayload(payloadFor(accepted.variantId, accepted.issuedAt), accepted.signature)) return null;
  return { variantId: accepted.variantId };
}
