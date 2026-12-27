import { describe, expect, it } from "vitest";
import { priceCart } from "@/lib/checkout/pricing";
import type { ShippingRuleSet } from "@/lib/checkout/shipping";
import type { Product, Variant } from "@/lib/commerce/types";
import { isDealNet, NET_LAMP, netOfferTable, netPairDiscount } from "@/lib/checkout/net-deal";
import { fingerprint } from "@/lib/checkout/place-order";
import { HOUSE_VOUCHER } from "@/lib/checkout/voucher";
import type { OrderRequest } from "@/lib/checkout/schema";

/**
 * The mosquito-net promotion agreed with the owner on 2026-12-27: 20.000 off the order from two
 * nets, and the light-sensor lamp for 89.000 with a net.
 */

// The live shop's rules: 15.000 zone fee, 5.000 promotional fee, free from two items.
const rules: ShippingRuleSet = {
  sample: true,
  rules: [{ id: "hn", label: "HN", provinceCodes: ["ha-noi"], fee: 15_000, freeOver: null }],
  fallback: null,
  promoFee: 5_000,
  freeFromItems: 2,
};

function item(id: string, sku: string, price: number, opts: { stock?: number; compareAt?: number } = {}) {
  const variant: Variant = {
    id, sku, title: sku, options: {}, price, compareAtPrice: opts.compareAt ?? null,
    available: (opts.stock ?? 50) > 0, inventoryQuantity: opts.stock ?? 50,
  };
  const product = {
    id: `p-${id}`, handle: id, name: { value: `Name ${sku}`, lang: "vi" }, summary: null, description: null, categoryIds: [], images: [],
    options: [], variants: [variant], attributes: [], tags: [], createdAt: "2026-01-01", updatedAt: null, relatedIds: [], isNew: false, translationMissing: false,
  } as Product;
  return { product, variant };
}

const LAMP = NET_LAMP.variantId;
type Hit = ReturnType<typeof item>;
const catalogue = (over: [string, Hit][] = []) =>
  new Map<string, Hit>([
    ["q1b", item("q1b", "Q1BM6TR", 137_000)],
    ["c1b", item("c1b", "C1BM2B", 133_000)],
    ["q3b", item("q3b", "Q3BM8T", 175_000)],
    ["typo", item("typo", "CB3M6T", 172_000)],
    ["tyn62", item("tyn62", "Q3B-Tyn62-m6", 400_000)],
    ["mug", item("mug", "OV-MG-001", 100_000)],
    [LAMP, item(LAMP, "DEN-ST-LN02", 112_000, { compareAt: 160_000 })],
    ...over,
  ]);
type Extra = Partial<Parameters<typeof priceCart>[0]>;
const price = (lines: [string, number][], extra: Extra = {}) =>
  priceCart({
    lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })),
    variants: catalogue(), coupon: null, fulfillment: "delivery", provinceCode: "ha-noi", shippingRules: rules, ...extra,
  });

describe("which nets take part", () => {
  it.each(["C1BM2B", "C1BM6H", "C3BM8TR", "Q1BM6T", "Q3BM8B", " q1bm2tr ", "CB3M6T"])("%s does", (sku) => expect(isDealNet(sku)).toBe(true));
  it.each(["Q3B-Tyn62-m2", "Q3B-Tyn62-m6", "Q3B-TYN62-M8", "DEN-ST-LN02", "XC1BM2B", "", null, undefined])("%s does not", (sku) => expect(isDealNet(sku)).toBe(false));
});

describe("two nets, 20.000 off", () => {
  it("charges one net its price plus 5.000 delivery", () => {
    expect(price([["q1b", 1]])).toMatchObject({ subtotal: 137_000, discount: 0, netDiscount: 0, shippingFee: 5_000, total: 142_000 });
  });
  it("takes 20.000 off two and ships them free", () => {
    expect(price([["q1b", 2]])).toMatchObject({ subtotal: 274_000, discount: 20_000, netDiscount: 20_000, shippingFee: 0, total: 254_000 });
  });
  it("takes it once, however many", () => {
    expect(price([["q1b", 3]]).total).toBe(391_000);
    expect(price([["q1b", 4]]).total).toBe(528_000);
  });
  it("lets the two be different nets, the mistyped SKU included", () => {
    expect(price([["c1b", 1], ["q3b", 1]]).total).toBe(133_000 + 175_000 - 20_000);
    expect(price([["c1b", 1], ["typo", 1]]).total).toBe(133_000 + 172_000 - 20_000);
  });
  it("does not count the Tyn62 net or anything else towards the two", () => {
    expect(price([["q1b", 1], ["tyn62", 1]]).discount).toBe(0);
    expect(price([["tyn62", 2]]).discount).toBe(0);
    expect(price([["q1b", 1], ["mug", 3]]).discount).toBe(0);
  });
  it("counts what is in stock, not what was asked for", () => {
    const q = price([["q1b", 2]], { variants: catalogue([["q1b", item("q1b", "Q1BM6TR", 137_000, { stock: 1 })]]) });
    expect(q.discount).toBe(0);
  });
  it("does not add the voucher on top, and says why", () => {
    const q = price([["q1b", 2]], { coupon: HOUSE_VOUCHER, couponCode: "GIAM10" });
    expect(q.total).toBe(254_000);
    expect(q.changes).toEqual([{ kind: "coupon", code: "GIAM10", reason: "bulk-active" }]);
  });
  it("still lets one net use the voucher", () => {
    expect(price([["q1b", 1]], { coupon: HOUSE_VOUCHER, couponCode: "GIAM10" }).discount).toBe(12_000);
  });
  it("shows the same figures on the product page", () => {
    expect(netOfferTable("Q1BM6TR", 137_000)).toEqual([
      { quantity: 1, total: 137_000, saving: 0 },
      { quantity: 2, total: 254_000, saving: 20_000 },
    ]);
    expect(netOfferTable("Q3B-Tyn62-m6", 400_000)).toEqual([]);
    expect(netPairDiscount([{ sku: undefined, quantity: 5 }])).toBe(0);
  });
});

describe("the lamp for 89.000", () => {
  it("is offered with a net and adds nothing until taken", () => {
    const q = price([["q1b", 1]]);
    expect(q.netLamp).toEqual({ offered: true, applied: false, price: 89_000, regularPrice: 112_000, shipsFree: true });
    expect(q.lines).toHaveLength(1);
    // Two nets already ship free, so the lamp is not credited with it.
    expect(price([["q1b", 2]]).netLamp).toMatchObject({ offered: true, shipsFree: false });
  });
  it("makes one net ship free", () => {
    const q = price([["q1b", 1]], { netLamp: true });
    expect(q).toMatchObject({ subtotal: 226_000, discount: 0, shippingFee: 0, total: 226_000 });
    expect(q.lines[1]).toMatchObject({ sku: "DEN-ST-LN02", quantity: 1, unitPrice: 89_000, lineTotal: 89_000, netLamp: true });
  });
  it("goes with the 20.000 too", () => {
    expect(price([["q1b", 2]], { netLamp: true }).total).toBe(274_000 - 20_000 + 89_000);
  });
  it("earns no voucher of its own", () => {
    const coupon = { ...HOUSE_VOUCHER, maxDiscount: undefined };
    expect(price([["q1b", 1]], { netLamp: true, coupon, couponCode: "GIAM10" }).discount).toBe(13_700);
  });
  it("is ignored when asked for without a qualifying net", () => {
    for (const id of ["mug", "tyn62"]) {
      const q = price([[id, 1]], { netLamp: true });
      expect(q.netLamp).toMatchObject({ offered: false, applied: false });
      expect(q.lines).toHaveLength(1);
    }
  });
  it("is not offered beside the same lamp at another price", () => {
    expect(price([["q1b", 1], [LAMP, 1]], { netLamp: true }).netLamp.offered).toBe(false);
    const q = price([["q1b", 1]], { netLamp: true, upsell: { variantId: LAMP, quantity: 1 } });
    if (q.upsell) expect(q.netLamp.applied).toBe(false);
    expect(q.lines.filter((l) => l.variantId === LAMP)).toHaveLength(1);
  });
  it.each([
    ["out of stock", item(LAMP, "DEN-ST-LN02", 112_000, { stock: 0 })],
    ["another product under that id", item(LAMP, "SOMETHING", 112_000)],
    ["already selling for 89.000", item(LAMP, "DEN-ST-LN02", 89_000)],
  ])("stands down when the lamp is %s", (_, lamp) => {
    const q = price([["q1b", 1]], { netLamp: true, variants: catalogue([[LAMP, lamp]]) });
    expect(q.netLamp).toMatchObject({ offered: false, applied: false });
    expect(q.total).toBe(142_000);
  });
  it("gives an order with the lamp its own fingerprint", () => {
    const req = { lines: [{ variantId: "q1b", quantity: 1 }], fulfillment: "delivery", customer: { phone: "0900000000" } } as OrderRequest;
    expect(fingerprint({ ...req, netLamp: true })).not.toBe(fingerprint(req));
    expect(fingerprint({ ...req, netLamp: false })).toBe(fingerprint(req));
  });
});
