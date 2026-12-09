"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { PublicOrderConfirmation } from "@/lib/checkout/place-order";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { t } from "@/lib/i18n/dictionaries";
import { formatDate, formatPrice } from "@/lib/i18n/format";
import { routes } from "@/lib/routes";
import { TotalsList } from "@/components/cart/summary";
import { IconCheck } from "@/components/ui/icons";
import { Button, ButtonLink, EmptyState, Field, Notice, inputClass } from "@/components/ui/primitives";
import { LAST_ORDER_KEY } from "./checkout-form";

type D = Pick<Dictionary, "order" | "checkout" | "cart" | "common">;

function Lines({ lines, locale }: { lines: { name: string; variantTitle: string; quantity: number; lineTotal: number }[]; locale: Locale }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {lines.map((l, i) => (
        <li key={i} className="flex justify-between gap-4 py-3 text-small">
          <span>
            <span className="font-medium">{l.name}</span>
            <span className="block text-caption text-ink-muted">{[l.variantTitle, `× ${l.quantity}`].filter(Boolean).join(" ")}</span>
          </span>
          <span>{formatPrice(l.lineTotal, locale)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Rendered only from the order-creation response this browser just received — never from a URL. */
export function OrderConfirmation({ locale, dict }: { locale: Locale; dict: D }) {
  const raw = useSyncExternalStore(
    () => () => {},
    () => {
      try { return sessionStorage.getItem(LAST_ORDER_KEY) ?? ""; } catch { return ""; }
    },
    () => null,
  );
  const order = useMemo<PublicOrderConfirmation | null | undefined>(() => {
    if (raw === null) return undefined;
    try { return raw ? (JSON.parse(raw) as PublicOrderConfirmation) : null; } catch { return null; }
  }, [raw]);

  if (order === undefined) return <div className="h-64" aria-busy="true" />;
  if (order === null) {
    return <EmptyState title={dict.order.notFoundTitle} body={dict.order.notFoundBody} action={<ButtonLink href={routes.track(locale)}>{dict.order.track}</ButtonLink>} />;
  }
  const pickup = order.fulfillment === "pickup";
  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <p className="inline-flex size-12 items-center justify-center rounded-full bg-green text-on-green"><IconCheck size={26} /></p>
        <h1 className="mt-5 text-display" data-testid="order-confirmed">{dict.order.confirmedTitle}</h1>
        <p className="mt-3 text-body">{t(dict.order.confirmedBody, { ref: order.ref, phone: order.phoneMasked })}</p>
        {order.simulated ? <Notice tone="sample" className="mt-5">{dict.order.simulatedNote}</Notice> : null}
        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-md bg-surface-alt p-4"><dt className="text-caption text-ink-muted">{dict.order.ref}</dt><dd className="mt-1 text-subheading text-green" data-testid="order-ref">{order.ref}</dd></div>
          <div className="rounded-md bg-surface-alt p-4"><dt className="text-caption text-ink-muted">{dict.order.method}</dt><dd className="mt-1 font-semibold">{pickup ? dict.checkout.pickup : dict.checkout.delivery}</dd></div>
          <div className="rounded-md bg-surface-alt p-4"><dt className="text-caption text-ink-muted">{dict.order.payment}</dt><dd className="mt-1 font-semibold">{pickup ? dict.checkout.paymentStore : dict.checkout.paymentCod}</dd></div>
        </dl>
        <h2 className="mt-10 text-subheading">{dict.order.nextSteps}</h2>
        <p className="mt-2 max-w-prose">{pickup ? dict.order.nextPickup : dict.order.nextDelivery}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href={routes.products(locale)}>{dict.cart.continue}</ButtonLink>
          <ButtonLink href={routes.track(locale)} variant="secondary">{dict.order.track}</ButtonLink>
        </div>
      </div>
      <aside className="lg:col-span-5">
        <div className="rounded-lg border border-line bg-paper p-5 md:p-6">
          <h2 className="mb-3 text-subheading">{dict.checkout.summary}</h2>
          <p className="mb-4 text-caption text-ink-muted">{t(dict.order.placedOn, { date: formatDate(order.createdAt, locale) })}</p>
          <Lines lines={order.lines} locale={locale} />
          <div className="mt-4">
            <TotalsList locale={locale} dict={dict} subtotal={order.subtotal} discount={order.discount} shipping={order.shippingFee === 0 ? dict.checkout.shippingFree : order.shippingFee} total={order.total} />
          </div>
        </div>
      </aside>
    </div>
  );
}

interface TrackedOrder {
  ref: string;
  createdAt: string;
  status: "pending" | "confirmed" | "ready_for_pickup" | "shipping" | "completed" | "cancelled";
  financialStatus: "pending" | "paid";
  fulfillment: "delivery" | "pickup";
  lines: { name: string; variantTitle: string; quantity: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  phoneMasked: string;
  province: string | null;
  shipment?: { carrier: string | null; trackingNumber: string | null } | null;
  simulated: boolean;
}

/** Một dòng trong danh sách đơn của số điện thoại vừa tra. */
interface OrderRow {
  ref: string;
  createdAt: string;
  status: TrackedOrder["status"];
  total: number;
  itemCount: number;
  simulated: boolean;
}

type TrackState = "idle" | "loading" | "loading-detail" | "empty" | "not-found" | "error" | "limited" | "unsupported";

/**
 * Tra cứu đơn bằng số điện thoại.
 *
 * Hai bước, cố ý: số điện thoại ra danh sách đơn, bấm một đơn mới gọi tiếp để lấy chi tiết.
 * Chi tiết không đi kèm danh sách vì phần lớn khách chỉ cần nhìn trạng thái, và vì mỗi lần mở
 * chi tiết máy chủ còn đối chiếu lại số điện thoại với đúng đơn đó.
 */
export function TrackOrderForm({ locale, dict }: { locale: Locale; dict: D }) {
  const [phone, setPhone] = useState("");
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [state, setState] = useState<TrackState>("idle");

  const statusLabel: Record<TrackedOrder["status"], string> = {
    pending: dict.order.statusPending,
    confirmed: dict.order.statusConfirmed,
    ready_for_pickup: dict.order.statusReadyForPickup,
    shipping: dict.order.statusShipping,
    completed: dict.order.statusCompleted,
    cancelled: dict.order.statusCancelled,
  };

  const post = async (body: Record<string, string>) => {
    const res = await fetch("/api/orders/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res;
  };

  const fail = (status: number): TrackState =>
    status === 429 ? "limited" : status === 503 ? "unsupported" : status === 404 ? "not-found" : "error";

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return setState("not-found");
    setState("loading");
    setOrder(null);
    setOrders(null);
    try {
      const res = await post({ phone: phone.trim() });
      if (!res.ok) return setState(fail(res.status));
      const list = ((await res.json()) as { orders: OrderRow[] }).orders;
      setOrders(list);
      setState(list.length ? "idle" : "empty");
    } catch {
      setState("error");
    }
  };

  const openOrder = async (ref: string) => {
    setState("loading-detail");
    try {
      const res = await post({ phone: phone.trim(), orderRef: ref });
      if (!res.ok) return setState(fail(res.status));
      setOrder(((await res.json()) as { order: TrackedOrder }).order);
      setState("idle");
    } catch {
      setState("error");
    }
  };

  const busy = state === "loading" || state === "loading-detail";

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <form onSubmit={search} className="space-y-4 lg:col-span-5" noValidate>
        <p className="text-ink-muted">{dict.order.trackIntro}</p>
        <Field id="track-phone" label={dict.checkout.phone}>
          <input id="track-phone" className={inputClass} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={15} />
        </Field>
        <Button type="submit" size="lg" disabled={busy}>{dict.order.trackSubmit}</Button>
        <div aria-live="polite">
          {state === "empty" ? <Notice tone="error">{dict.order.trackNotFound}</Notice> : null}
          {state === "not-found" ? <Notice tone="error">{dict.order.trackNotFound}</Notice> : null}
          {state === "limited" ? <Notice tone="error">{dict.checkout.errorRateLimited}</Notice> : null}
          {state === "unsupported" ? <Notice tone="error">{dict.order.trackUnavailable}</Notice> : null}
          {state === "error" ? <Notice tone="error">{dict.checkout.errorUnavailable}</Notice> : null}
        </div>
      </form>

      <div className="lg:col-span-7">
        {/* Danh sách đơn. Ẩn khi đang mở chi tiết một đơn, để màn hình điện thoại không phải cuộn qua nó. */}
        {orders?.length && !order ? (
          <section aria-labelledby="track-list-title" data-testid="tracked-order-list">
            <h2 id="track-list-title" className="text-subheading">{t(dict.order.trackCount, { count: String(orders.length) })}</h2>
            <p className="mt-1 text-caption text-ink-muted">{dict.order.trackPick}</p>
            <ul className="mt-4 space-y-3">
              {orders.map((o) => (
                <li key={o.ref}>
                  <button
                    type="button"
                    onClick={() => void openOrder(o.ref)}
                    disabled={busy}
                    data-testid="tracked-order-row"
                    className="flex w-full items-center justify-between gap-4 rounded-lg border border-line bg-paper p-4 text-left transition-colors duration-150 hover:border-green focus-visible:border-green disabled:opacity-60"
                  >
                    <span>
                      <span className="font-semibold text-green">{o.ref}</span>
                      <span className="mt-0.5 block text-caption text-ink-muted">
                        {formatDate(o.createdAt, locale)} · {t(dict.order.trackItems, { count: String(o.itemCount) })}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold">{formatPrice(o.total, locale)}</span>
                      <span className="mt-0.5 block text-caption text-ink-muted">{statusLabel[o.status]}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {order ? (
          <section className="rounded-lg border border-line bg-paper p-5 md:p-6" aria-labelledby="tracked-title" data-testid="tracked-order">
            {orders && orders.length > 1 ? (
              <button type="button" onClick={() => setOrder(null)} className="mb-4 text-small text-green underline underline-offset-4" data-testid="tracked-back">
                {dict.order.trackBack}
              </button>
            ) : null}
            <h2 id="tracked-title" className="text-subheading">{dict.order.ref} {order.ref}</h2>
            <p className="text-caption text-ink-muted">{t(dict.order.placedOn, { date: formatDate(order.createdAt, locale) })}</p>
            {order.simulated ? <Notice tone="sample" className="mt-4">{dict.order.simulatedNote}</Notice> : null}
            <dl className="my-5 grid gap-3 sm:grid-cols-3">
              <div><dt className="text-caption text-ink-muted">{dict.order.status}</dt><dd className="font-semibold text-green" data-testid="tracked-status">{statusLabel[order.status]}</dd></div>
              <div><dt className="text-caption text-ink-muted">{dict.order.method}</dt><dd className="font-semibold">{order.fulfillment === "pickup" ? dict.checkout.pickup : `${dict.checkout.delivery}${order.province ? `, ${order.province}` : ""}`}</dd></div>
              <div><dt className="text-caption text-ink-muted">{dict.order.payment}</dt><dd className="font-semibold">{order.financialStatus === "paid" ? dict.order.paymentPaid : dict.order.paymentPending}</dd></div>
            </dl>
            {order.shipment ? (
              <dl className="mb-5 grid gap-3 rounded-md bg-surface-alt p-4 sm:grid-cols-2" data-testid="tracked-shipment">
                {order.shipment.carrier ? (
                  <div><dt className="text-caption text-ink-muted">{dict.order.carrier}</dt><dd className="font-semibold">{order.shipment.carrier}</dd></div>
                ) : null}
                {order.shipment.trackingNumber ? (
                  <div><dt className="text-caption text-ink-muted">{dict.order.trackingNumber}</dt><dd className="font-semibold tabular-nums">{order.shipment.trackingNumber}</dd></div>
                ) : null}
              </dl>
            ) : null}
            <Lines lines={order.lines} locale={locale} />
            <div className="mt-4">
              <TotalsList locale={locale} dict={dict} subtotal={order.subtotal} discount={order.discount} shipping={order.shippingFee === 0 ? dict.checkout.shippingFree : order.shippingFee} total={order.total} />
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
