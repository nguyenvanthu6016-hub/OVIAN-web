import { describe, expect, it } from "vitest";
import { ovianFaqs, ovianPage, ovianShippingRules, ovianSiteSettings } from "@/lib/cms/ovian-content";
import { mockPage } from "@/lib/cms/sample-content";
import { policySlugs } from "@/lib/routes";
import { maxOrderItems, maxOrderTotal } from "@/lib/security/anti-bot";
import { shopPromises } from "@/lib/checkout/promises";
import { promiseLines } from "@/components/layout/promo-bar";
import { getDictionary } from "@/lib/i18n/dictionaries";

const text = (slug: string) =>
  ovianPage(slug, "vi")!.body.blocks.map((b) => (b.type === "ul" ? b.items.join("\n") : b.text)).join("\n");
const money = (n: number) => n.toLocaleString("vi-VN");

describe("policies filed with the authorities", () => {
  it("every linked policy exists, in the real content and in the test samples", () => {
    for (const slug of policySlugs) {
      expect(ovianPage(slug, "vi")?.body.blocks.length, slug).toBeGreaterThan(3);
      expect(mockPage(slug, "vi"), slug).not.toBeNull();
    }
  });

  it("states the limits the checkout really enforces", () => {
    expect(text("dieu-kien")).toContain(`${maxOrderItems()} sản phẩm`);
    expect(text("dieu-kien")).toContain(`${money(maxOrderTotal())} ₫`);
  });

  it("states the delivery fees the checkout really charges", () => {
    const { promoFee, freeFromItems, rules } = ovianShippingRules;
    expect(text("giao-hang")).toContain(`${money(promoFee!)} ₫`);
    expect(text("giao-hang")).toContain(`từ ${freeFromItems} sản phẩm`);
    for (const r of rules) {
      expect(text("gia")).toContain(`${money(r.fee)} ₫`);
      expect(text("gia")).toContain(`${money(r.freeOver!)} ₫`);
    }
    expect(ovianFaqs("vi")[0]!.answer.value).toContain(`${money(promoFee!)} ₫`);
  });

  it("agrees with the return window shown on product pages", () => {
    expect(text("doi-tra")).toContain(`${ovianSiteSettings("vi").returnDays} ngày từ ngày nhận hàng`);
  });

  it("never publishes the owner's 12-digit ID number, which doubles as the tax code", () => {
    const all = [...policySlugs.map(text), JSON.stringify(ovianSiteSettings("vi")).replace("61558891335204", "").replace(/id=\d+/, "")].join("\n");
    expect(all).not.toMatch(/\d{12}/);
    expect(ovianSiteSettings("vi").legal?.taxId).toBeUndefined();
  });
});

describe("the offer in the bar", () => {
  it("states the floor and the ceiling with the percentage", () => {
    const line = promiseLines(shopPromises(ovianShippingRules), "vi", getDictionary("vi")).join(" | ");
    expect(line).toMatch(/100\.000.*10%.*12\.000/);
  });
});
