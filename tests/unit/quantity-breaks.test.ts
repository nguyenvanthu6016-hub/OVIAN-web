import { describe, expect, it } from "vitest";
import { QUANTITY_BREAKS, breakForSku, bulkSaving, bulkUnitPrice } from "@/lib/checkout/quantity-breaks";

describe("the offer OVIAN is running", () => {
  it("is the 0.3W night light, two or more at 79.000", () => {
    expect(QUANTITY_BREAKS).toContainEqual({ sku: "DEN-ST-LN04", minQuantity: 2, unitPrice: 79_000 });
  });

  it("finds it by SKU however the case is written", () => {
    expect(breakForSku("den-st-ln04")?.unitPrice).toBe(79_000);
    expect(breakForSku(" DEN-ST-LN04 ")?.unitPrice).toBe(79_000);
  });

  it("knows nothing about other products", () => {
    expect(breakForSku("DEN-ST-LN01")).toBeNull();
    expect(breakForSku(null)).toBeNull();
    expect(breakForSku("")).toBeNull();
  });
});

describe("what one costs", () => {
  it("is the shop price for a single one", () => {
    expect(bulkUnitPrice("DEN-ST-LN04", 1, 99_000)).toBeNull();
  });

  it("drops to the offer price from two", () => {
    expect(bulkUnitPrice("DEN-ST-LN04", 2, 99_000)).toBe(79_000);
    expect(bulkUnitPrice("DEN-ST-LN04", 7, 99_000)).toBe(79_000);
  });

  it("never charges more for buying more", () => {
    // If the owner later drops the shop price below the offer, the offer stops applying
    // rather than putting the price back up for a shopper who took two.
    expect(bulkUnitPrice("DEN-ST-LN04", 3, 79_000)).toBeNull();
    expect(bulkUnitPrice("DEN-ST-LN04", 3, 60_000)).toBeNull();
  });

  it("reports the saving per item, or nothing to say", () => {
    expect(bulkSaving("DEN-ST-LN04", 99_000)).toBe(20_000);
    expect(bulkSaving("DEN-ST-LN04", 79_000)).toBe(0);
    expect(bulkSaving("DEN-ST-LN01", 99_000)).toBe(0);
  });
});
