import { describe, expect, it } from "vitest";
import { formatPrice } from "@/lib/i18n/format";

describe("formatPrice", () => {
  const intl = {
    vi: new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }),
    en: new Intl.NumberFormat("en-US", { style: "currency", currency: "VND", maximumFractionDigits: 0 }),
  };
  const amounts = [0, 1, 9, 10, 99, 100, 999, 1_000, 5_000, 12_000, 79_000, 99_999, 100_000, 112_000, 999_999, 1_000_000, 1_290_000, 12_345_678, 1_234_567_890, 11_200.4, 11_200.5, 99_999.5, 999.6];
  for (let i = 0; i < 2000; i++) amounts.push(Math.floor(Math.sin(i) ** 2 * 10 ** (1 + (i % 9))));

  it.each(["vi", "en"] as const)("reads exactly as the browser's own formatter would write it (%s)", (locale) => {
    for (const n of amounts) {
      expect(formatPrice(n, locale)).toBe(intl[locale].format(n));
      if (n) expect(formatPrice(-n, locale)).toBe(intl[locale].format(-n));
    }
  });
});
