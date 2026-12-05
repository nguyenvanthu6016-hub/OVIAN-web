import { describe, expect, it } from "vitest";
import { TOPUP_AT_QUANTITY, TOPUP_UNIT_PRICE, topupLineTotal, topupOffered, topupOrdinaryUnitPrice } from "@/lib/checkout/topup";
import { offerLineTotal } from "@/lib/checkout/quantity-breaks";

const LAMP = "DEN-ST-LN04";
const OTHER = "DEN-ST-LN01";
const LIST = 99_000;

describe("who is shown the offer", () => {
  it("is a basket holding exactly three of the lamp", () => {
    expect(topupOffered(LAMP, 3, LIST)).toBe(true);
  });

  it("is nobody else on the ladder", () => {
    for (const q of [0, 1, 2, 4, 5, 10]) {
      expect(topupOffered(LAMP, q, LIST), `${q} cái`).toBe(false);
    }
  });

  it("is not a different product", () => {
    expect(topupOffered(OTHER, 3, LIST)).toBe(false);
    expect(topupOffered(null, 3, LIST)).toBe(false);
  });

  it("is nobody once the price in Sapo has moved", () => {
    expect(topupOffered(LAMP, 3, 80_000)).toBe(false);
    expect(topupOffered(LAMP, 3, 120_000)).toBe(false);
  });

  it("is found however the SKU is typed", () => {
    expect(topupOffered(" den-st-ln04 ", 3, LIST)).toBe(true);
  });
});

describe("what the basket costs once the offer is taken", () => {
  it("is the three-lamp price plus 59.000", () => {
    expect(topupLineTotal(LAMP, 4, LIST)).toBe(288_000);
    expect(topupLineTotal(LAMP, 4, LIST)).toBe(offerLineTotal(LAMP, 3, LIST)! + TOPUP_UNIT_PRICE);
  });

  it("beats buying four outright, which is the whole point", () => {
    expect(topupLineTotal(LAMP, 4, LIST)!).toBeLessThan(offerLineTotal(LAMP, 4, LIST)!);
    // 300.000 - 288.000: what accepting the offer is actually worth.
    expect(offerLineTotal(LAMP, 4, LIST)! - topupLineTotal(LAMP, 4, LIST)!).toBe(12_000);
  });

  /**
   * The offer is honoured at one quantity only. A token issued for a basket of three cannot be
   * carried into a basket of ten to buy every lamp at 59.000.
   */
  it("applies at no other quantity, however the token is replayed", () => {
    for (const q of [1, 2, 3, 5, 6, 10, 99]) {
      expect(topupLineTotal(LAMP, q, LIST), `${q} cái`).toBeNull();
    }
  });

  it("applies to no other product", () => {
    expect(topupLineTotal(OTHER, 4, LIST)).toBeNull();
    expect(topupLineTotal(null, 4, LIST)).toBeNull();
  });

  it("stands down with the rest when the price in Sapo moves", () => {
    expect(topupLineTotal(LAMP, 4, 80_000)).toBeNull();
    expect(topupLineTotal(LAMP, 4, 120_000)).toBeNull();
  });

  it("is offered at the quantity the constant names, not a hard-coded three", () => {
    expect(topupOffered(LAMP, TOPUP_AT_QUANTITY, LIST)).toBe(true);
    expect(topupLineTotal(LAMP, TOPUP_AT_QUANTITY + 1, LIST)).not.toBeNull();
  });
});

describe("the price struck through on the card", () => {
  /**
   * 71.000, not the 99.000 shelf price: a shopper who simply raised the quantity to four would
   * pay 71.000 for that fourth one. Striking through 99.000 would advertise a 40.000 saving
   * against a price nobody in this basket could have paid.
   */
  it("is what a fourth would cost by just raising the quantity", () => {
    expect(topupOrdinaryUnitPrice(LAMP, LIST)).toBe(71_000);
    expect(topupOrdinaryUnitPrice(LAMP, LIST)).toBe(offerLineTotal(LAMP, 4, LIST)! - offerLineTotal(LAMP, 3, LIST)!);
  });

  it("is above the offer price, so the card never shows a saving that is not one", () => {
    expect(topupOrdinaryUnitPrice(LAMP, LIST)).toBeGreaterThan(TOPUP_UNIT_PRICE);
  });

  it("falls back to the shelf price when there is no ladder to read", () => {
    expect(topupOrdinaryUnitPrice(OTHER, LIST)).toBe(LIST);
  });
});
