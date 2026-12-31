"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { PublicOrderConfirmation } from "@/lib/checkout/place-order";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { t, formatDate, formatPrice } from "@/lib/i18n/format";
import { routes } from "@/lib/routes";
import { TotalsList } from "@/components/cart/summary";
import { IconCheck } from "@/components/ui/icons";
import { Button, ButtonLink, EmptyState, Field, Notice, buttonClass, cx, inputClass } from "@/components/ui/primitives";
import { messengerHref, zaloHref, type SupportChannels } from "@/components/support/links";
import { LAST_ORDER_KEY, LAST_PHONE_KEY } from "./checkout-form";

type D = Pick<Dictionary, "order" | "checkout" | "cart" | "common">;

/** A value this tab saved at checkout. null while the server's HTML is being taken over. */
function useSaved(key: string): string | null {
  return useSyncExternalStore(
    () => () => {},
    () => {
      try { return sessionStorage.getItem(key) ?? ""; } catch { return ""; }
    },
    () => null,
  );
}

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
export function OrderConfirmation({ locale, dict, channels, support }: {
  locale: Locale;
  dict: D & Pick<Dictionary, "support">;
  channels: SupportChannels;
  /** Shown when there is no order to display; otherwise the help links sit in the order's own card. */
  support?: ReactNode;
}) {
  const raw = useSaved(LAST_ORDER_KEY);
  const order = useMemo<PublicOrderConfirmation | null | undefined>(() => {
    if (raw === null) return undefined;
    try { return raw ? (JSON.parse(raw) as PublicOrderConfirmation) : null; } catch { return null; }
  }, [raw]);

  if (order === undefined) return <div className="h-64" aria-busy="true" />;
  if (order === null) {
    return (
      <>
        <EmptyState title={dict.order.notFoundTitle} body={dict.order.notFoundBody} action={<ButtonLink href={routes.track(locale)}>{dict.order.track}</ButtonLink>} />
        {support}
      </>
    );
  }
  const pickup = order.fulfillment === "pickup";
  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <p className="inline-flex size-12 items-center justify-center rounded-full bg-green text-on-green"><IconCheck size={26} /></p>
        <h1 className="mt-5 text-display" data-testid="order-confirmed">{dict.order.confirmedTitle}</h1>
        <p className="mt-3 text-body">{t(dict.order.confirmedBody, { ref: order.ref, phone: order.phoneMasked })}</p>
        {order.simulated ? <Notice tone="sample" className="mt-5">{dict.order.simulatedNote}</Notice> : null}
        <FollowOrder order={order} locale={locale} dict={dict} channels={channels} />
        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-md bg-surface-alt p-4"><dt className="text-caption text-ink-muted">{dict.order.ref}</dt><dd className="mt-1 text-subheading text-green" data-testid="order-ref">{order.ref}</dd></div>
          <div className="rounded-md bg-surface-alt p-4"><dt className="text-caption text-ink-muted">{dict.order.method}</dt><dd className="mt-1 font-semibold">{pickup ? dict.checkout.pickup : dict.checkout.delivery}</dd></div>
          <div className="rounded-md bg-surface-alt p-4"><dt className="text-caption text-ink-muted">{dict.order.payment}</dt><dd className="mt-1 font-semibold">{pickup ? dict.checkout.paymentStore : dict.checkout.paymentCod}</dd></div>
        </dl>
        <h2 className="mt-10 text-subheading">{dict.order.nextSteps}</h2>
        <p className="mt-2 max-w-prose">{pickup ? dict.order.nextPickup : dict.order.nextDelivery}</p>
        <div className="mt-6">
          <ButtonLink href={routes.products(locale)} variant="secondary">{dict.cart.continue}</ButtonLink>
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

/**
 * Where to look and whom to ask, told at the one moment every customer is reading. Part of the page
 * rather than a pop-up: a pop-up gets closed unread, and this has to still be there afterwards.
 */
function FollowOrder({ order, locale, dict, channels }: { order: PublicOrderConfirmation; locale: Locale; dict: D & Pick<Dictionary, "support">; channels: SupportChannels }) {
  const { zaloPhone, messengerPageId } = channels;
  const steps = [
    dict.order.statusPending,
    dict.order.statusConfirmed,
    order.fulfillment === "pickup" ? dict.order.statusReadyForPickup : dict.order.statusShipping,
    dict.order.statusCompleted,
  ];
  return (
    <section className="mt-7 rounded-lg border-2 border-green bg-paper p-5 md:p-6" aria-labelledby="follow-title" data-testid="follow-order">
      <h2 id="follow-title" className="text-heading text-green">{dict.order.followTitle}</h2>
      <p className="mt-2 max-w-prose">{t(dict.order.followBody, { phone: order.phoneMasked })}</p>
      <ol aria-label={dict.order.followSteps} className="mt-5 grid grid-cols-4">
        {steps.map((label, i) => (
          <li key={label} aria-current={i === 0 ? "step" : undefined} className="relative pr-2 pt-5 text-caption">
            {i < steps.length - 1 ? <span aria-hidden="true" className="absolute left-0 right-0 top-[5px] h-0.5 bg-line" /> : null}
            <span aria-hidden="true" className={cx("absolute left-0 top-0 size-3 rounded-full border-2", i === 0 ? "border-green bg-green" : "border-line-strong bg-paper")} />
            <span className={i === 0 ? "font-semibold text-green" : "text-ink-muted"}>{label}</span>
          </li>
        ))}
      </ol>
      <ButtonLink href={routes.track(locale)} size="lg" className="mt-5 w-full sm:w-auto" data-testid="follow-track">{dict.order.followCta}</ButtonLink>
      {zaloPhone || messengerPageId ? (
        <div className="mt-6 border-t border-line pt-5">
          <p className="text-small">{t(dict.order.helpBody, { ref: order.ref })}</p>
          <div className="mt-3 grid gap-3 sm:flex sm:flex-wrap">
            {zaloPhone ? (
              <a href={zaloHref(zaloPhone)} target="_blank" rel="noopener noreferrer" data-testid="follow-zalo" className={buttonClass("secondary")}>{t(dict.support.openZalo, { phone: zaloPhone })}</a>
            ) : null}
            {messengerPageId ? (
              <a href={messengerHref(messengerPageId)} target="_blank" rel="noopener noreferrer" data-testid="follow-messenger" className={buttonClass("secondary")}>{dict.support.messenger}</a>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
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
  // Filled in only when arriving by a link inside the site. On a full page load the saved number
  // would land after hydration, on top of whatever the customer had already begun to type.
  const [phone, setPhone] = useState(useSaved(LAST_PHONE_KEY) ?? "");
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
