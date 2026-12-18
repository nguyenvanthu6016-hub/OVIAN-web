import { describe, expect, it } from "vitest";
import { priceCart } from "@/lib/checkout/pricing";
import type { ShippingRuleSet } from "@/lib/checkout/shipping";
import type { Coupon, Product, Variant } from "@/lib/commerce/types";
import { BATTERY_DEAL_COUNT, BATTERY_DEAL_PACKS, BATTERY_DEAL_PRICE, basketEarnsBatteryDeal, earnsBatteryDeal } from "@/lib/checkout/battery-deal";

/**
 * The clock's "10 viên pin chỉ 15.000", as agreed with the owner on 2026-12-18: a pack of 6 and a
 * pack of 4, offered with any clock, once per order, and not counted towards free delivery.
 */

// The live shop's rules: 15.000 zone fee, 5.000 promotional fee, free from two items.
const rules: ShippingRuleSet = {
  sample: true,
  rules: [{ id: "hn", label: "HN", provinceCodes: ["ha-noi"], fee: 15_000, freeOver: null }],
  fallback: null,
  promoFee: 5_000,
  freeFromItems: 2,
};

function item(id: string, sku: string, price: number, opts: { stock?: number | null; available?: boolean; title?: string; compareAt?: number | null } = {}) {
  const variant: Variant = {
    id, sku, title: opts.title ?? sku, options: {}, price, compareAtPrice: opts.compareAt ?? null,
    available: opts.available ?? true, inventoryQuantity: opts.stock === undefined ? 50 : opts.stock,
  };
  const product = {
    id: `p-${id}`, handle: id, name: { value: `Name ${sku}`, lang: "vi" }, summary: null, description: null, categoryIds: [], images: [],
    options: [], variants: [variant], attributes: [], tags: [], createdAt: "2026-01-01", updatedAt: null, relatedIds: [], isNew: false, translationMissing: false,
  } as Product;
  return { product, variant };
}

const [six, four] = BATTERY_DEAL_PACKS;
const catalogue = () =>
  new Map([
    ["clock-w", item("clock-w", "dong-ho-01-tr", 147_000, { compareAt: 210_000 })],
    ["clock-b", item("clock-b", "dong-ho-01-d", 147_000, { compareAt: 210_000 })],
    ["lamp", item("lamp", "SOMETHING-ELSE", 100_000)],
    [six!.variantId, item(six!.variantId, six!.sku, 24_000, { title: "6 Viên", compareAt: 34_000, stock: 199 })],
    [four!.variantId, item(four!.variantId, four!.sku, 20_000, { title: "4 Viên", stock: 199 })],
  ]);

const price = (lines: { variantId: string; quantity: number }[], extra: Partial<Parameters<typeof priceCart>[0]> = {}) =>
  priceCart({ lines, variants: catalogue(), coupon: null, fulfillment: "delivery", provinceCode: "ha-noi", shippingRules: rules, ...extra });

describe("the battery deal's terms", () => {
  it("is ten batteries for 15.000", () => {
    expect(BATTERY_DEAL_COUNT).toBe(10);
    expect(BATTERY_DEAL_PRICE).toBe(15_000);
  });

  it("goes with both clock colours, and nothing else", () => {
    expect(earnsBatteryDeal("dong-ho-01-tr")).toBe(true);
    expect(earnsBatteryDeal(" DONG-HO-01-D ")).toBe(true);
    expect(earnsBatteryDeal("DEN-ST-LN04")).toBe(false);
    expect(earnsBatteryDeal(null)).toBe(false);
    expect(basketEarnsBatteryDeal([{ sku: "DEN-ST-LN04", quantity: 1 }, { sku: "dong-ho-01-d", quantity: 1 }])).toBe(true);
    expect(basketEarnsBatteryDeal([{ sku: "DEN-ST-LN04", quantity: 1 }])).toBe(false);
  });
});

describe("pricing the battery deal", () => {
  it("is offered with a clock, but not added until asked for", () => {
    const q = price([{ variantId: "clock-w", quantity: 1 }]);
    expect(q.batteryDeal).toEqual({ offered: true, applied: false, price: 15_000, regularPrice: 44_000 });
    expect(q.lines).toHaveLength(1);
    expect(q.total).toBe(147_000 + 5_000);
  });

  it("adds a pack of 6 and a pack of 4 for 15.000 in all", () => {
    const q = price([{ variantId: "clock-w", quantity: 1 }], { batteryDeal: true });
    expect(q.batteryDeal.applied).toBe(true);
    const packs = q.lines.filter((l) => l.bundle);
    expect(packs.map((l) => [l.sku, l.quantity, l.lineTotal])).toEqual([
      ["Pin-3AA-6Vien", 1, 8_000],
      ["Pin-3AA-4Vien", 1, 7_000],
    ]);
    expect(q.subtotal).toBe(147_000 + 15_000);
  });

  it("still charges the single-item delivery fee: the batteries do not make it two items", () => {
    const q = price([{ variantId: "clock-w", quantity: 1 }], { batteryDeal: true });
    expect(q.shippingFee).toBe(5_000);
    expect(q.total).toBe(147_000 + 15_000 + 5_000);
  });

  it("two clocks are free delivery as before, with one deal", () => {
    const q = price([{ variantId: "clock-w", quantity: 1 }, { variantId: "clock-b", quantity: 1 }], { batteryDeal: true });
    expect(q.shippingFee).toBe(0);
    expect(q.lines.filter((l) => l.bundle)).toHaveLength(2);
    expect(q.total).toBe(2 * 147_000 + 15_000);
  });

  it("is one deal per order however many clocks", () => {
    const q = price([{ variantId: "clock-w", quantity: 3 }], { batteryDeal: true });
    expect(q.lines.filter((l) => l.bundle).reduce((s, l) => s + l.lineTotal, 0)).toBe(15_000);
  });

  it("is ignored without a clock, whatever the browser says", () => {
    const q = price([{ variantId: "lamp", quantity: 1 }], { batteryDeal: true });
    expect(q.batteryDeal).toMatchObject({ offered: false, applied: false });
    expect(q.lines.some((l) => l.bundle)).toBe(false);
  });

  it("stands down when a pack is out of stock, missing, or its SKU no longer matches", () => {
    const out = catalogue();
    out.set(four!.variantId, item(four!.variantId, four!.sku, 20_000, { stock: 0 }));
    expect(priceCart({ lines: [{ variantId: "clock-w", quantity: 1 }], variants: out, coupon: null, fulfillment: "delivery", provinceCode: "ha-noi", shippingRules: rules, batteryDeal: true }).batteryDeal.applied).toBe(false);

    const missing = catalogue();
    missing.delete(six!.variantId);
    expect(priceCart({ lines: [{ variantId: "clock-w", quantity: 1 }], variants: missing, coupon: null, fulfillment: "delivery", provinceCode: "ha-noi", shippingRules: rules, batteryDeal: true }).batteryDeal.offered).toBe(false);

    const renumbered = catalogue();
    renumbered.set(six!.variantId, item(six!.variantId, "SOMETHING-ELSE", 24_000));
    expect(priceCart({ lines: [{ variantId: "clock-w", quantity: 1 }], variants: renumbered, coupon: null, fulfillment: "delivery", provinceCode: "ha-noi", shippingRules: rules, batteryDeal: true }).batteryDeal.offered).toBe(false);
  });

  it("is not offered to a basket already buying a pack at the shelf price", () => {
    const q = price([{ variantId: "clock-w", quantity: 1 }, { variantId: six!.variantId, quantity: 1 }], { batteryDeal: true });
    expect(q.batteryDeal.offered).toBe(false);
    expect(q.lines.filter((l) => l.bundle)).toHaveLength(0);
  });

  it("does not take the voucher's percentage off the batteries", () => {
    const coupon: Coupon = { code: "GIAM10", kind: "percentage", value: 10, minSubtotal: 0 } as Coupon;
    const q = price([{ variantId: "clock-w", quantity: 1 }], { batteryDeal: true, coupon, couponCode: "GIAM10" });
    expect(q.discount).toBe(14_700);
  });

  it("keeps every line's arithmetic whole", () => {
    const q = price([{ variantId: "clock-w", quantity: 1 }], { batteryDeal: true });
    for (const l of q.lines) expect(l.unitPrice * l.quantity - (l.bulkDiscount ?? 0)).toBe(l.lineTotal);
    expect(q.subtotal).toBe(q.lines.reduce((s, l) => s + l.lineTotal, 0));
  });

  it("names the packs so the order sheet says why they cost less", () => {
    const q = price([{ variantId: "clock-w", quantity: 1 }], { batteryDeal: true });
    expect(q.lines.filter((l) => l.bundle).map((l) => l.variantTitle)).toEqual(["6 Viên, deal kèm đồng hồ", "4 Viên, deal kèm đồng hồ"]);
  });
});
