/**
 * "Mua từ 2 cái, mỗi cái còn 79.000" — a cheaper unit price once a shopper takes enough of one
 * product. Keyed by SKU, because that is the identifier the owner reads in Sapo and the one that
 * survives a product being renamed or re-aliased.
 *
 * The price is never taken from the browser: the cart sends quantities, and `priceCart` looks the
 * rate up here and recomputes. Adding a product to the offer is one line in the table below;
 * ending the offer is deleting that line.
 */
export interface QuantityBreak {
  /** The variant SKU exactly as Sapo spells it. */
  sku: string;
  /** From this many of that one product in the basket. */
  minQuantity: number;
  /** What each one costs once the basket reaches minQuantity. */
  unitPrice: number;
}

/**
 * Agreed with the owner on 2026-11-30: the 0.3W night light, two or more at 79.000 each
 * (its own price being 99.000). Runs until the owner asks for it to stop.
 */
export const QUANTITY_BREAKS: readonly QuantityBreak[] = [
  { sku: "DEN-ST-LN04", minQuantity: 2, unitPrice: 79_000 },
];

/** The offer attached to a SKU, whatever the basket holds — for telling a shopper it exists. */
export function breakForSku(sku: string | null | undefined): QuantityBreak | null {
  if (!sku) return null;
  const want = sku.trim().toUpperCase();
  return QUANTITY_BREAKS.find((b) => b.sku.toUpperCase() === want) ?? null;
}

/**
 * What one costs at this quantity: the offer price once the basket is big enough, otherwise null.
 *
 * Never more than the shop's own price. If the owner later drops the list price below the offer,
 * the offer quietly stops applying rather than charging a customer more for buying more.
 */
export function bulkUnitPrice(sku: string | null | undefined, quantity: number, listPrice: number): number | null {
  const offer = breakForSku(sku);
  if (!offer || quantity < offer.minQuantity) return null;
  return offer.unitPrice < listPrice ? offer.unitPrice : null;
}

/** What the shopper would save per item by reaching the offer; 0 when there is nothing to say. */
export function bulkSaving(sku: string | null | undefined, listPrice: number): number {
  const offer = breakForSku(sku);
  return offer && offer.unitPrice < listPrice ? listPrice - offer.unitPrice : 0;
}
