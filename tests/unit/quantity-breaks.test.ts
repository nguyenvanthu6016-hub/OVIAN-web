import { describe, expect, it } from "vitest";
import { QUANTITY_OFFERS, offerDiscount, offerForSku, offerLineTotal, offerTable } from "@/lib/checkout/quantity-breaks";

const LAMP = "DEN-ST-LN04";
const LIST = 99_000;

describe("the offer the owner agreed", () => {
  it("is the 0.3W night light, written against its 99.000 shelf price", () => {
    expect(QUANTITY_OFFERS).toContainEqual({ sku: LAMP, listPrice: LIST, unitPrices: [99_000, 59_000, 71_000] });
  });

  it("is found however the SKU is typed", () => {
    expect(offerForSku("den-st-ln04")?.sku).toBe(LAMP);
    expect(offerForSku(" DEN-ST-LN04 ")?.sku).toBe(LAMP);
  });

  it("is not claimed for a product that has none", () => {
    expect(offerForSku("DEN-ST-LN01")).toBeNull();
    expect(offerForSku(null)).toBeNull();
    expect(offerForSku("")).toBeNull();
  });
});

describe("what a basket of them costs", () => {
  // The table the owner wrote on 2026-12-05, checked figure by figure.
  it.each([
    [1, null],
    [2, 158_000],
    [3, 229_000],
    [4, 300_000],
    [5, 371_000],
    [10, 726_000],
  ])("%i of them cost %s", (quantity, total) => {
    expect(offerLineTotal(LAMP, quantity, LIST)).toBe(total);
  });

  it("charges the shelf price for one, because one earns nothing", () => {
    expect(offerLineTotal(LAMP, 1, LIST)).toBeNull();
  });

  it("keeps the 40.000 off the pair when a third is added", () => {
    // The third one adds 71.000 and takes nothing back: 229.000, not three at a flat rate.
    expect(offerLineTotal(LAMP, 3, LIST)! - offerLineTotal(LAMP, 2, LIST)!).toBe(71_000);
  });

  it("charges the same 71.000 for every one past the third", () => {
    for (let q = 4; q <= 12; q += 1) {
      expect(offerLineTotal(LAMP, q, LIST)! - offerLineTotal(LAMP, q - 1, LIST)!, `cái thứ ${q}`).toBe(71_000);
    }
  });

  it("never costs more per extra one than buying it alone", () => {
    for (let q = 2; q <= 20; q += 1) {
      const step = offerLineTotal(LAMP, q, LIST)! - (offerLineTotal(LAMP, q - 1, LIST) ?? LIST);
      expect(step, `cái thứ ${q}`).toBeLessThanOrEqual(LIST);
    }
  });

  it("says nothing for a product with no offer", () => {
    expect(offerLineTotal("DEN-ST-LN01", 5, LIST)).toBeNull();
    expect(offerLineTotal(null, 5, LIST)).toBeNull();
  });

  it("is zero-safe", () => {
    expect(offerLineTotal(LAMP, 0, LIST)).toBeNull();
  });
});

describe("when the shop's own price moves", () => {
  /**
   * The offer is pinned to the price it was agreed against. Changing the price in Sapo turns the
   * promotion off rather than letting it charge a figure nobody approved -- in either direction.
   */
  it("stands down when Sapo is cheaper than the offer was written for", () => {
    expect(offerLineTotal(LAMP, 3, 80_000)).toBeNull();
    expect(offerLineTotal(LAMP, 2, 79_000)).toBeNull();
  });

  it("stands down when Sapo is dearer, instead of giving away more than agreed", () => {
    expect(offerLineTotal(LAMP, 3, 120_000)).toBeNull();
  });

  it("stands down rather than ever charging above the shelf price", () => {
    for (let q = 1; q <= 20; q += 1) {
      const total = offerLineTotal(LAMP, q, LIST);
      if (total !== null) expect(total).toBeLessThan(LIST * q);
    }
  });
});

describe("what the shopper is told they saved", () => {
  it("counts against paying the shelf price for each", () => {
    expect(offerDiscount(LAMP, 2, LIST)).toBe(40_000); // 198.000 - 158.000
    expect(offerDiscount(LAMP, 3, LIST)).toBe(68_000); // 297.000 - 229.000
    expect(offerDiscount(LAMP, 4, LIST)).toBe(96_000);
  });

  it("is nothing when no offer applies", () => {
    expect(offerDiscount(LAMP, 1, LIST)).toBe(0);
    expect(offerDiscount("DEN-ST-LN01", 4, LIST)).toBe(0);
    expect(offerDiscount(LAMP, 4, 80_000)).toBe(0);
  });
});

describe("the ladder shown on the product page", () => {
  it("starts at one, so the cheaper rungs have something to beat", () => {
    expect(offerTable(LAMP, LIST)).toEqual([
      { quantity: 1, total: 99_000, saving: 0 },
      { quantity: 2, total: 158_000, saving: 40_000 },
      { quantity: 3, total: 229_000, saving: 68_000 },
    ]);
  });

  it("is empty for a product with no offer, so the page shows nothing", () => {
    expect(offerTable("DEN-ST-LN01", LIST)).toEqual([]);
    expect(offerTable(LAMP, 80_000)).toEqual([]);
  });

  it("every row's saving is the row's own arithmetic, not a number typed in", () => {
    for (const r of offerTable(LAMP, LIST, 8)) {
      expect(r.saving).toBe(LIST * r.quantity - r.total);
    }
  });
});

/** The 0.6W motion light, agreed with the owner on 2026-12-14. */
describe("the motion light's ladder", () => {
  const MOTION = "den-chuyen-dong-0.6w-02";
  const PRICE = 140_000;

  it("charges exactly what the owner set, per piece", () => {
    expect(offerLineTotal(MOTION, 1, PRICE)).toBeNull(); // one is the shelf price: no offer
    expect(offerLineTotal(MOTION, 2, PRICE)).toBe(2 * 129_000);
    expect(offerLineTotal(MOTION, 3, PRICE)).toBe(3 * 119_000);
    for (const n of [4, 5, 6, 10]) expect(offerLineTotal(MOTION, n, PRICE), `${n} cái`).toBe(n * 119_000);
  });

  it("shows 1, 2 and 3 on the product page, with 3 saving the most", () => {
    const rows = offerTable(MOTION, PRICE);
    expect(rows.map((r) => r.total)).toEqual([140_000, 258_000, 357_000]);
    expect(rows.map((r) => r.saving)).toEqual([0, 22_000, 63_000]);
  });

  it("matches the SKU however Sapo cases it", () => {
    expect(offerForSku("DEN-CHUYEN-DONG-0.6W-02")?.sku).toBe(MOTION);
  });

  it("stands down if the Sapo price changes", () => {
    expect(offerLineTotal(MOTION, 3, 150_000)).toBeNull();
    expect(offerTable(MOTION, 150_000)).toEqual([]);
  });
});

/** The mini plug-in night light, agreed with the owner on 2026-12-15. */
describe("the mini night light's ladder", () => {
  const MINI = "DEN-ST-LN02";
  const PRICE = 112_000;

  it("charges exactly what the owner set, per piece", () => {
    expect(offerLineTotal(MINI, 1, PRICE)).toBeNull();
    expect(offerLineTotal(MINI, 2, PRICE)).toBe(2 * 99_000);
    expect(offerLineTotal(MINI, 3, PRICE)).toBe(3 * 89_000);
    for (const n of [4, 5, 6, 10]) expect(offerLineTotal(MINI, n, PRICE), `${n} cái`).toBe(n * 89_000);
  });

  it("shows 1, 2 and 3 on the product page, with 3 saving the most", () => {
    const rows = offerTable(MINI, PRICE);
    expect(rows.map((r) => r.total)).toEqual([112_000, 198_000, 267_000]);
    expect(rows.map((r) => r.saving)).toEqual([0, 26_000, 69_000]);
  });

  it("stands down if the Sapo price changes", () => {
    expect(offerLineTotal(MINI, 3, 120_000)).toBeNull();
    expect(offerTable(MINI, 120_000)).toEqual([]);
  });
});
