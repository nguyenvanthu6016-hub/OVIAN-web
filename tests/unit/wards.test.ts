import { describe, expect, it } from "vitest";
import { provinces } from "@/lib/checkout/provinces";
import { loadWards, wardProvinceCodes } from "@/lib/checkout/wards";

/**
 * Dữ liệu sinh từ `scripts/gen-wards.py`. Những phép thử này canh đúng một chuyện: danh sách
 * sinh ra có khớp với danh sách tỉnh mà biểu mẫu và phí giao hàng đang dùng hay không. Một mã
 * tỉnh lệch ở đây là một ô phường/xã rỗng ở trang thanh toán.
 */
describe("the ward data behind the checkout address", () => {
  it("covers every province the form offers, and no others", () => {
    expect([...wardProvinceCodes].sort()).toEqual(provinces.map((p) => p.code).sort());
  });

  it("is the 34-province, 3.321-ward structure in force since 01/07/2025", async () => {
    const lists = await Promise.all(provinces.map((p) => loadWards(p.code)));
    expect(lists).toHaveLength(34);
    expect(lists.reduce((n, w) => n + w.length, 0)).toBe(3_321);
  });

  it("leaves no province without wards, which would strand that shopper", async () => {
    for (const p of provinces) {
      expect(await loadWards(p.code), p.name).not.toHaveLength(0);
    }
  });

  it("names no ward twice within a province, so the list reads cleanly", async () => {
    for (const p of provinces) {
      const w = await loadWards(p.code);
      expect(new Set(w).size, p.name).toBe(w.length);
    }
  });

  /** `deliveryAddressSchema` nhận tối đa 80 ký tự: một tên dài hơn thế là một đơn bị từ chối. */
  it("holds no name the order schema would reject", async () => {
    for (const p of provinces) {
      for (const w of await loadWards(p.code)) {
        expect(w.length, w).toBeLessThanOrEqual(80);
        expect(w.trim()).toBe(w);
      }
    }
  });

  it("says nothing for a province code it does not know, instead of throwing", async () => {
    expect(await loadWards("khong-ton-tai")).toEqual([]);
    expect(await loadWards("")).toEqual([]);
  });

  // Vài mốc đọc được bằng mắt, để một lần sinh lại dữ liệu sai không lặng lẽ đi qua.
  it("places a few known wards in the right province", async () => {
    expect(await loadWards("ho-chi-minh")).toContain("Phường Bến Thành");
    expect(await loadWards("ha-noi")).toContain("Phường Hoàn Kiếm");
    expect(await loadWards("can-tho")).toContain("Xã Cờ Đỏ");
    // Đã sáp nhập vào nơi khác từ 2025: không được còn là một tỉnh riêng.
    expect(wardProvinceCodes).not.toContain("binh-duong");
    expect(wardProvinceCodes).not.toContain("ba-ria-vung-tau");
  });
});
