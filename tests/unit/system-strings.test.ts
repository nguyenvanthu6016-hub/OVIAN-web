import { describe, expect, it } from "vitest";
import { locales } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { systemStrings } from "@/lib/i18n/system-strings";

describe("error and not-found screen strings", () => {
  for (const locale of locales) {
    it(`match the ${locale} dictionary word for word`, () => {
      const d = getDictionary(locale);
      expect(systemStrings[locale]).toEqual({
        notFoundTitle: d.errors.notFoundTitle,
        notFoundBody: d.errors.notFoundBody,
        genericTitle: d.errors.genericTitle,
        genericBody: d.errors.genericBody,
        goHome: d.errors.goHome,
        allProducts: d.common.allProducts,
        retry: d.common.retry,
      });
    });
  }
});
