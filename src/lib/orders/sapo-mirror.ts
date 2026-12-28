import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { after } from "next/server";
import { commerceMode } from "@/lib/commerce";
import { sapoGet, sapoPostOrder, SapoForbidden, SapoRejected } from "@/lib/commerce/sapo/client";
import { OrderOutcomeUnknownError } from "@/lib/commerce/types";
import type { OrderSavedHook } from "@/lib/checkout/place-order";
import { orderBackendName } from "./index";
import { matchSapoAddress } from "./sapo-address";
import { sheetsOrders } from "./sheets";

/**
 * Copies each web order into Sapo, so staff prepare it there instead of typing it in again.
 *
 * The Google Sheet stays the record of the order. This runs after the customer has their
 * confirmation, and nothing that goes wrong here can reach them or undo the order.
 *
 * Two orders in Sapo for one customer means two parcels, so the rules lean towards "not sent":
 * - Sapo is searched for the order's reference (kept as a tag) before every attempt.
 * - Only orders placed in the last half hour are sent. Older ones are already dealt with by hand.
 * - When the attempts run out it stops for good and says so in the Sheet. A later automatic retry
 *   could land after staff had entered the order themselves.
 */

const FRESH_MS = 30 * 60_000;
/** Waits before each attempt: long enough to outlast a short Sapo outage or rate limit. */
const WAITS_MS = [0, 15_000, 60_000, 180_000];
/** A claim older than this belongs to a process that died before finishing. */
const STALE_MS = 15 * 60_000;
const KEEP_MS = 7 * 24 * 3600_000;

type Saved = Parameters<OrderSavedHook>[0];
type SapoOrder = { id: number; name: string; tags?: string | null; total_price?: number | string };

/** On in live mode when orders go to the Sheet. SAPO_MIRROR_ORDERS=false turns it off without a deploy. */
export function sapoMirrorEnabled(): boolean {
  return commerceMode() === "live" && orderBackendName() === "sheets" && process.env.SAPO_MIRROR_ORDERS?.trim() !== "false";
}

/* ---------------------------------------------------------------- payload */

export function toSapoOrder({ order, note, couponCode }: Saved) {
  const a = order.shippingAddress;
  const place = a ? matchSapoAddress(a.provinceCode, a.ward) : null;
  const goods = order.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  // Worked out from the total rather than added up from each offer: the total is what the customer
  // agreed to pay the courier, so whatever else happens the two must match.
  const discount = goods + order.shippingFee - order.total;
  if (discount < 0) throw new Error("order total is higher than its lines");
  const addressOk = !!place?.wardCode;
  // Same fields as the order tried against the real shop on 2026-12-28 (docs/SAPO_API.md).
  const person = { first_name: order.customerName, phone: order.customerPhone };
  const address = a && place
    ? {
        ...person,
        name: order.customerName,
        address1: a.street,
        ward: place.ward,
        ...(place.wardCode ? { ward_code: place.wardCode } : {}),
        province: place.province,
        ...(place.provinceCode ? { province_code: place.provinceCode } : {}),
        country_code: "VN",
      }
    : null;
  return {
    addressOk,
    body: {
      order: {
        line_items: order.lines.map((l) => ({ variant_id: Number(l.variantId), quantity: l.quantity, price: l.unitPrice })),
        customer: person,
        phone: order.customerPhone,
        ...(address ? { shipping_address: address } : {}),
        shipping_lines: order.shippingFee > 0 ? [{ title: "Giao hàng OVIAN", code: "ovian-zone", price: order.shippingFee }] : [],
        ...(discount > 0 ? { discount_codes: [{ code: couponCode || "KM-WEB", amount: discount, type: "fixed_amount" }] } : {}),
        financial_status: "pending",
        gateway: "COD",
        // Sapo refuses "web" from the API: that name is reserved for its own channels.
        source_name: "ovian-web",
        tags: ["ovian-web", order.ref, ...(addressOk ? [] : ["kiem-tra-dia-chi"])].join(", "),
        note: [note?.trim(), `Đơn web ${order.ref}`, addressOk ? "" : "Kiểm tra lại phường/xã trước khi giao"].filter(Boolean).join("\n"),
      },
    },
  };
}

/* ------------------------------------------------ which orders were handled */

/** ref → state. No customer data: the file only stops an order being sent twice. */
type Ledger = Record<string, { state: "sending" | "sent" | "failed"; at: number }>;
const ledgerPath = () => resolve(/* turbopackIgnore: true */ process.cwd(), dirname(process.env.IDEMPOTENCY_STORE_PATH || ".data/idempotency.json"), "sapo-mirror.json");

let chain: Promise<unknown> = Promise.resolve();
function withLedger<T>(fn: (l: Ledger) => T): Promise<T> {
  const run = async () => {
    let l: Ledger = {};
    try {
      l = JSON.parse(await readFile(ledgerPath(), "utf8")) as Ledger;
    } catch (e) {
      // Missing or damaged: carry on. The search in Sapo is what really prevents a second order.
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.error("[sapo-mirror] ledger unreadable, starting a new one");
    }
    const out = fn(l);
    for (const [k, v] of Object.entries(l)) if (Date.now() - v.at > KEEP_MS) delete l[k];
    const tmp = `${ledgerPath()}.${process.pid}.tmp`;
    await mkdir(dirname(ledgerPath()), { recursive: true });
    await writeFile(tmp, JSON.stringify(l), "utf8");
    await rename(tmp, ledgerPath());
    return out;
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

/** Records the outcome. A failed write must not turn a sent order into a reported failure. */
async function settle(ref: string, state: "sent" | "failed") {
  await withLedger((l) => { l[ref] = { state, at: Date.now() }; }).catch(() => console.error(`[sapo-mirror] ${ref}: could not record "${state}"`));
}

/* ---------------------------------------------------------------- sending */

async function findInSapo(ref: string): Promise<SapoOrder | null> {
  const { orders } = await sapoGet<{ orders: SapoOrder[] }>(`/orders.json?limit=50&tag=${encodeURIComponent(ref)}`);
  // Checked here as well: Sapo ignores filters it does not recognise and returns the latest orders.
  return orders.find((o) => (o.tags ?? "").split(",").some((t) => t.trim() === ref)) ?? null;
}

async function tell(ref: string, text: string) {
  try {
    if (!(await sheetsOrders.noteSapo(ref, text))) console.warn(`[sapo-mirror] ${ref}: the Sheet did not take the note (older Code.gs?)`);
  } catch {
    console.warn(`[sapo-mirror] ${ref}: could not write the note to the Sheet`);
  }
}

const NOT_SENT = "CHƯA VÀO SAPO, cần nhập tay";
/** Sapo never answered: the order may exist, so staff must look before typing it in. */
const UNSURE = "CHƯA RÕ ĐÃ VÀO SAPO CHƯA, tìm mã đơn này trong Sapo trước khi nhập tay";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mirrorToSapo(saved: Saved, waits: readonly number[] = WAITS_MS): Promise<"sent" | "failed" | "skipped"> {
  const { order } = saved;
  const { ref } = order;
  if (!sapoMirrorEnabled() || order.simulated || order.fulfillment !== "delivery") return "skipped";
  if (!(Date.now() - Date.parse(order.createdAt) < FRESH_MS)) return "skipped";

  const claim = await withLedger((l) => {
    const abandoned = Object.keys(l).filter((k) => l[k]!.state === "sending" && Date.now() - l[k]!.at > STALE_MS);
    for (const k of abandoned) l[k] = { state: "failed", at: Date.now() };
    if (l[ref]) return { mine: false, abandoned };
    l[ref] = { state: "sending", at: Date.now() };
    return { mine: true, abandoned };
  }).catch(() => null);
  if (!claim) {
    console.error(`[sapo-mirror] ${ref}: could not claim the order, not sending`);
    await tell(ref, NOT_SENT);
    return "failed";
  }
  const { mine, abandoned } = claim;
  // Left behind by a restart half way through. Report them; do not send them this late.
  for (const old of abandoned) {
    const hit = await findInSapo(old).catch(() => undefined);
    await tell(old, hit ? `đã vào, đơn ${hit.name}` : hit === null ? NOT_SENT : UNSURE);
  }
  if (!mine) return "skipped";

  let unsure = false;
  for (const wait of waits) {
    if (wait) await sleep(wait);
    try {
      let created = await findInSapo(ref);
      unsure = false;
      const { body, addressOk } = toSapoOrder(saved);
      created ??= (await sapoPostOrder<{ order: SapoOrder }>("/orders.json", body)).order;
      const wrongTotal = created.total_price !== undefined && Math.round(Number(created.total_price)) !== order.total;
      if (wrongTotal) console.error(`[sapo-mirror] ${ref}: total ${order.total} became ${created.total_price} in Sapo`);
      await settle(ref, "sent");
      await tell(ref, [`đã vào, đơn ${created.name}`, wrongTotal ? "SAI TỔNG TIỀN, sửa trước khi giao" : "", addressOk ? "" : "kiểm tra lại phường/xã"].filter(Boolean).join(". "));
      return "sent";
    } catch (e) {
      // Names only: the message of an unexpected error could carry customer data.
      console.error(`[sapo-mirror] ${ref}: attempt failed (${e instanceof Error ? e.name : "error"})`);
      if (e instanceof OrderOutcomeUnknownError) unsure = true;
      // Wrong data or a missing permission will not fix itself in four minutes.
      if (e instanceof SapoRejected || e instanceof SapoForbidden) break;
    }
  }
  await settle(ref, "failed");
  await tell(ref, unsure ? UNSURE : NOT_SENT);
  return "failed";
}

/** For route handlers: sends the order once the customer has been answered. */
export const sendToSapoLater: OrderSavedHook = (saved) => {
  if (!sapoMirrorEnabled()) return;
  after(() => mirrorToSapo(saved).catch((e) => console.error(`[sapo-mirror] ${saved.order.ref}: ${e instanceof Error ? e.name : "error"}`)));
};
