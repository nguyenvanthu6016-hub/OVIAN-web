import type { Locale } from "./config";

/**
 * The few words the error and not-found screens need.
 *
 * Those screens are client components that every page loads, so they cannot read the full
 * dictionaries without shipping all of both languages to every visitor. These are copies of the
 * matching dictionary entries; tests/unit/system-strings.test.ts fails if the two drift apart.
 */
export const systemStrings = {
  vi: {
    notFoundTitle: "Không tìm thấy trang",
    notFoundBody: "Trang bạn tìm không tồn tại hoặc đã được chuyển đi.",
    genericTitle: "Đã xảy ra lỗi",
    genericBody: "Trang chưa tải được. Thử tải lại, nếu vẫn lỗi hãy quay lại sau ít phút.",
    goHome: "Về trang chủ",
    allProducts: "Tất cả sản phẩm",
    retry: "Thử lại",
  },
  en: {
    notFoundTitle: "Page not found",
    notFoundBody: "The page you are looking for doesn't exist or has moved.",
    genericTitle: "Something went wrong",
    genericBody: "The page didn't load. Reload, and if it still fails come back in a few minutes.",
    goHome: "Back to home",
    allProducts: "All products",
    retry: "Try again",
  },
} satisfies Record<Locale, Record<string, string>>;
