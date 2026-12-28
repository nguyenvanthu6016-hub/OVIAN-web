import { describe, expect, it } from "vitest";
import { matchSapoAddress } from "@/lib/orders/sapo-address";
import { provinces } from "@/lib/checkout/provinces";
import { loadWards } from "@/lib/checkout/wards";

describe("matching the website's addresses to Sapo's codes", () => {
  it("knows every province the checkout offers", () => {
    for (const p of provinces) expect(matchSapoAddress(p.code, "x").provinceCode, p.name).toMatch(/^20\d\d$/);
  });

  it("finds a code for every ward the checkout suggests, bar the one Sapo lists under a wrong name", async () => {
    const missing: string[] = [];
    const codes = new Set<string>();
    let total = 0;
    for (const p of provinces) {
      for (const w of await loadWards(p.code)) {
        total++;
        const m = matchSapoAddress(p.code, w);
        if (!m.wardCode) missing.push(`${p.name}: ${w}`);
        else {
          expect(codes.has(m.wardCode), `${w} shares a code with another ward`).toBe(false);
          codes.add(m.wardCode);
        }
      }
    }
    expect(total).toBe(3321);
    // Sapo's own list has "Xã Sơn Kim 1" twice and no "Xã Sơn Kim 2", so neither can be told apart.
    expect(missing).toEqual(["Hà Tĩnh: Xã Sơn Kim 1", "Hà Tĩnh: Xã Sơn Kim 2"]);
  });

  // Codes read off orders the shop's own staff entered in Sapo.
  it.each([
    ["ho-chi-minh", "Phường Bình Tân", "202759"],
    ["ha-noi", "Phường Hà Đông", "200043"],
    ["da-nang", "Xã Duy Xuyên", "201908"],
    ["tay-ninh", "Xã Cần Giuộc", "202515"],
    ["an-giang", "Đặc khu Phú Quốc", "203153"],
    ["lang-son", "Xã Hoàng Văn Thụ", "201029"],
  ])("%s, %s is %s", (province, ward, code) => {
    expect(matchSapoAddress(province, ward).wardCode).toBe(code);
  });

  it.each(["P. Bình Tân", "p.bình tân", "phuong binh tan", "Bình Tân", "  PHƯỜNG BÌNH TÂN "])("understands %s", (typed) => {
    expect(matchSapoAddress("ho-chi-minh", typed)).toMatchObject({ wardCode: "202759", ward: "Phường Bình Tân" });
  });

  it("never guesses: an unknown ward keeps the shopper's words and gets no code", () => {
    expect(matchSapoAddress("ho-chi-minh", "Phường Tân Tạo A, Quận Bình Tân")).toMatchObject({
      provinceCode: "2029", wardCode: null, ward: "Phường Tân Tạo A, Quận Bình Tân",
    });
  });
});
