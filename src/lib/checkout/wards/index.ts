/**
 * Phường/xã của từng tỉnh, theo cơ cấu hành chính 2 cấp từ 01/07/2025.
 *
 * Mỗi tỉnh là một file riêng, nạp động: giỏ hàng chỉ tải danh sách của tỉnh khách vừa chọn, nên
 * trang thanh toán không phải cõng cả 3.321 phường/xã ngay từ lần tải đầu. Trên 3G/4G đây là
 * khác biệt thật, và trang thanh toán là nơi không được phép chậm.
 *
 * Dữ liệu sinh tự động từ `scripts/gen-wards.py`; đừng sửa các file trong thư mục này bằng tay.
 */
const loaders: Record<string, () => Promise<{ default: readonly string[] }>> = {
  "ha-noi": () => import("./ha-noi"),
  "ho-chi-minh": () => import("./ho-chi-minh"),
  "hai-phong": () => import("./hai-phong"),
  "da-nang": () => import("./da-nang"),
  hue: () => import("./hue"),
  "can-tho": () => import("./can-tho"),
  "an-giang": () => import("./an-giang"),
  "bac-ninh": () => import("./bac-ninh"),
  "ca-mau": () => import("./ca-mau"),
  "cao-bang": () => import("./cao-bang"),
  "dak-lak": () => import("./dak-lak"),
  "dien-bien": () => import("./dien-bien"),
  "dong-nai": () => import("./dong-nai"),
  "dong-thap": () => import("./dong-thap"),
  "gia-lai": () => import("./gia-lai"),
  "ha-tinh": () => import("./ha-tinh"),
  "hung-yen": () => import("./hung-yen"),
  "khanh-hoa": () => import("./khanh-hoa"),
  "lai-chau": () => import("./lai-chau"),
  "lam-dong": () => import("./lam-dong"),
  "lang-son": () => import("./lang-son"),
  "lao-cai": () => import("./lao-cai"),
  "nghe-an": () => import("./nghe-an"),
  "ninh-binh": () => import("./ninh-binh"),
  "phu-tho": () => import("./phu-tho"),
  "quang-ngai": () => import("./quang-ngai"),
  "quang-ninh": () => import("./quang-ninh"),
  "quang-tri": () => import("./quang-tri"),
  "son-la": () => import("./son-la"),
  "tay-ninh": () => import("./tay-ninh"),
  "thai-nguyen": () => import("./thai-nguyen"),
  "thanh-hoa": () => import("./thanh-hoa"),
  "tuyen-quang": () => import("./tuyen-quang"),
  "vinh-long": () => import("./vinh-long"),
};

/** Mã tỉnh có danh sách phường/xã — để kiểm thử đối chiếu với `provinces`. */
export const wardProvinceCodes = Object.keys(loaders);

/**
 * Danh sách phường/xã của một tỉnh, hoặc `[]` khi không có mã tỉnh đó.
 *
 * Trả về `[]` thay vì ném lỗi: danh sách gợi ý thiếu thì khách vẫn tự ghi được tên phường, còn
 * một lỗi ở đây sẽ chặn cả bước đặt hàng.
 */
export async function loadWards(provinceCode: string): Promise<readonly string[]> {
  const load = loaders[provinceCode];
  if (!load) return [];
  try {
    return (await load()).default;
  } catch {
    return [];
  }
}
