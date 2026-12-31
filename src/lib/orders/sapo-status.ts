import "server-only";
import { sapoGet } from "@/lib/commerce/sapo/client";
import { sapoMirrorEnabled } from "./sapo-mirror";
import { sheetsOrders, type StatusUpdate } from "./sheets";

/**
 * Carries the progress of each web order from Sapo back to the Google Sheet, which is what the
 * tracking page reads. One way only: nothing here writes to Sapo.
 *
 * Polling rather than webhooks: Sapo's signature header is undocumented, and a missed webhook would
 * leave an order wrong for good, while a missed round is made up by the next one.
 *
 * Every rule about not overwriting staff lives in Code.gs, next to the cells it protects.
 */

const EVERY_MS = 5 * 60_000;
const FIRST_AFTER_MS = 20_000;
/** After a restart everything recent is compared once; the Sheet ignores what it already shows. */
const FIRST_WINDOW_MS = 45 * 24 * 3600_000;
/** Overlap between rounds, for clocks that disagree and orders changed while a round was running. */
const OVERLAP_MS = 10 * 60_000;
const PAGE = 250;
const MAX_PAGES = 20;
const BATCH = 50;

interface SapoFulfillment {
  status?: string | null;
  shipment_status?: string | null;
  tracking_company?: string | null;
  tracking_number?: string | null;
  created_on?: string | null;
}
/** Only the fields used. Sapo sends the customer's details too; they are never kept or logged. */
export interface SapoOrderState {
  id: number;
  tags?: string | null;
  created_on?: string | null;
  cancelled_on?: string | null;
  financial_status?: string | null;
  fulfillments?: SapoFulfillment[] | null;
}

/** SAPO_SYNC_STATUS=false turns it off. ORDERS_ENABLED keeps a test server away from the real Sheet. */
export function sapoStatusSyncEnabled(): boolean {
  return sapoMirrorEnabled() && process.env.ORDERS_ENABLED === "true" && process.env.SAPO_SYNC_STATUS?.trim() !== "false";
}

/* ---------------------------------------------------------------- reading Sapo */

const refOf = (o: SapoOrderState) => (o.tags ?? "").split(",").map((t) => t.trim()).find((t) => /^OV\d{5,}$/.test(t)) ?? null;

/** Names as they appear in the Sheet's list. Sapo sometimes puts the service ("Chuẩn") here instead. */
const CARRIERS: [RegExp, string][] = [
  [/spx|shopee/i, "SPX"], [/ghn|giao hàng nhanh/i, "GHN"], [/ghtk|tiết kiệm/i, "GHTK"], [/viettel/i, "Viettel Post"],
  [/j&t/i, "J&T Express"], [/ninja/i, "Ninja Van"], [/vnpost|vietnam post/i, "VNPost"], [/ahamove/i, "Ahamove"],
];
function carrierOf(f: SapoFulfillment): string | null {
  const text = `${f.tracking_company ?? ""} ${/^SPX/i.test(f.tracking_number ?? "") ? "SPX" : ""}`;
  return CARRIERS.find(([re]) => re.test(text))?.[1] ?? null;
}

/**
 * What the Sheet should say, or null while there is nothing to report.
 *
 * Sapo marks an API order "confirmed" the moment it arrives, so that cannot mean staff approved it.
 * Creating the shipment is the first thing only staff do.
 */
export function readState(o: SapoOrderState): Omit<StatusUpdate, "ref"> | null {
  const shipments = (o.fulfillments ?? []).filter((f) => f.status !== "cancelled");
  const f = shipments.sort((a, b) => Date.parse(b.created_on ?? "") - Date.parse(a.created_on ?? ""))[0];
  const cameBack = f?.shipment_status === "returned";
  if (!f && !o.cancelled_on) return null;

  let status: StatusUpdate["status"];
  if (cameBack || o.cancelled_on) status = "cancelled";
  else if (f!.shipment_status === "delivered") status = "completed";
  else if (["picked_up", "delivering", "retry_delivery", "returning"].includes(f!.shipment_status ?? "")) status = "shipping";
  else status = "confirmed";

  return {
    status,
    reason: cameBack ? "returned" : o.cancelled_on ? "cancelled" : null,
    paid: status === "completed" && o.financial_status === "paid",
    carrier: f ? carrierOf(f) : null,
    trackingNumber: f?.tracking_number?.trim() || null,
  };
}

/** Staff may cancel an order in Sapo and copy it: the live copy speaks for the reference. */
function current(orders: SapoOrderState[]): SapoOrderState {
  const alive = orders.filter((o) => !o.cancelled_on);
  return (alive.length ? alive : orders).reduce((a, b) => (Date.parse(b.created_on ?? "") > Date.parse(a.created_on ?? "") ? b : a));
}

async function changedSince(since: Date): Promise<SapoOrderState[]> {
  const out: SapoOrderState[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { orders } = await sapoGet<{ orders: SapoOrderState[] }>(
      `/orders.json?limit=${PAGE}&page=${page}&tag=ovian-web&modified_on_min=${encodeURIComponent(since.toISOString())}`,
    );
    out.push(...orders);
    if (orders.length < PAGE) break;
  }
  return out;
}

/* ---------------------------------------------------------------- one round */

/** What the Sheet was last told about each order, so an unchanged order costs no call. */
const told = new Map<string, string>();
let since: Date | null = null;

export async function syncSapoStatus(): Promise<number> {
  const startedAt = Date.now();
  const first = since === null;
  const byRef = new Map<string, SapoOrderState[]>();
  // The tag is checked again in refOf: Sapo ignores filters it does not recognise.
  for (const o of await changedSince(since ?? new Date(startedAt - FIRST_WINDOW_MS))) {
    const ref = refOf(o);
    if (ref) byRef.set(ref, [...(byRef.get(ref) ?? []), o]);
  }

  const updates: StatusUpdate[] = [];
  for (const [ref, found] of byRef) {
    let orders = found;
    // A later round only sees what changed, so look for a copy before calling an order cancelled.
    if (!first && !found.some((o) => !o.cancelled_on)) {
      const all = await sapoGet<{ orders: SapoOrderState[] }>(`/orders.json?limit=50&tag=${encodeURIComponent(ref)}`);
      orders = [...found, ...all.orders.filter((o) => refOf(o) === ref)];
    }
    const state = readState(current(orders));
    if (!state) continue;
    const update = { ref, ...state };
    if (told.get(ref) !== JSON.stringify(update)) updates.push(update);
  }

  for (let i = 0; i < updates.length; i += BATCH) {
    const batch = updates.slice(i, i + BATCH);
    await sheetsOrders.updateStatuses(batch);
    for (const u of batch) told.set(u.ref, JSON.stringify(u));
  }
  // Moved only when everything was written: after a failure the next round covers the same ground.
  since = new Date(startedAt - OVERLAP_MS);
  return updates.length;
}

/* ---------------------------------------------------------------- timer */

let running = false;
let failing = false;

async function round() {
  if (running) return;
  running = true;
  try {
    const n = await syncSapoStatus();
    if (n || failing) console.info(`[sapo-status] ${n} order(s) updated in the Sheet`);
    failing = false;
  } catch (e) {
    // Once per outage, not every five minutes.
    if (!failing) console.error(`[sapo-status] round failed, will keep trying (${e instanceof Error ? e.message : "error"})`);
    failing = true;
  } finally {
    running = false;
  }
}

/** Called once when the production server starts. */
export function startSapoStatusSync(): void {
  if (!sapoStatusSyncEnabled()) return;
  setTimeout(() => {
    void round();
    setInterval(round, EVERY_MS).unref();
  }, FIRST_AFTER_MS).unref();
}

/** Tests only: what a restarted server would remember. */
export function forgetSyncState(): void {
  told.clear();
  since = null;
}
