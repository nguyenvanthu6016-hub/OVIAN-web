import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mirrorToSapo, sapoMirrorEnabled, toSapoOrder } from "@/lib/orders/sapo-mirror";
import { sheetsOrders } from "@/lib/orders/sheets";
import type { CreateOrderInput, Order } from "@/lib/commerce/types";
import { loadAppsScript } from "./apps-script-harness";

const SECRET = "test-secret-0123456789abcdefghij";
const ENV: Record<string, string> = {
  COMMERCE_MODE: "live", ORDERS_ENABLED: "true", ORDER_BACKEND: "sheets",
  GOOGLE_SHEETS_WEBAPP_URL: "https://script.google.com/macros/s/TEST/exec", GOOGLE_SHEETS_SECRET: SECRET,
  SAPO_STORE_DOMAIN: "test-shop.mysapo.net", SAPO_API_KEY: "k", SAPO_API_SECRET: "s",
};
interface Sent { line_items: { variant_id: number; quantity: number; price: number }[]; shipping_lines: { price: number }[]; discount_codes?: { code: string; amount: number }[]; tags: string; note: string; shipping_address?: Record<string, string> }
type Reply = "ok" | "timeout" | "timeout-but-saved" | "wrong-total" | number;

let gs: ReturnType<typeof loadAppsScript>;
/** Orders held by the fake Sapo, and every order POST it received. */
let held: { id: number; name: string; tags: string; total_price: number }[];
let posts: Sent[];
let replies: Reply[];
let searchFails: boolean;
let dir: string;
const saved: Record<string, string | undefined> = {};

const totalOf = (o: Sent) =>
  o.line_items.reduce((s, l) => s + l.price * l.quantity, 0) + o.shipping_lines.reduce((s, l) => s + l.price, 0) - (o.discount_codes ?? []).reduce((s, d) => s + d.amount, 0);
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  for (const k of [...Object.keys(ENV), "SAPO_MIRROR_ORDERS", "IDEMPOTENCY_STORE_PATH"]) saved[k] = process.env[k];
  Object.assign(process.env, ENV);
  delete process.env.SAPO_MIRROR_ORDERS;
  dir = mkdtempSync(join(tmpdir(), "ovian-mirror-"));
  process.env.IDEMPOTENCY_STORE_PATH = join(dir, "store.json");
  gs = loadAppsScript(SECRET);
  gs.api.setup();
  held = []; posts = []; replies = []; searchFails = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: { method?: string; body: string }) => {
    if (!String(url).includes("mysapo.net")) return gs.fetch(url, init);
    if (init.method !== "POST") {
      if (searchFails) return reply({}, 403);
      return reply({ orders: held }); // like Sapo with an unknown filter: everything comes back
    }
    const o = (JSON.parse(init.body) as { order: Sent }).order;
    posts.push(o);
    const how = replies.shift() ?? "ok";
    if (typeof how === "number") return reply({}, how);
    if (how === "timeout") throw new Error("timeout");
    const made = { id: held.length + 1, name: `#${900 + held.length}`, tags: o.tags, total_price: totalOf(o) + (how === "wrong-total" ? 1000 : 0) };
    held.push(made);
    if (how === "timeout-but-saved") throw new Error("timeout");
    return reply({ order: made }, 201);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
});

const line = (over = {}) => ({ variantId: "111", productId: "1", sku: "S1", name: "Màn", variantTitle: "Trắng", quantity: 2, unitPrice: 137_000, lineTotal: 274_000, ...over });
let n = 0;
const place = (over: Partial<CreateOrderInput> = {}): Promise<Order> =>
  sheetsOrders.createOrder({
    checkoutId: `3b241101-e2bb-4255-8caf-${String(++n).padStart(12, "0")}`, locale: "vi", lines: [line()], fulfillment: "delivery", payment: "cod",
    customer: { fullName: "Nguyễn Văn A", phone: "0912345678" },
    shippingAddress: { fullName: "Nguyễn Văn A", phone: "0912345678", provinceCode: "ho-chi-minh", ward: "Phường Bình Tân", street: "12 Ngõ 34" },
    pickupStoreId: null, couponCode: "MUA2MAN", subtotal: 274_000, discount: 20_000, shippingFee: 0, total: 254_000, ...over,
  } as CreateOrderInput);
const staffNote = (row = 1) => String(gs.rows[row]![gs.col("Ghi chú nội bộ")] ?? "");
const fast = [0, 0, 0, 0];

describe("sending a web order to Sapo", () => {
  it("copies customer, address, lines and money, then writes Sapo's number in the Sheet", async () => {
    const order = await place();
    expect(await mirrorToSapo({ order, note: "Gọi trước", couponCode: "MUA2MAN" }, fast)).toBe("sent");
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      line_items: [{ variant_id: 111, quantity: 2, price: 137_000 }],
      discount_codes: [{ code: "MUA2MAN", amount: 20_000, type: "fixed_amount" }],
      source_name: "ovian-web", gateway: "COD", financial_status: "pending", phone: "0912345678",
      shipping_address: { name: "Nguyễn Văn A", phone: "0912345678", address1: "12 Ngõ 34", ward: "Phường Bình Tân", ward_code: "202759", province_code: "2029" },
    });
    expect(posts[0]!.note).toBe(`Gọi trước\nĐơn web ${order.ref}`);
    expect(staffNote()).toBe("Sapo: đã vào, đơn #900");
  });

  it.each([
    ["one item with delivery fee", { lines: [line({ quantity: 1, lineTotal: 137_000 })], subtotal: 137_000, discount: 0, shippingFee: 5_000, total: 142_000 }],
    ["coupon", { lines: [line({ quantity: 1, unitPrice: 112_000, lineTotal: 112_000 })], subtotal: 112_000, discount: 11_200, shippingFee: 5_000, total: 105_800 }],
    ["quantity price kept as a line discount", { lines: [line({ quantity: 3, unitPrice: 112_000, bulkDiscount: 69_000, lineTotal: 267_000 })], subtotal: 267_000, discount: 0, shippingFee: 0, total: 267_000 }],
    ["clock with the two battery packs", { lines: [line({ quantity: 1, unitPrice: 147_000, lineTotal: 147_000 }), line({ variantId: "6", quantity: 1, unitPrice: 8_000, lineTotal: 8_000 }), line({ variantId: "4", quantity: 1, unitPrice: 7_000, lineTotal: 7_000 })], subtotal: 162_000, discount: 0, shippingFee: 5_000, total: 167_000 }],
  ])("the courier collects exactly the total the customer saw: %s", async (_name, over) => {
    const order = await place(over as Partial<CreateOrderInput>);
    const sent = toSapoOrder({ order }).body.order as unknown as Sent;
    expect(totalOf(sent)).toBe(order.total);
  });

  it("flags a ward it cannot match, in Sapo and in the Sheet, without guessing a code", async () => {
    const order = await place({ shippingAddress: { fullName: "A B", phone: "0912345678", provinceCode: "ho-chi-minh", ward: "gần chợ Bà Hom", street: "12" } });
    await mirrorToSapo({ order }, fast);
    expect(posts[0]!.shipping_address).toMatchObject({ ward: "gần chợ Bà Hom", province_code: "2029" });
    expect(posts[0]!.shipping_address).not.toHaveProperty("ward_code");
    expect(posts[0]!.tags).toContain("kiem-tra-dia-chi");
    expect(staffNote()).toContain("kiểm tra lại phường/xã");
  });

  it("warns when Sapo's total differs", async () => {
    replies = ["wrong-total"];
    await mirrorToSapo({ order: await place() }, fast);
    expect(staffNote()).toContain("SAI TỔNG TIỀN");
  });
});

describe("never two orders in Sapo", () => {
  it("a timeout that did save the order is found again, not repeated", async () => {
    replies = ["timeout-but-saved"];
    expect(await mirrorToSapo({ order: await place() }, fast)).toBe("sent");
    expect(posts).toHaveLength(1);
    expect(held).toHaveLength(1);
  });

  it("the same order handed over several times at once is sent once", async () => {
    const order = await place();
    const r = await Promise.all([1, 2, 3].map(() => mirrorToSapo({ order }, fast)));
    expect(r.sort()).toEqual(["sent", "skipped", "skipped"]);
    expect(held).toHaveLength(1);
  });

  it("does not take someone else's order for this one", async () => {
    held.push({ id: 5, name: "#5", tags: "ovian-web, OV000011", total_price: 1 });
    await mirrorToSapo({ order: await place() }, fast);
    expect(posts).toHaveLength(1);
  });

  it("does not send if it cannot look first", async () => {
    searchFails = true;
    expect(await mirrorToSapo({ order: await place() }, fast)).toBe("failed");
    expect(posts).toHaveLength(0);
    expect(staffNote()).toContain("CHƯA VÀO SAPO");
  });

  it("leaves old orders alone: staff have dealt with them", async () => {
    const order = await place();
    expect(await mirrorToSapo({ order: { ...order, createdAt: new Date(Date.now() - 3600_000).toISOString() } }, fast)).toBe("skipped");
    expect(posts).toHaveLength(0);
  });

  it("after giving up it stays given up, so a hand-entered order is not doubled", async () => {
    replies = [500, 500, 500, 500];
    const order = await place();
    expect(await mirrorToSapo({ order }, fast)).toBe("failed");
    expect(await mirrorToSapo({ order }, fast)).toBe("skipped");
    expect(posts).toHaveLength(4);
  });
});

describe("when Sapo is down", () => {
  it("tries again after a short outage", async () => {
    replies = [429, "ok"];
    expect(await mirrorToSapo({ order: await place() }, fast)).toBe("sent");
  });

  it("stops at once when Sapo refuses the order, and says so in the Sheet", async () => {
    replies = [422];
    expect(await mirrorToSapo({ order: await place() }, fast)).toBe("failed");
    expect(posts).toHaveLength(1);
    expect(staffNote()).toBe("Sapo: CHƯA VÀO SAPO, cần nhập tay");
  });

  it("asks staff to look first when Sapo never answered", async () => {
    replies = ["timeout", "timeout", "timeout", "timeout"];
    await mirrorToSapo({ order: await place() }, fast);
    expect(staffNote()).toContain("tìm mã đơn này trong Sapo trước khi nhập tay");
  });

  it("reports an order cut off by a server restart, and does not send it late", async () => {
    const lost = await place();
    writeFileSync(join(dir, "sapo-mirror.json"), JSON.stringify({ [lost.ref]: { state: "sending", at: Date.now() - 3600_000 } }));
    await mirrorToSapo({ order: await place() }, fast);
    expect(staffNote(1)).toContain("CHƯA VÀO SAPO");
    expect(staffNote(2)).toContain("đã vào");
    expect(posts).toHaveLength(1);
  });

  it("carries on past a damaged record file", async () => {
    writeFileSync(join(dir, "sapo-mirror.json"), "{oops");
    expect(await mirrorToSapo({ order: await place() }, fast)).toBe("sent");
  });

  it("an order sent is still sent when the Sheet runs the older script", async () => {
    const order = await place();
    vi.spyOn(sheetsOrders, "noteSapo").mockResolvedValue(false);
    expect(await mirrorToSapo({ order }, fast)).toBe("sent");
  });
});

describe("the Sheet's staff note", () => {
  it("keeps what staff wrote and replaces only its own line", async () => {
    const order = await place();
    gs.rows[1]![gs.col("Ghi chú nội bộ")] = "Khách quen";
    await sheetsOrders.noteSapo(order.ref, "CHƯA VÀO SAPO");
    await sheetsOrders.noteSapo(order.ref, "đã vào, đơn #9");
    expect(staffNote()).toBe("Sapo: đã vào, đơn #9\nKhách quen");
    expect(await sheetsOrders.noteSapo("OV99999", "x")).toBe(false);
  });
});

describe("when it runs", () => {
  it("only live, only with the Sheet, and off when told", () => {
    expect(sapoMirrorEnabled()).toBe(true);
    process.env.SAPO_MIRROR_ORDERS = "false";
    expect(sapoMirrorEnabled()).toBe(false);
    delete process.env.SAPO_MIRROR_ORDERS;
    process.env.ORDER_BACKEND = "sapo";
    expect(sapoMirrorEnabled()).toBe(false);
    process.env.ORDER_BACKEND = "sheets";
    process.env.COMMERCE_MODE = "mock";
    expect(sapoMirrorEnabled()).toBe(false);
  });

  it("keeps no customer data in its file or the logs", async () => {
    replies = [500, "ok"];
    await mirrorToSapo({ order: await place(), note: "bí mật" }, fast);
    const seen = readFileSync(join(dir, "sapo-mirror.json"), "utf8") + JSON.stringify([...vi.mocked(console.error).mock.calls, ...vi.mocked(console.warn).mock.calls]);
    for (const s of ["Nguyễn", "0912345678", "Ngõ 34", "bí mật"]) expect(seen).not.toContain(s);
  });
});
