import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetSyncState, readState, sapoStatusSyncEnabled, startSapoStatusSync, syncSapoStatus, type SapoOrderState } from "@/lib/orders/sapo-status";
import { loadAppsScript } from "./apps-script-harness";

const SECRET = "test-secret-0123456789abcdefghij";
const ENV: Record<string, string> = {
  COMMERCE_MODE: "live", ORDERS_ENABLED: "true", ORDER_BACKEND: "sheets",
  GOOGLE_SHEETS_WEBAPP_URL: "https://script.google.com/macros/s/TEST/exec", GOOGLE_SHEETS_SECRET: SECRET,
  SAPO_STORE_DOMAIN: "test-shop.mysapo.net", SAPO_API_KEY: "k", SAPO_API_SECRET: "s",
};
const saved: Record<string, string | undefined> = {};
let gs: ReturnType<typeof loadAppsScript>;
let sapo: (SapoOrderState & { modified_on: string })[];
let sheetCalls: number;
let writesToSapo: number;
let sheetDown: boolean;

beforeEach(() => {
  for (const k of [...Object.keys(ENV), "SAPO_MIRROR_ORDERS", "SAPO_SYNC_STATUS"]) saved[k] = process.env[k];
  Object.assign(process.env, ENV);
  delete process.env.SAPO_MIRROR_ORDERS;
  delete process.env.SAPO_SYNC_STATUS;
  forgetSyncState();
  gs = loadAppsScript(SECRET);
  gs.api.setup();
  sapo = []; sheetCalls = 0; writesToSapo = 0; sheetDown = false;
  vi.stubGlobal("fetch", async (url: string, init: { method?: string; body: string }) => {
    if (!String(url).includes("mysapo.net")) {
      sheetCalls++;
      if (sheetDown) throw new Error("network");
      return gs.fetch(url, init);
    }
    if (init.method && init.method !== "GET") writesToSapo++;
    const q = new URL(url).searchParams;
    const min = q.get("modified_on_min");
    const tag = q.get("tag")!;
    const hit = sapo.filter((o) => (o.tags ?? "").split(", ").includes(tag) && (!min || Date.parse(o.modified_on) >= Date.parse(min)));
    const page = Number(q.get("page") ?? 1), limit = Number(q.get("limit"));
    return new Response(JSON.stringify({ orders: hit.slice((page - 1) * limit, page * limit) }), { status: 200 });
  });
});
afterEach(() => {
  expect(writesToSapo).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
});

let n = 0;
/** Places an order in the (real) script and returns its reference. */
function order(): string {
  const r = gs.post({ secret: SECRET, action: "create", payload: {
    checkoutId: `3b241101-e2bb-4255-8caf-${String(++n).padStart(12, "0")}`, locale: "vi", fulfillment: "delivery", payment: "cod",
    customer: { fullName: "Nguyễn Văn A", phone: `09${String(10_000_000 + n)}` },
    address: { provinceCode: "ho-chi-minh", provinceName: "TP. Hồ Chí Minh", ward: "Phường Bình Tân", street: "12 Ngõ 34" },
    lines: [{ variantId: "1", productId: "1", sku: "S", name: "Đèn", variantTitle: "", quantity: 1, unitPrice: 112_000, lineTotal: 112_000 }],
    couponCode: null, subtotal: 112_000, discount: 0, shippingFee: 5_000, total: 117_000, note: "",
  } });
  return r.order.ref as string;
}
const ship = (shipment_status: string, over = {}) => ({ status: "success", shipment_status, tracking_company: "Chuẩn", tracking_number: "SPXVN06123456789C", created_on: "2026-12-30T00:00:00Z", ...over });
let id = 0;
const put = (ref: string, over: Partial<(typeof sapo)[number]> = {}) => {
  const o = { id: ++id, tags: `ovian-web, ${ref}`, created_on: "2026-12-29T00:00:00Z", modified_on: new Date().toISOString(), cancelled_on: null, financial_status: "pending", fulfillments: [], ...over };
  sapo.push(o);
  return o;
};
const cell = (ref: string, h: string) => gs.rows.find((r) => r[gs.col("Mã đơn")] === ref)![gs.col(h)];
const setCell = (ref: string, h: string, v: unknown) => { gs.rows.find((r) => r[gs.col("Mã đơn")] === ref)![gs.col(h)] = v; };

describe("from Sapo's fields to the Sheet's status", () => {
  const o = (over: Partial<SapoOrderState>): SapoOrderState => ({ id: 1, tags: "ovian-web, OV00001", ...over });

  it("says nothing until staff create the shipment, although Sapo already calls the order confirmed", () => {
    expect(readState(o({}))).toBeNull();
    expect(readState(o({ fulfillments: [ship("cancelled", { status: "cancelled" })] }))).toBeNull();
  });
  it.each([
    ["wait_to_confirm", "confirmed"], ["pending", "confirmed"], ["picked_up", "shipping"], ["delivering", "shipping"],
    ["retry_delivery", "shipping"], ["returning", "shipping"], ["delivered", "completed"], ["returned", "cancelled"], ["something new", "confirmed"],
  ])("%s → %s", (from, to) => {
    expect(readState(o({ fulfillments: [ship(from)] }))).toMatchObject({ status: to, carrier: "SPX", trackingNumber: "SPXVN06123456789C" });
  });
  it("tells a cancelled order from a returned parcel", () => {
    expect(readState(o({ cancelled_on: "2026-12-30T00:00:00Z" }))).toMatchObject({ status: "cancelled", reason: "cancelled" });
    expect(readState(o({ cancelled_on: "2026-12-30T00:00:00Z", fulfillments: [ship("returned")] }))).toMatchObject({ status: "cancelled", reason: "returned" });
  });
  it("counts money as collected only when delivered and fully paid", () => {
    expect(readState(o({ financial_status: "paid", fulfillments: [ship("delivered")] }))!.paid).toBe(true);
    expect(readState(o({ financial_status: "partially_paid", fulfillments: [ship("delivered")] }))!.paid).toBe(false);
    expect(readState(o({ financial_status: "paid", fulfillments: [ship("delivering")] }))!.paid).toBe(false);
  });
  it("uses the newest shipment and does not write a service name as the carrier", () => {
    expect(readState(o({ fulfillments: [ship("pending", { tracking_number: "111", created_on: "2026-12-29T00:00:00Z" }), ship("picked_up", { tracking_number: "222" })] })))
      .toMatchObject({ status: "shipping", trackingNumber: "222", carrier: null });
  });
});

describe("the Sheet follows Sapo", () => {
  it("walks an order from new to paid, and the tracking page's data follows", async () => {
    const ref = order();
    const o = put(ref);
    await syncSapoStatus();
    expect(cell(ref, "Trạng thái")).toBe("Mới");
    for (const [state, label] of [["pending", "Đã xác nhận"], ["picked_up", "Đang giao"], ["delivering", "Đang giao"], ["delivered", "Hoàn tất"]] as const) {
      o.fulfillments = [ship(state)];
      await syncSapoStatus();
      expect(cell(ref, "Trạng thái")).toBe(label);
    }
    expect(cell(ref, "Đã thu tiền")).toBe(false);
    o.financial_status = "paid";
    await syncSapoStatus();
    expect(cell(ref, "Đã thu tiền")).toBe(true);
    expect(gs.post({ secret: SECRET, action: "get", payload: { ref } }).order).toMatchObject({ status: "completed", paid: true, carrier: "SPX", trackingNumber: "SPXVN06123456789C" });
  });

  it("does not call the Sheet when nothing changed, and leaves other orders and columns alone", async () => {
    const [a, b] = [order(), order()];
    put(a, { fulfillments: [ship("pending")] });
    const before = [...gs.rows.find((r) => r[gs.col("Mã đơn")] === b)!];
    const rowA = [...gs.rows.find((r) => r[gs.col("Mã đơn")] === a)!];
    expect(await syncSapoStatus()).toBe(1);
    const calls = sheetCalls;
    expect(await syncSapoStatus()).toBe(0);
    expect(sheetCalls).toBe(calls);
    expect(gs.rows.find((r) => r[gs.col("Mã đơn")] === b)).toEqual(before);
    const touched = gs.rows.find((r) => r[gs.col("Mã đơn")] === a)!.flatMap((v, i) => (v === rowA[i] ? [] : [gs.api.HEADERS[i]]));
    expect(touched).toEqual(["Trạng thái", "Đơn vị vận chuyển", "Mã vận đơn"]);
  });

  it("never overrules staff: own cancellation, later status, ticked payment, own reason", async () => {
    const [cancelled, done, reason] = [order(), order(), order()];
    setCell(cancelled, "Trạng thái", "Đã huỷ");
    setCell(done, "Trạng thái", "Hoàn tất");
    setCell(done, "Đã thu tiền", true);
    setCell(reason, "Lý do huỷ / hoàn", "Khách báo nhầm số");
    put(cancelled, { fulfillments: [ship("delivering")] });
    put(done, { fulfillments: [ship("pending")] });
    put(reason, { cancelled_on: "2026-12-30T00:00:00Z" });
    await syncSapoStatus();
    expect(cell(cancelled, "Trạng thái")).toBe("Đã huỷ");
    expect(cell(cancelled, "Mã vận đơn")).toBe("");
    expect(cell(done, "Trạng thái")).toBe("Hoàn tất");
    expect(cell(done, "Đã thu tiền")).toBe(true);
    expect(cell(reason, "Trạng thái")).toBe("Đã huỷ");
    expect(cell(reason, "Lý do huỷ / hoàn")).toBe("Khách báo nhầm số");
  });

  it("writes why an order ended, and lets a copy made in Sapo take over", async () => {
    const [ref, back] = [order(), order()];
    const old = put(ref);
    put(back, { cancelled_on: "2026-12-30T00:00:00Z", fulfillments: [ship("returned")] });
    await syncSapoStatus();
    old.cancelled_on = "2026-12-30T00:00:00Z";
    await syncSapoStatus();
    expect(cell(ref, "Lý do huỷ / hoàn")).toBe("Huỷ trên Sapo");
    expect(cell(back, "Lý do huỷ / hoàn")).toBe("Hàng hoàn về");
    put(ref, { created_on: "2026-12-30T01:00:00Z", fulfillments: [ship("pending")] });
    await syncSapoStatus();
    expect(cell(ref, "Trạng thái")).toBe("Đã xác nhận");
    expect(cell(ref, "Lý do huỷ / hoàn")).toBe("");
  });

  it("looks for an older live copy before calling an order cancelled", async () => {
    const ref = order();
    await syncSapoStatus();
    put(ref, { modified_on: "2026-11-01T00:00:00Z", created_on: "2026-11-01T00:00:00Z", fulfillments: [ship("delivering")] });
    put(ref, { cancelled_on: "2026-12-30T00:00:00Z" });
    await syncSapoStatus();
    expect(cell(ref, "Trạng thái")).toBe("Đang giao");
  });

  it("ignores orders without a web reference and reads every page", async () => {
    for (let i = 0; i < 260; i++) sapo.push({ id: ++id, tags: "ovian-web", modified_on: new Date().toISOString(), fulfillments: [ship("pending")] });
    const ref = order();
    put(ref, { fulfillments: [ship("pending")] });
    expect(await syncSapoStatus()).toBe(1);
    expect(cell(ref, "Trạng thái")).toBe("Đã xác nhận");
  });

  it("keeps an all-digit tracking number as text", async () => {
    const ref = order();
    put(ref, { fulfillments: [ship("pending", { tracking_number: "0012345678901234567", tracking_company: "Giao hàng nhanh" })] });
    await syncSapoStatus();
    expect(cell(ref, "Mã vận đơn")).toBe("0012345678901234567");
    expect(cell(ref, "Đơn vị vận chuyển")).toBe("GHN");
  });
});

describe("when something is down", () => {
  it.each(["network", "a customer order holding the lock"])("tries the same change again after %s", async (why) => {
    const ref = order();
    put(ref, { fulfillments: [ship("pending")] });
    if (why === "network") sheetDown = true; else gs.lock.busy = true;
    await expect(syncSapoStatus()).rejects.toThrow();
    sheetDown = false; gs.lock.busy = false;
    expect(await syncSapoStatus()).toBe(1);
    expect(cell(ref, "Trạng thái")).toBe("Đã xác nhận");
  });

  it("refuses a caller without the secret", () => {
    const ref = order();
    expect(gs.post({ secret: "x".repeat(32), action: "status", payload: { updates: [{ ref, status: "completed" }] } })).toEqual({ ok: false, error: "unauthorized" });
    expect(cell(ref, "Trạng thái")).toBe("Mới");
  });

  it("the timer survives a failed round and says so once", async () => {
    vi.useFakeTimers();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    const ref = order();
    put(ref, { fulfillments: [ship("pending")] });
    sheetDown = true;
    startSapoStatusSync();
    await vi.advanceTimersByTimeAsync(20_000 + 10 * 60_000);
    expect(err).toHaveBeenCalledTimes(1);
    sheetDown = false;
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(cell(ref, "Trạng thái")).toBe("Đã xác nhận");
    vi.clearAllTimers();
  });
});

it("is off for test servers, in mock mode and when switched off", () => {
  expect(sapoStatusSyncEnabled()).toBe(true);
  for (const [k, v] of [["ORDERS_ENABLED", "false"], ["COMMERCE_MODE", "mock"], ["SAPO_MIRROR_ORDERS", "false"], ["SAPO_SYNC_STATUS", "false"]] as const) {
    const was = process.env[k];
    process.env[k] = v;
    expect(sapoStatusSyncEnabled()).toBe(false);
    if (was === undefined) delete process.env[k]; else process.env[k] = was;
  }
});
