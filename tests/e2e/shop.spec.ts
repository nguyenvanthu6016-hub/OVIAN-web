import { expect, test, type Page } from "@playwright/test";

/** Mock-mode fault injection (enabled only with MOCK_CONTROL=true). */
async function control(page: Page, body: Record<string, unknown>) {
  const r = await page.request.post("/api/mock-control", { data: body });
  expect(r.ok()).toBeTruthy();
}

async function addToCart(page: Page, handle: string, opts: { color?: string; size?: string } = {}) {
  await page.goto(`/vi/products/${handle}`);
  if (opts.color) await page.getByRole("button", { name: opts.color, exact: true }).click();
  if (opts.size) await page.getByRole("button", { name: opts.size, exact: true }).click();
  await page.getByTestId("add-to-cart").click();
  await expect(page.locator("#cart-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
}

async function orderToken(page: Page) {
  return (await page.getByTestId("order-token").inputValue());
}

/**
 * The server refuses an order sent within 3s of issuing the form token. The token carries the
 * moment the server made it, so wait on that — not on page load, which starts earlier and would
 * under-wait whenever the server is slow to render.
 */
async function waitForFormAge(page: Page) {
  const issuedAt = Number((await orderToken(page)).split(".")[0]);
  const left = 3200 - (Date.now() - issuedAt);
  if (left > 0) await page.waitForTimeout(left);
}

async function placeOrder(page: Page) {
  await waitForFormAge(page);
  await page.getByTestId("place-order").click();
}

/**
 * Creating an order is a round trip to the order backend — about 6s against the real Google
 * Sheet, and slower still on the first order of a run while the dev server compiles the route.
 * The default 5s assertion is too short for that.
 */
async function expectOrderConfirmed(page: Page) {
  await expect(page.getByTestId("order-confirmed")).toBeVisible({ timeout: 30_000 });
}

async function fillContact(page: Page, phone = "0912345678") {
  await page.getByLabel("Họ và tên").fill("Nguyễn Thử Nghiệm");
  await page.getByLabel("Số điện thoại").fill(phone);
}

const PROVINCE_NAMES: Record<string, string> = {
  "ha-noi": "Hà Nội",
  "da-nang": "Đà Nẵng",
  "ca-mau": "Cà Mau",
  "ho-chi-minh": "TP. Hồ Chí Minh",
};

/** Ô tỉnh là combobox gõ được, không phải <select>: gõ tên rồi chọn trong danh sách xổ ra. */
async function setProvince(page: Page, code: string) {
  const name = PROVINCE_NAMES[code]!;
  await page.getByLabel("Tỉnh / Thành phố").fill(name);
  await page.getByRole("listbox").getByRole("option", { name, exact: true }).click();
}

/** Home delivery is the only method (store pickup is switched off). Sample fee: Hà Nội 25.000 ₫. */
async function fillDelivery(page: Page, province = "ha-noi") {
  await setProvince(page, province);
  await page.getByLabel("Phường / Xã").fill("Phường Mẫu");
  await page.getByLabel("Số nhà, tên đường").fill("12 Đường Mẫu");
}

test.beforeEach(async ({ page }) => {
  await control(page, { action: "reset" });
  await page.goto("/vi");
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
});

test("1-4: browse categories, search, filter, open PDP", async ({ page }) => {
  await page.goto("/vi");
  await page.getByRole("navigation", { name: "Mặt bằng nhà: các không gian sống" }).getByRole("link", { name: /Bếp/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bếp" })).toBeVisible();

  await page.getByRole("button", { name: "Tìm kiếm" }).click();
  const search = page.locator("#search-panel").getByRole("combobox");
  await search.fill("coc");
  await expect(page.getByRole("option", { name: /Cốc sứ trắng/ })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/vi\/search\?q=coc/);
  await expect(page.locator("main").getByTestId("product-card")).toHaveCount(1);

  await page.goto("/vi/products");
  await page.locator("aside").getByLabel(/^Gỗ/).check();
  await expect(page).toHaveURL(/material=go/);
  await expect(page.getByRole("button", { name: /Bỏ lọc Gỗ/ })).toBeVisible();
  const cards = page.getByTestId("product-card");
  await expect(cards.first()).toBeVisible();
  await cards.first().getByRole("link").last().click();
  await expect(page.getByTestId("add-to-cart")).toBeVisible();
});

test("5-9: variant, add, change qty, remove, coupons", async ({ page }) => {
  await addToCart(page, "ao-thun-cotton-co-tron", { color: "Xanh rêu", size: "M" });
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/cart");
  await expect(page.locator("main").getByTestId("cart-line")).toHaveCount(2);
  await expect(page.locator("main").getByText("Xanh rêu / M")).toBeVisible();

  await page.getByRole("button", { name: "Tăng số lượng" }).first().click();
  await expect(page.getByTestId("subtotal")).toHaveText(/527\.000/); // 199.000×2 + 129.000

  await page.getByRole("button", { name: /Xoá Cốc sứ trắng/ }).click();
  await expect(page.locator("main").getByTestId("cart-line")).toHaveCount(1);

  await page.getByLabel("Mã giảm giá").fill("SAIMA");
  await page.getByRole("button", { name: "Áp dụng" }).click();
  await expect(page.getByText(/SAIMA không hợp lệ/)).toBeVisible();

  await page.getByLabel("Mã giảm giá").fill("OVIAN10");
  await page.getByRole("button", { name: "Áp dụng" }).click();
  await expect(page.getByText("Đã áp dụng mã OVIAN10")).toBeVisible();
  await expect(page.getByTestId("discount")).toHaveText(/39\.800/);
});

test("10-13: home delivery, shipping fee, COD order", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page, "ha-noi");
  await expect(page.getByTestId("shipping")).toHaveText(/25\.000/);
  await expect(page.getByTestId("payment-method")).toHaveText("Tiền mặt khi nhận hàng (COD)");
  await setProvince(page, "ca-mau");
  await expect(page.getByText("OVIAN chưa giao tới khu vực này").first()).toBeVisible();
  await expect(page.getByTestId("place-order")).toBeDisabled();
  await setProvince(page, "da-nang");
  // Đổi tỉnh thì ô phường/xã trống lại: phường của tỉnh cũ không thuộc tỉnh mới, giữ lại là một
  // địa chỉ sai được gửi đi mà không ai thấy.
  await expect(page.getByLabel("Phường / Xã")).toHaveValue("");
  await page.getByLabel("Phường / Xã").fill("Phường Hải Châu");
  await expect(page.getByTestId("shipping")).toHaveText(/45\.000/);
  await placeOrder(page);
  await expectOrderConfirmed(page);
  await expect(page.getByText("Đây là đơn hàng mô phỏng")).toBeVisible();
  await expect(page.locator("main").getByText("Tiền mặt khi nhận hàng (COD)")).toBeVisible();
});

test("ward list: drops down per province, filters unaccented, and still takes what is typed", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  const ward = page.getByLabel("Phường / Xã");
  // Giới hạn trong danh sách xổ của ô phường: thẻ <select> chọn tỉnh cũng có role "option".
  const list = page.getByRole("listbox");

  // Chưa chọn tỉnh thì chưa có gì để xổ.
  await ward.click();
  await expect(list).toHaveCount(0);

  // Chọn tỉnh xong, bấm vào ô là ra phường/xã của đúng tỉnh đó.
  await setProvince(page, "ho-chi-minh");
  await ward.click();
  await expect(list.getByRole("option", { name: "Phường Bến Thành" })).toBeVisible();
  // Của tỉnh khác thì không được lẫn vào đây.
  await expect(list.getByRole("option", { name: "Phường Hải Châu" })).toHaveCount(0);

  // Gõ không dấu vẫn ra đúng — không ai bắt khách bật bộ gõ tiếng Việt lúc thanh toán.
  await ward.fill("ben thanh");
  await expect(list.getByRole("option", { name: "Phường Bến Thành" })).toBeVisible();
  await list.getByRole("option", { name: "Phường Bến Thành" }).click();
  await expect(ward).toHaveValue("Phường Bến Thành");

  // Không tìm thấy phường của mình thì khách tự ghi, và đơn vẫn đi được.
  await ward.fill("Phường Tôi Tự Ghi");
  await expect(page.getByText("OVIAN vẫn nhận đúng tên bạn ghi")).toBeVisible();
  await page.getByLabel("Số nhà, tên đường").fill("12 Đường Mẫu");
  await fillContact(page);
  await placeOrder(page);
  await expectOrderConfirmed(page);
});

test("checkout upsell: the offer is priced and shipped by the server, not the browser", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page, "ha-noi");
  await expect(page.getByTestId("shipping")).toHaveText(/25\.000/);

  const offer = page.getByTestId("upsell-offer");
  await expect(offer).toBeVisible();
  const totalBefore = await page.getByTestId("total").innerText();

  await offer.getByRole("button", { name: /Thêm vào đơn|Lấy 2 món/ }).click();

  // Accepting adds a line at the deeper discount and takes the delivery fee off the whole order.
  const line = page.getByTestId("upsell-line");
  await expect(line).toBeVisible();
  await expect(line).toContainText("Giảm 40%");
  await expect(page.getByTestId("shipping")).toHaveText(/Miễn phí/);
  await expect(page.getByTestId("total")).not.toHaveText(totalBefore);
  await expect(offer).toBeHidden();

  // The order itself must go through with the offer on it: the server re-checks the signature.
  await placeOrder(page);
  await expectOrderConfirmed(page);
});

test("checkout upsell: dropping the offer puts the delivery fee back", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page, "ha-noi");
  const offer = page.getByTestId("upsell-offer");
  await offer.getByRole("button", { name: /Thêm vào đơn|Lấy 2 món/ }).click();
  await expect(page.getByTestId("upsell-line")).toBeVisible();

  await page.getByRole("button", { name: "Bỏ ưu đãi này" }).click();
  await expect(page.getByTestId("upsell-line")).toBeHidden();
  await expect(page.getByTestId("shipping")).toHaveText(/25\.000/);
  await expect(offer).toBeVisible();
});

test("support is reachable from every page, by Zalo or Messenger", async ({ page }) => {
  await page.goto("/vi");
  const fab = page.getByTestId("support-fab");
  await expect(fab).toBeVisible();

  // The panel is shut until asked for, and opens with no JavaScript: it is a <details>.
  const messenger = page.getByTestId("support-messenger");
  await expect(messenger).toBeHidden();
  await fab.getByRole("group").or(fab.locator("summary")).first().click();
  await expect(messenger).toBeVisible();
  await expect(messenger).toHaveAttribute("href", /^https:\/\/m\.me\/\d+$/);
  await expect(page.getByTestId("support-zalo")).toHaveAttribute("href", /^https:\/\/zalo\.me\/\d{10}$/);
  // Both open in their own context, never replacing the shop the customer is in.
  await expect(messenger).toHaveAttribute("target", "_blank");

  await page.goto("/vi/track");
  const card = page.getByRole("region", { name: /Cần OVIAN hỗ trợ|Need a hand/ });
  await expect(card).toBeVisible();
  await expect(card.getByRole("link", { name: /Nhắn Zalo 0900000000/ })).toBeVisible();
  await expect(card.getByRole("link", { name: /Messenger/ })).toHaveAttribute("href", /m\.me/);
  await expect(card.getByRole("link", { name: /Gọi 0900000000/ })).toHaveAttribute("href", "tel:0900000000");
});

test("the support panel does not cover the buy button when it is open @mobile-only", async ({ page }) => {
  await page.goto("/vi/products/coc-su-trang-350ml");
  await page.mouse.wheel(0, 1200);
  const bar = page.getByTestId("sticky-buy");
  await expect(bar).toBeVisible();
  await page.waitForTimeout(400);
  await page.getByTestId("support-fab").locator("summary").click();
  await expect(page.getByTestId("support-messenger")).toBeVisible();

  // The panel opens upwards, so an open panel still leaves "add to cart" reachable.
  const panel = await page.getByTestId("support-messenger").boundingBox();
  const buy = await bar.boundingBox();
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(buy!.y);
});

test("the support button never covers the sticky buy bar @mobile-only", async ({ page }) => {
  await page.goto("/vi/products/coc-su-trang-350ml");
  await page.mouse.wheel(0, 1200);
  const bar = page.getByTestId("sticky-buy");
  await expect(bar).toBeVisible();
  await page.waitForTimeout(400); // the bar slides in
  const fab = await page.getByTestId("support-fab").boundingBox();
  const buy = await bar.boundingBox();
  expect(fab).not.toBeNull();
  expect(buy).not.toBeNull();
  // The button sits entirely above the bar, so a thumb reaching for "add to cart" cannot hit it.
  expect(fab!.y + fab!.height).toBeLessThanOrEqual(buy!.y);
});

test("the product page does not repeat its own name in the breadcrumb", async ({ page }) => {
  await page.goto("/vi/products/ao-thun-cotton-co-tron");
  const name = (await page.getByRole("heading", { level: 1 }).innerText()).trim();
  const trail = await page.getByRole("navigation", { name: /Đường dẫn|Breadcrumb/i }).innerText();
  expect(trail).not.toContain(name);
  expect(trail).toContain("Trang chủ");
});

test("checkout fits a phone screen", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/vi/checkout");
  await expect(page.getByTestId("place-order")).toBeVisible();
  // A long product name in the summary used to set the column's minimum width, pushing the page
  // wider than the screen; Chrome then zoomed the whole checkout out to fit.
  const size = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(size.scroll).toBeLessThanOrEqual(size.client);
});

test("14-15: only home delivery is offered; the server refuses store pickup", async ({ page }) => {
  await addToCart(page, "ke-go-soi-3-tang");
  await page.goto("/vi/checkout");
  await expect(page.getByTestId("fulfillment-delivery-only")).toContainText("Giao tận nhà");
  await expect(page.getByTestId("fulfillment-pickup")).toHaveCount(0);
  await expect(page.getByText("Nhận tại cửa hàng")).toHaveCount(0);
  await expect(page.getByTestId("payment-method")).toHaveText("Tiền mặt khi nhận hàng (COD)");

  const quote = await page.request.post("/api/checkout/quote", {
    data: { lines: [{ variantId: "v-1005-1", quantity: 1 }], couponCode: null, fulfillment: "pickup", provinceCode: null },
  });
  expect(quote.status()).toBe(400);
  await waitForFormAge(page);
  const order = await page.request.post("/api/orders", {
    data: {
      checkoutId: crypto.randomUUID(), locale: "vi", lines: [{ variantId: "v-1005-1", quantity: 1, seenPrice: 129000 }],
      fulfillment: "pickup", customer: { fullName: "Nguyễn Thử", phone: "0912345678" }, confirmedTotal: 129000,
      token: await orderToken(page),
    },
  });
  expect(order.status()).toBe(400);
  expect(((await order.json()) as { status: string }).status).toBe("pickup-disabled");
});

test("16: item sells out before checkout", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await addToCart(page, "so-tay-giay-tai-che-a5");
  await control(page, { action: "stock", variantId: "v-1005-1", stock: 0 });
  await page.goto("/vi/checkout");
  await fillDelivery(page);
  await expect(page.getByTestId("quote-changes")).toContainText("Cốc sứ trắng 350 ml: đã hết hàng");
  await expect(page.getByTestId("place-order")).toBeDisabled();
  await page.getByRole("button", { name: "Tôi đã xem, cập nhật đơn" }).click();
  await expect(page.getByTestId("quote-changes")).toHaveCount(0);
  await expect(page.getByTestId("place-order")).toBeEnabled();
});

test("17: price changes between quote and submit", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page);
  await expect(page.getByTestId("total")).toHaveText(/154\.000/); // 129.000 + 25.000 delivery
  await control(page, { action: "price", variantId: "v-1005-1", price: 149000 });
  await placeOrder(page);
  await expect(page.getByText("Giá hoặc số lượng đã thay đổi").first()).toBeVisible();
  await expect(page.getByTestId("quote-changes")).toContainText("149.000");
  await page.getByRole("button", { name: "Tôi đã xem, cập nhật đơn" }).click();
  await expect(page.getByTestId("total")).toHaveText(/174\.000/);
  await placeOrder(page);
  await expectOrderConfirmed(page);
});

test("18: commerce backend unavailable keeps input and blocks ordering", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await control(page, { action: "faults", mode: "unavailable" });
  await fillDelivery(page); // choosing a province asks the server for a new quote
  await expect(page.getByText(/Hệ thống bán hàng đang tạm gián đoạn/).first()).toBeVisible();
  await expect(page.getByTestId("place-order")).toBeDisabled();
  await expect(page.getByLabel("Họ và tên")).toHaveValue("Nguyễn Thử Nghiệm");
  await page.goto("/vi/products");
  await expect(page.getByText("Cửa hàng tạm gián đoạn")).toBeVisible();
  await control(page, { action: "faults", mode: "none" });
});

test("19: order times out after creation; 'check again' finds it without duplicating", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page);
  await expect(page.getByTestId("total")).toHaveText(/154\.000/);
  await control(page, { action: "faults", mode: "order-timeout" });
  await placeOrder(page);
  await expect(page.getByText(/Chưa xác nhận được kết quả đặt hàng/)).toBeVisible();
  await control(page, { action: "faults", mode: "none" });
  await page.getByRole("button", { name: "Kiểm tra lại" }).click();
  await expectOrderConfirmed(page);
});

test("20: repeated submissions create a single order", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page);
  await expect(page.getByTestId("total")).toHaveText(/154\.000/);
  const checkoutId = crypto.randomUUID();
  const body = {
    checkoutId, locale: "vi", lines: [{ variantId: "v-1005-1", quantity: 1, seenPrice: 129000 }], fulfillment: "delivery",
    address: { provinceCode: "ha-noi", ward: "Phường Mẫu", street: "12 Đường Mẫu" },
    customer: { fullName: "Nguyễn Thử", phone: "0912345678" }, confirmedTotal: 154000,
    token: await orderToken(page),
  };
  await waitForFormAge(page);
  const results = await Promise.all(Array.from({ length: 5 }, () => page.request.post("/api/orders", { data: body })));
  const refs = new Set<string>();
  for (const r of results) {
    expect([201, 202]).toContain(r.status());
    const j = (await r.json()) as { order?: { ref: string } };
    if (j.order) refs.add(j.order.ref);
  }
  const again = await page.request.post("/api/orders", { data: body });
  const ref = ((await again.json()) as { order: { ref: string } }).order.ref;
  refs.add(ref);
  expect(refs.size).toBe(1);
});

test("21-22: language switch and missing English translation fallback", async ({ page }) => {
  await page.goto("/vi/products/ke-go-soi-3-tang");
  await page.getByRole("banner").getByRole("link", { name: /English/ }).click();
  await expect(page).toHaveURL(/\/en\/products\/ke-go-soi-3-tang/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Three-tier oak shelf");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.goto("/en/products/chai-chiet-pet-300ml");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText("Chai chiết PET 300 ml");
  await expect(h1).toHaveAttribute("lang", "vi");
  await expect(page.getByText("This description is currently available in Vietnamese only.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(0);
});

test("23-24: guest tracking needs the right phone", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page, "0987654321");
  await fillDelivery(page);
  await placeOrder(page);
  const ref = (await page.getByTestId("order-ref").textContent())!.trim();

  await page.goto("/vi/track");
  // Số chưa từng đặt đơn: không được xổ ra đơn của ai cả.
  await page.getByLabel("Số điện thoại").fill("0900000000");
  await page.getByRole("button", { name: "Tra cứu" }).click();
  await expect(page.getByText("Không tìm thấy đơn hàng nào")).toBeVisible();
  await expect(page.getByTestId("tracked-order-row")).toHaveCount(0);

  // Đúng số: xổ ra đơn vừa đặt, bấm vào mới ra chi tiết.
  await page.getByLabel("Số điện thoại").fill("0987654321");
  await page.getByRole("button", { name: "Tra cứu" }).click();
  const row = page.getByTestId("tracked-order-row");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(ref);
  await expect(page.getByTestId("tracked-order")).toHaveCount(0); // chưa bấm thì chưa có chi tiết
  await row.click();
  await expect(page.getByTestId("tracked-status")).toHaveText("Chờ xác nhận");
  // Tên khách không bao giờ rời máy chủ, kể cả ở màn chi tiết.
  await expect(page.getByTestId("tracked-order")).not.toContainText("Nguyễn Thử Nghiệm");

  // Biết mã đơn nhưng sai số điện thoại thì vẫn không mở được chi tiết.
  const api = await page.request.post("/api/orders/track", { data: { orderRef: ref, phone: "0911111111" } });
  expect(api.status()).toBe(404);
  await expect(page.getByTestId("tracked-shipment")).toHaveCount(0); // no carrier yet
});

test("tracking by phone lists every order of that number, newest first", async ({ page }) => {
  const phone = "0987654321";
  const refs: string[] = [];
  for (const handle of ["coc-su-trang-350ml", "coc-su-trang-350ml"]) {
    await addToCart(page, handle);
    await page.goto("/vi/checkout");
    await fillContact(page, phone);
    await fillDelivery(page);
    await placeOrder(page);
    await expectOrderConfirmed(page);
    refs.push((await page.getByTestId("order-ref").textContent())!.trim());
  }

  await page.goto("/vi/track");
  await page.getByLabel("Số điện thoại").fill(phone);
  await page.getByRole("button", { name: "Tra cứu" }).click();
  const rows = page.getByTestId("tracked-order-row");
  await expect(rows).toHaveCount(2);
  // Đơn mới nhất lên đầu: khách vào đây gần như luôn để xem đơn vừa đặt.
  await expect(rows.first()).toContainText(refs[1]!);
  await expect(rows.last()).toContainText(refs[0]!);

  // Mở một đơn rồi quay lại danh sách để xem đơn kia.
  await rows.first().click();
  await expect(page.getByTestId("tracked-order")).toContainText(refs[1]!);
  await page.getByTestId("tracked-back").click();
  await expect(rows).toHaveCount(2);
  await rows.last().click();
  await expect(page.getByTestId("tracked-order")).toContainText(refs[0]!);
});

test("tracking shows carrier and tracking number once staff fill them in", async ({ page }) => {
  // The Google Sheet backend returns these fields; here the API reply is stubbed to test the page.
  await page.route("**/api/orders/track", (route) => {
    // Một đường, hai chế độ: không có orderRef là xin danh sách, có là xin chi tiết.
    const asked = JSON.parse(route.request().postData() ?? "{}") as { orderRef?: string };
    if (!asked.orderRef) {
      return route.fulfill({
        json: { orders: [{ ref: "OV00012", createdAt: "2026-11-12T03:00:00.000Z", status: "shipping", total: 154000, itemCount: 1, simulated: false }] },
      });
    }
    return route.fulfill({
      json: {
        order: {
          ref: "OV00012", createdAt: "2026-11-12T03:00:00.000Z", status: "shipping", financialStatus: "pending",
          fulfillment: "delivery", payment: "cod", lines: [{ name: "Cốc sứ trắng 350 ml", variantTitle: "", quantity: 1, lineTotal: 129000 }],
          subtotal: 129000, discount: 0, shippingFee: 25000, total: 154000, phoneMasked: "•••••••678", province: "Hà Nội",
          simulated: false, shipment: { carrier: "GHN", trackingNumber: "GHN123456VN" },
        },
      },
    });
  });
  await page.goto("/vi/track");
  await page.getByLabel("Số điện thoại").fill("0912345678");
  await page.getByRole("button", { name: "Tra cứu" }).click();
  await page.getByTestId("tracked-order-row").click();
  await expect(page.getByTestId("tracked-status")).toHaveText("Đang giao");
  const shipment = page.getByTestId("tracked-shipment");
  await expect(shipment).toContainText("GHN");
  await expect(shipment).toContainText("GHN123456VN");
});

test("mobile: drawer navigation and sticky add to cart @mobile-only", async ({ page }) => {
  await page.goto("/vi");
  await page.getByRole("button", { name: "Mở danh mục" }).click();
  const nav = page.locator("#mobile-nav");
  await expect(nav).toBeVisible();
  await nav.getByRole("button", { name: "Phòng ngủ" }).click();
  await nav.getByRole("link", { name: "Đồ mặc cơ bản" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Đồ mặc cơ bản" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("25: anti-bot checks refuse scripted orders but not a real customer", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page);
  const token = await orderToken(page);
  const base = {
    locale: "vi", lines: [{ variantId: "v-1005-1", quantity: 1, seenPrice: 129000 }], fulfillment: "delivery",
    address: { provinceCode: "ha-noi", ward: "Phường Mẫu", street: "12 Đường Mẫu" },
    customer: { fullName: "Nguyễn Thử", phone: "0912345678" }, confirmedTotal: 154000,
  };
  const post = (over: Record<string, unknown>) =>
    page.request.post("/api/orders", { data: { checkoutId: crypto.randomUUID(), ...base, ...over } });
  await waitForFormAge(page);

  // No token (a script posting straight at the API), a forged one, and the hidden honeypot filled in.
  for (const over of [{}, { token: "9999999999999.forged" }, { token, website: "http://spam.example" }]) {
    const r = await post(over);
    expect(r.status()).toBe(400);
    expect(((await r.json()) as { status: string }).status).toBe("refused");
  }

  // Too many items, and too large a total.
  const big = await post({ token, lines: [{ variantId: "v-1005-1", quantity: 99, seenPrice: 129000 }], confirmedTotal: 12_771_000 });
  expect(((await big.json()) as { error: string }).error).toBe("too-large");

  // The customer's own submission still goes through, and says nothing about the checks.
  await placeOrder(page);
  await expectOrderConfirmed(page);
});

test("the hidden anti-bot field is invisible and unreachable by keyboard @mobile-only", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  const honeypot = page.locator("#co-website");
  await expect(honeypot).toHaveCount(1);
  await expect(honeypot).not.toBeInViewport();
  expect(await honeypot.evaluate((el) => el.closest("[aria-hidden=true]") !== null && (el as HTMLInputElement).tabIndex === -1)).toBe(true);
});

test("checkout voucher: offered unasked, and the saving is the server's arithmetic", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml"); // 129.000 đ
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page, "ha-noi");

  // The shopper did not type a code: the voucher is put in front of them.
  const card = page.getByTestId("voucher-card");
  await expect(card).toBeVisible();
  await expect(card).toContainText("tối đa 12.000");
  const totalBefore = await page.getByTestId("total").innerText();

  // 10% of 129.000 is 12.900, which the cap takes down to 12.000.
  await page.getByTestId("voucher-apply").click();
  await expect(page.getByTestId("voucher-applied")).toContainText("12.000");
  await expect(page.getByTestId("discount")).toContainText("12.000");
  await expect(page.getByTestId("total")).not.toHaveText(totalBefore);

  // And it survives the order: the server re-resolves the code and recomputes the money.
  await placeOrder(page);
  await expectOrderConfirmed(page);
});

test("checkout voucher: it can be taken off again", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page, "ha-noi");
  const totalBefore = await page.getByTestId("total").innerText();

  await page.getByTestId("voucher-apply").click();
  await expect(page.getByTestId("voucher-applied")).toBeVisible();

  await page.getByRole("button", { name: "Bỏ ưu đãi" }).click();
  await expect(page.getByTestId("voucher-apply")).toBeVisible();
  await expect(page.getByTestId("total")).toHaveText(totalBefore);
});

test("checkout voucher: stacks with the upsell, as the owner decided", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page, "ha-noi");

  await page.getByTestId("upsell-offer").getByRole("button", { name: /Thêm vào đơn|Lấy 2 món/ }).click();
  await expect(page.getByTestId("upsell-line")).toBeVisible();
  await page.getByTestId("voucher-apply").click();

  // Both at once: the extra product at 40% off, free delivery, and the voucher on top.
  await expect(page.getByTestId("upsell-line")).toContainText("Giảm 40%");
  await expect(page.getByTestId("shipping")).toHaveText(/Miễn phí/);
  await expect(page.getByTestId("discount")).toContainText("12.000");
  await placeOrder(page);
  await expectOrderConfirmed(page);
});

/**
 * The Meta Pixel is how this shop buys its traffic, and a render error anywhere on the checkout
 * would stop InitiateCheckout firing without anything else looking broken. This walks the whole
 * funnel and checks every event still goes out.
 *
 * Nothing reaches Meta: requests to facebook are aborted in the test and only counted.
 */
test("the Meta Pixel reports the whole funnel @mobile", async ({ page }) => {
  const attempted: string[] = [];
  await page.route("**://*.facebook.{net,com}/**", (r) => { attempted.push(r.request().url()); return r.abort(); });
  const queued = () => page.evaluate(() => (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue?.map((a) => String(a[1])) ?? []);

  await page.goto("/vi/products/coc-su-trang-350ml");
  await expect.poll(queued).toContain("ViewContent");

  await page.getByTestId("add-to-cart").first().click();
  await expect.poll(queued).toContain("AddToCart");

  await page.goto("/vi/checkout");
  await expect.poll(queued).toContain("InitiateCheckout");

  await fillContact(page);
  await fillDelivery(page, "ha-noi");
  await placeOrder(page);
  await expectOrderConfirmed(page);
  await expect.poll(queued).toContain("Purchase");

  // The pixel script itself must have been asked for; a blocked CSP would show up as zero.
  expect(attempted.some((u) => u.includes("connect.facebook.net"))).toBe(true);
});

test("two items in the basket ship free @mobile", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page);
  await fillDelivery(page, "ha-noi");
  await expect(page.getByTestId("shipping")).toHaveText(/25\.000/);

  // A second of the same product counts: the shop promises "from 2 items", not "2 products".
  await page.goto("/vi/cart");
  await page.getByRole("button", { name: "Tăng số lượng" }).first().click();
  await page.goto("/vi/checkout");
  await fillDelivery(page, "ha-noi");
  await expect(page.getByTestId("shipping")).toHaveText(/Miễn phí/);
});

test("checkout says when the order will arrive, by region @mobile", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  const estimate = page.getByTestId("delivery-estimate");

  // Before a province is chosen it is the nationwide range, not a promise it cannot keep.
  await expect(estimate).toContainText("1–3 ngày");
  await fillContact(page);
  await fillDelivery(page, "ho-chi-minh");
  await expect(estimate).toContainText("1–2 ngày");
  await fillDelivery(page, "ha-noi");
  await expect(estimate).toContainText("2–3 ngày");
});

test("checkout answers the three COD worries @mobile", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  const trust = page.getByTestId("trust-block");
  await expect(trust).toContainText("Nhận hàng rồi mới trả tiền");
  await expect(trust).toContainText("60 ngày");
  await expect(trust.getByRole("link", { name: "Chính sách đổi trả" })).toHaveAttribute("href", "/vi/policies/doi-tra");
  await expect(trust.getByRole("link", { name: "Zalo" })).toHaveAttribute("href", /zalo\.me\/\d+/);
});

test("the delivery and voucher promises are stated before the shopper commits @mobile", async ({ page }) => {
  // On every page, so a visitor who lands on a product from an ad sees them without scrolling.
  await page.goto("/vi");
  await expect(page.getByTestId("promo-bar")).toContainText("Đơn từ 100.000 ₫ giảm 10%, tối đa 12.000 ₫");

  await page.goto("/vi/products/coc-su-trang-350ml");
  await expect(page.getByTestId("product-promises")).toContainText("Miễn ship từ 2 sản phẩm");

  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/cart");
  await expect(page.getByTestId("cart-promises")).toContainText("Miễn ship từ 2 sản phẩm");
});

test("the checkout offers both ways to ask a question @mobile", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  const trust = page.getByTestId("trust-block");
  await expect(trust.getByTestId("trust-zalo")).toHaveAttribute("href", /zalo\.me/);
  await expect(trust.getByTestId("trust-messenger")).toHaveAttribute("href", /^https:\/\/m\.me\/\d+$/);
});

test("Mua ngay goes straight to paying, and still reports the add @mobile", async ({ page }) => {
  const attempted: string[] = [];
  await page.route("**://*.facebook.{net,com}/**", (r) => { attempted.push(r.request().url()); return r.abort(); });
  const queued = () => page.evaluate(() => (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue?.map((a) => String(a[1])) ?? []);

  await page.goto("/vi/products/coc-su-trang-350ml");
  await page.getByRole("button", { name: "Tăng số lượng" }).click();
  await page.getByTestId("buy-now").click();

  // One tap from the product to the payment page, with the chosen quantity carried over.
  await page.waitForURL(/\/vi\/checkout/);
  await expect(page.getByTestId("subtotal")).toContainText("258.000");

  // Skipping the basket must not skip the events the shop buys its traffic on.
  await expect.poll(queued).toContain("AddToCart");
  await expect.poll(queued).toContain("InitiateCheckout");
});

test("the basket is still there for someone buying more than one thing @mobile", async ({ page }) => {
  await addToCart(page, "coc-su-trang-350ml");
  await addToCart(page, "chau-gom-men-mo");
  await page.goto("/vi/cart");
  // Scoped to the page: the cart drawer is mounted too and renders the same lines. Retrying
  // form, because the basket is restored from storage only after hydration.
  await expect(page.locator("main").getByTestId("cart-line")).toHaveCount(2);
});

test("the strongest reasons to buy are on the product page, not behind a link @mobile", async ({ page }) => {
  await page.goto("/vi/products/coc-su-trang-350ml");
  const promises = page.getByTestId("product-promises");
  await expect(promises).toContainText("60 ngày");
  await expect(promises).toContainText("1–3 ngày");

  // And the drawer spells out the terms rather than sending the shopper to another page to find them.
  const returns = page.locator("section[aria-labelledby='details-title'] details", { hasText: "Đổi trả 60 ngày" });
  await returns.locator("summary").click();
  await expect(returns).toContainText("không cần nêu lý do");
});

/**
 * "Mua 2 giảm 40.000, từ cái thứ 3 mỗi cái 71.000." The money, end to end: what the product page
 * promises has to be what the checkout charges, and the voucher must stand down rather than
 * silently fail. The rate is marginal, so the third one must not take back the pair's discount.
 */
test.describe("a quantity offer", () => {
  const LAMP = "den-ngu-mau-mua-nhieu";

  test("is stated on the product page where the shopper decides @mobile", async ({ page }) => {
    await page.goto(`/vi/products/${LAMP}`);
    const offer = page.getByTestId("bulk-offer");
    await expect(offer).toBeVisible();
    await expect(offer).toContainText("Mua 1 cái");
    await expect(offer).toContainText("Mua 2 cái");
    await expect(offer).toContainText("158.000");
    await expect(offer).toContainText("40.000"); // saved on two
    await expect(offer).toContainText("Mua 3 cái");
    await expect(offer).toContainText("229.000");
    await expect(offer).toContainText("68.000"); // saved on three
    // The badge marks the deepest-saving rung; its wording is the owner's, not a measurement.
    await expect(offer).toContainText("Khách hay chọn nhất");
  });

  test("one is the ordinary price; two takes 40.000 off @mobile", async ({ page }) => {
    await addToCart(page, LAMP);
    await page.goto("/vi/checkout");
    await fillContact(page);
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("subtotal")).toContainText("99.000");
    await expect(page.getByTestId("bulk-line")).toBeHidden();

    await page.goto("/vi/cart");
    await page.getByRole("button", { name: "Tăng số lượng" }).first().click();
    await page.goto("/vi/checkout");
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("subtotal")).toContainText("158.000");
    await expect(page.getByTestId("bulk-line")).toBeVisible();
    // Two items, so delivery is free too.
    await expect(page.getByTestId("shipping")).toHaveText(/Miễn phí/);
    await expect(page.getByTestId("total")).toContainText("158.000");
  });

  test("the third one is 71.000 and does not take the pair's discount back @mobile", async ({ page }) => {
    await addToCart(page, LAMP);
    await page.goto("/vi/cart");
    const more = page.getByRole("button", { name: "Tăng số lượng" }).first();
    await more.click();
    await more.click();
    await page.goto("/vi/checkout");
    await fillContact(page);
    await fillDelivery(page, "ha-noi");
    // 158.000 for the pair plus 71.000, not three at a flat rate with the 40.000 given back.
    await expect(page.getByTestId("subtotal")).toContainText("229.000");
    await expect(page.getByTestId("total")).toContainText("229.000");
  });

  /**
   * "Mua thêm cái thứ 4 chỉ 59.000", shown at the checkout to a basket that stopped at three.
   * It must not be reachable any other way: a shopper who picks four on the product page pays
   * the ordinary 300.000, which is the whole reason the offer is worth accepting.
   */
  test.describe("the offer of one more", () => {
    async function threeInTheBasket(page: Page) {
      await addToCart(page, LAMP);
      await page.goto("/vi/cart");
      const more = page.getByRole("button", { name: "Tăng số lượng" }).first();
      await more.click();
      await more.click();
      await page.goto("/vi/checkout");
      await fillContact(page);
      await fillDelivery(page, "ha-noi");
    }

    test("is shown to a basket of three, and takes it to 288.000 @mobile", async ({ page }) => {
      await threeInTheBasket(page);
      const card = page.getByTestId("topup-offer");
      await expect(card).toBeVisible();
      await expect(card).toContainText("59.000");
      // Struck through: 71.000, what a fourth costs by simply raising the quantity -- not the
      // 99.000 shelf price, which nobody in this basket would have paid.
      await expect(card).toContainText("71.000");
      await expect(page.getByTestId("topup-total")).toContainText("288.000");

      await page.getByTestId("topup-add").click();
      await expect(page.getByTestId("total")).toContainText("288.000");
      await expect(page.getByTestId("subtotal")).toContainText("288.000");
      // Taken: the card goes, because the basket is no longer the one it is for.
      await expect(card).toBeHidden();
    });

    test("is not shown to a basket of four, which pays the ordinary price @mobile", async ({ page }) => {
      await addToCart(page, LAMP);
      await page.goto("/vi/cart");
      const more = page.getByRole("button", { name: "Tăng số lượng" }).first();
      await more.click();
      await more.click();
      await more.click();
      await page.goto("/vi/checkout");
      await fillContact(page);
      await fillDelivery(page, "ha-noi");
      await expect(page.getByTestId("topup-offer")).toBeHidden();
      await expect(page.getByTestId("total")).toContainText("300.000");
    });

    test("is not shown to a basket of one or two @mobile", async ({ page }) => {
      await addToCart(page, LAMP);
      await page.goto("/vi/checkout");
      await fillContact(page);
      await fillDelivery(page, "ha-noi");
      await expect(page.getByTestId("topup-offer")).toBeHidden();

      await page.goto("/vi/cart");
      await page.getByRole("button", { name: "Tăng số lượng" }).first().click();
      await page.goto("/vi/checkout");
      await fillDelivery(page, "ha-noi");
      await expect(page.getByTestId("topup-offer")).toBeHidden();
    });

    test("tells Meta the 59.000 it charges for the extra one @mobile", async ({ page }) => {
      await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
      await threeInTheBasket(page);
      await page.getByTestId("topup-add").click();
      await expect.poll(() => page.evaluate(() => {
        const q = (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue ?? [];
        const adds = q.filter((a) => String(a[1]) === "AddToCart");
        return (adds.at(-1)?.[2] as { value?: number } | undefined)?.value ?? null;
      })).toBe(59_000);
    });
  });

  test("stands the voucher down instead of letting it quietly fail @mobile", async ({ page }) => {
    await addToCart(page, LAMP);
    await page.goto("/vi/cart");
    await page.getByRole("button", { name: "Tăng số lượng" }).first().click();
    await page.goto("/vi/checkout");
    await fillContact(page);
    await fillDelivery(page, "ha-noi");

    await expect(page.getByTestId("voucher-superseded")).toBeVisible();
    await expect(page.getByTestId("voucher-apply")).toBeHidden();
    await expect(page.getByTestId("discount")).toBeHidden();
  });

  test("reports the price it will actually charge to Meta @mobile", async ({ page }) => {
    await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
    await page.goto(`/vi/products/${LAMP}`);
    await page.getByRole("button", { name: "Tăng số lượng" }).click();
    await page.getByTestId("add-to-cart").click();
    const value = await page.evaluate(() => {
      const q = (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue ?? [];
      const e = q.find((a) => String(a[1]) === "AddToCart");
      return (e?.[2] as { value?: number } | undefined)?.value;
    });
    // 2 × 79.000, not 2 × 99.000: the shelf price is not what this basket costs.
    expect(value).toBe(158_000);
  });

  test("tells Meta the offer price at checkout too, not the shelf price @mobile", async ({ page }) => {
    await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
    await addToCart(page, LAMP);
    await page.goto("/vi/cart");
    const more = page.getByRole("button", { name: "Tăng số lượng" }).first();
    await more.click();
    await more.click();
    await page.goto("/vi/checkout");
    // The event fires from an effect once the saved cart has hydrated, so poll for it.
    await expect.poll(() => page.evaluate(() => {
      const q = (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue ?? [];
      const e = q.find((a) => String(a[1]) === "InitiateCheckout");
      return (e?.[2] as { value?: number } | undefined)?.value ?? null;
    })).toBe(229_000);
  });
});

/**
 * The clock's "10 viên pin chỉ +15.000", agreed with the owner on 2026-12-18. The sample clock and
 * batteries carry the live SKUs and Sapo variant ids, so this exercises the production rule.
 * Sample delivery to Hà Nội is 25.000 and free from two items.
 */
test.describe("the clock's battery deal", () => {
  const CLOCK = "dong-ho-mau-kem-pin";

  test("ticked on the clock's page, it is in the basket, the checkout and the order @mobile", async ({ page }) => {
    await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
    const queued = () => page.evaluate(() => (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue?.map((a) => String(a[1])) ?? []);

    await page.goto(`/vi/products/${CLOCK}`);
    const deal = page.getByTestId("battery-deal");
    await expect(deal).toContainText("Thêm 10 viên pin AAA Toshiba");
    await expect(deal).toContainText("15.000");
    // Not ticked for them: a COD parcel dearer than the shopper remembers choosing gets refused.
    await expect(page.getByTestId("battery-deal-toggle")).not.toBeChecked();
    await page.getByTestId("battery-deal-toggle").check();
    await page.getByTestId("add-to-cart").click();

    // One AddToCart, for the clock, exactly as before the deal existed.
    await expect.poll(queued).toContain("AddToCart");
    expect((await queued()).filter((e) => e === "AddToCart")).toHaveLength(1);

    const drawer = page.locator("#cart-drawer");
    await expect(drawer.getByTestId("cart-battery-line")).toContainText("10 viên pin AAA Toshiba");
    await expect(drawer).toContainText("162.000"); // 147.000 + 15.000
    await page.keyboard.press("Escape");

    await page.goto("/vi/checkout");
    await fillContact(page);
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("battery-line")).toContainText("15.000");
    await expect(page.getByTestId("battery-line")).toContainText("44.000"); // the shelf price, struck through
    // The batteries do not make it two items: delivery is still charged.
    await expect(page.getByTestId("shipping")).toHaveText(/25\.000/);
    await expect(page.getByTestId("total")).toHaveText(/187\.000/);
    await expect(page.getByTestId("battery-offer")).toHaveCount(0);

    await placeOrder(page);
    await expectOrderConfirmed(page);
    // The confirmation's own summary: both packs, named so the packer knows why they cost less.
    await expect(page.locator("main")).toContainText("187.000");
    await expect(page.locator("main").getByText(/deal kèm đồng hồ/)).toHaveCount(2);
  });

  test("left unticked, the checkout offers it once, and it can be taken off again @mobile", async ({ page }) => {
    await addToCart(page, CLOCK);
    await page.goto("/vi/checkout");
    await fillContact(page);
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("total")).toHaveText(/172\.000/);

    const offer = page.getByTestId("battery-offer");
    await expect(offer).toContainText("Đồng hồ không kèm pin");
    await expect(offer).toContainText("44.000");
    // One offer card at a time: the cross-sell waits while this one is up.
    await expect(page.getByTestId("upsell-offer")).toHaveCount(0);

    await page.getByTestId("battery-add").click();
    await expect(page.getByTestId("battery-line")).toBeVisible();
    await expect(page.getByTestId("total")).toHaveText(/187\.000/);
    await expect(offer).toHaveCount(0);

    await page.getByTestId("battery-remove").click();
    await expect(page.getByTestId("battery-line")).toHaveCount(0);
    await expect(page.getByTestId("total")).toHaveText(/172\.000/);
    await expect(page.getByTestId("battery-offer")).toBeVisible();
  });

  test("is not offered with anything but a clock @mobile", async ({ page }) => {
    await addToCart(page, "coc-su-trang-350ml");
    await page.goto("/vi/checkout");
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("total")).toBeVisible();
    await expect(page.getByTestId("battery-offer")).toHaveCount(0);
    await page.goto("/vi/products/coc-su-trang-350ml");
    await expect(page.getByTestId("battery-deal")).toHaveCount(0);
  });

  test("a second clock ships free, still with one deal of 15.000 @mobile", async ({ page }) => {
    await page.goto(`/vi/products/${CLOCK}`);
    await page.getByTestId("battery-deal-toggle").check();
    await page.getByRole("button", { name: "Tăng số lượng" }).first().click();
    await page.getByTestId("add-to-cart").click();
    await page.keyboard.press("Escape");
    await page.goto("/vi/checkout");
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("shipping")).toHaveText(/Miễn phí/);
    await expect(page.getByTestId("total")).toHaveText(/309\.000/); // 2 × 147.000 + 15.000
  });
});

/**
 * The net promotion agreed with the owner on 2026-12-27: 20.000 off from two nets, and the
 * light-sensor lamp for 89.000 with one. Sample delivery to Hà Nội is 25.000, free from two items.
 */
test.describe("the mosquito-net promotion", () => {
  const NET = "man-ngu-mau-1-be";
  const events = (page: Page, name: string) =>
    page.evaluate((n) => ((window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue ?? []).filter((a) => String(a[1]) === n).map((a) => a[2] as { value?: number; content_ids?: string[] }), name);

  test("two different nets are 20.000 cheaper from basket to order, and Meta is told the same @mobile", async ({ page }) => {
    await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
    await page.goto(`/vi/products/${NET}`);
    const ladder = page.getByTestId("bulk-offer");
    await expect(ladder).toContainText("Mua 2 cái");
    await expect(ladder).toContainText("254.000");
    await expect(ladder).not.toContainText("Khách hay chọn nhất");
    await expect(page.getByTestId("net-mix-note")).toBeVisible();

    await addToCart(page, NET);
    await expect(page.getByTestId("drawer-net-discount")).toHaveCount(0);
    await addToCart(page, "man-ngu-mau-3-be");
    await expect(page.getByTestId("drawer-net-discount")).toContainText("20.000");
    await expect(page.locator("#cart-drawer")).toContainText("292.000"); // 137.000 + 175.000 − 20.000

    await page.goto("/vi/cart");
    await expect(page.getByTestId("discount")).toHaveText(/20\.000/);
    await expect(page.getByTestId("total")).toHaveText(/292\.000/);

    await page.goto("/vi/checkout");
    await fillContact(page);
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("discount")).toHaveText(/20\.000/);
    await expect(page.getByTestId("shipping")).toHaveText(/Miễn phí/);
    await expect(page.getByTestId("total")).toHaveText(/292\.000/);
    await expect(page.getByTestId("voucher-superseded")).toBeVisible();
    await expect.poll(async () => (await events(page, "InitiateCheckout")).map((e) => e.value)).toEqual([292_000]);

    await placeOrder(page);
    await expectOrderConfirmed(page);
    await expect(page.locator("main")).toContainText("292.000");
    await expect.poll(async () => (await events(page, "Purchase")).map((e) => e.value)).toEqual([292_000]);
  });

  test("adding two at once reports the discounted value @mobile", async ({ page }) => {
    await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
    await page.goto(`/vi/products/${NET}`);
    await page.getByRole("button", { name: "Tăng số lượng" }).first().click();
    await page.getByTestId("add-to-cart").click();
    await expect.poll(async () => (await events(page, "AddToCart")).map((e) => e.value)).toEqual([254_000]);
  });

  test("one net is offered the lamp for 89.000, which ships the order free and can be removed @mobile", async ({ page }) => {
    await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
    await addToCart(page, NET);
    await page.goto("/vi/checkout");
    await fillContact(page);
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("total")).toHaveText(/162\.000/); // 137.000 + 25.000

    const offer = page.getByTestId("net-lamp-offer");
    await expect(offer).toContainText("89.000");
    await expect(offer).toContainText("112.000");
    await expect(offer).toContainText("miễn phí ship");
    await expect(page.getByTestId("upsell-offer")).toHaveCount(0);

    await page.getByTestId("net-lamp-add").click();
    await expect(page.getByTestId("net-lamp-line")).toContainText("89.000");
    await expect(page.getByTestId("shipping")).toHaveText(/Miễn phí/);
    await expect(page.getByTestId("total")).toHaveText(/226\.000/);
    await expect(offer).toHaveCount(0);
    await expect.poll(async () => (await events(page, "AddToCart")).at(-1)).toMatchObject({ value: 89_000, content_ids: ["216296538"] });

    await page.getByTestId("net-lamp-remove").click();
    await expect(page.getByTestId("total")).toHaveText(/162\.000/);
    await page.getByTestId("net-lamp-add").click();
    await expect(page.getByTestId("total")).toHaveText(/226\.000/);

    await placeOrder(page);
    await expectOrderConfirmed(page);
    await expect(page.locator("main")).toContainText("deal kèm màn");
    await expect(page.locator("main")).toContainText("226.000");
    await expect.poll(async () => (await events(page, "Purchase")).map((e) => e.value)).toEqual([226_000]);
  });

  test("nothing changes for a basket without a net @mobile", async ({ page }) => {
    await addToCart(page, "coc-su-trang-350ml");
    await page.goto("/vi/checkout");
    await fillDelivery(page, "ha-noi");
    await expect(page.getByTestId("total")).toBeVisible();
    await expect(page.getByTestId("net-lamp-offer")).toHaveCount(0);
    await expect(page.getByTestId("discount")).toHaveCount(0);
  });
});

test("after ordering, the customer is shown where to follow the order and whom to message @mobile", async ({ page }) => {
  await page.route("**://*.facebook.{net,com}/**", (r) => r.abort());
  const purchases = () => page.evaluate(() => (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue?.filter((a) => a[1] === "Purchase").length ?? 0);
  const phone = `09${String(Date.now()).slice(-8)}`;
  await addToCart(page, "coc-su-trang-350ml");
  await page.goto("/vi/checkout");
  await fillContact(page, phone);
  await fillDelivery(page, "ha-noi");
  await placeOrder(page);
  await expectOrderConfirmed(page);
  const ref = (await page.getByTestId("order-ref").textContent())!.trim();

  const card = page.getByTestId("follow-order");
  await expect(card).toContainText("Theo dõi đơn ngay trên web");
  await expect(card).toContainText(ref);
  // The page never prints the whole number, so a screenshot passed around does not give it away.
  await expect(page.locator("main")).not.toContainText(phone);
  await expect(card.locator('[aria-current="step"]')).toHaveText("Chờ xác nhận");
  await expect(card.getByTestId("follow-zalo")).toHaveAttribute("href", /^https:\/\/zalo\.me\/\d{10}$/);
  await expect(card.getByTestId("follow-messenger")).toHaveAttribute("href", /^https:\/\/m\.me\/\d+$/);
  await expect.poll(purchases).toBe(1);

  // One tap to the tracking page, with the number already typed in.
  await card.getByTestId("follow-track").click();
  await expect(page).toHaveURL(/\/vi\/track$/);
  await expect(page.getByLabel("Số điện thoại")).toHaveValue(phone);
  await page.getByRole("button", { name: "Tra cứu", exact: true }).click();
  await expect(page.getByTestId("tracked-order-row").first()).toContainText(ref);
  expect(await purchases()).toBe(1);
});

test("order tracking is in the main menu", async ({ page }) => {
  await page.goto("/vi");
  await page.getByRole("navigation", { name: "Danh mục", exact: true }).getByRole("link", { name: "Tra cứu đơn hàng" }).click();
  await expect(page).toHaveURL(/\/vi\/track$/);
  // The bar must stay on one line at the narrowest width that shows it.
  await page.setViewportSize({ width: 1024, height: 700 });
  for (const l of ["vi", "en"]) {
    await page.goto(`/${l}`);
    await page.evaluate(() => document.fonts.ready);
    const spill = await page.locator("header nav").first().evaluate((n) => n.scrollWidth - n.clientWidth);
    expect(spill).toBeLessThanOrEqual(0);
  }
});

test("order tracking is in the phone menu @mobile-only", async ({ page }) => {
  await page.goto("/vi");
  await page.getByRole("button", { name: "Mở danh mục" }).click();
  await page.locator("#mobile-nav").getByRole("link", { name: "Tra cứu đơn hàng" }).click();
  await expect(page).toHaveURL(/\/vi\/track$/);
});
