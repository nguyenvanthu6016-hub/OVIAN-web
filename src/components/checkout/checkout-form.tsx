"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { PublicOrderConfirmation } from "@/lib/checkout/place-order";
import type { StoreInfo } from "@/lib/cms/types";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { t, formatPrice } from "@/lib/i18n/format";
import { offerLineTotal } from "@/lib/checkout/quantity-breaks";
import { NET_LAMP, netPairDiscount } from "@/lib/checkout/net-deal";
import { routes } from "@/lib/routes";
import { cartActions, useCart } from "@/lib/client/stores";
import { describeChange, fetchQuote, fetchUpsellOffer } from "@/lib/client/quote";
import type { AcceptedUpsell, UpsellOffer } from "@/lib/checkout/upsell-offer";
import type { AcceptedTopup, TopupOffer } from "@/lib/checkout/topup-offer";
import type { QuoteWithOffers } from "@/lib/checkout/quote";
import { TOPUP_AT_QUANTITY } from "@/lib/checkout/topup";
import { BATTERY_DEAL_COUNT } from "@/lib/checkout/battery-deal";
import type { Coupon } from "@/lib/commerce/types";
import { voucherState } from "@/lib/checkout/voucher";
import { ProvinceField } from "@/components/checkout/province-field";
import { WardField } from "@/components/checkout/ward-field";
import { messengerHref, zaloHref } from "@/components/support/links";
import { useHydrated } from "@/lib/client/use-hydrated";
import { track, trackOnce } from "@/lib/analytics/pixel";
import { TotalsList } from "@/components/cart/summary";
import { IconStore, IconTruck } from "@/components/ui/icons";
import { Button, ButtonLink, EmptyState, Field, Notice, cx, inputClass } from "@/components/ui/primitives";

type D = Pick<Dictionary, "checkout" | "cart" | "errors" | "common" | "order" | "promo" | "product">;

const CHECKOUT_KEY = "ovian.checkoutId";
export const LAST_ORDER_KEY = "ovian.lastOrder";
export const LAST_PHONE_KEY = "ovian.lastPhone";

function getCheckoutId(): string {
  try {
    const existing = sessionStorage.getItem(CHECKOUT_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem(CHECKOUT_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

const DRAFT_KEY = "ovian.checkoutDraft";
interface Draft { fullName: string; phone: string; fulfillment: "delivery" | "pickup"; provinceCode: string; ward: string; street: string; note: string }
const emptyDraft: Draft = { fullName: "", phone: "", fulfillment: "delivery", provinceCode: "", ward: "", street: "", note: "" };

type Status =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "unknown" }
  | { kind: "processing" }
  | { kind: "error"; message: string };

export function CheckoutForm({ locale, dict, store, ordersEnabled, pickupEnabled, sampleShipping, orderToken, voucher, zaloPhone, messengerPageId }: { locale: Locale; dict: D; store: StoreInfo | null; ordersEnabled: boolean; pickupEnabled: boolean; sampleShipping: boolean; orderToken: string; voucher: Coupon | null; zaloPhone: string | null; messengerPageId: string | null }) {
  const router = useRouter();
  const cart = useCart();
  const hydrated = useHydrated();
  // Restore an unsent draft (nothing leaves the browser until the customer confirms).
  const [f, setF] = useState<Draft>(() => {
    if (typeof window === "undefined") return emptyDraft;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      const draft = raw ? { ...emptyDraft, ...(JSON.parse(raw) as Partial<Draft>) } : emptyDraft;
      // A draft saved while pickup was offered must not keep a method that no longer exists.
      return pickupEnabled ? draft : { ...draft, fulfillment: "delivery" };
    } catch {
      return emptyDraft;
    }
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [quote, setQuote] = useState<QuoteWithOffers | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [offer, setOffer] = useState<UpsellOffer | null>(null);
  const [upsellTaken, setUpsellTaken] = useState(false);
  /** The lamp at 89.000 that goes with a net. The server decides whether this basket earns it. */
  const [lampTaken, setLampTaken] = useState(false);
  /**
   * The "one more for 59.000" offer, once accepted. Held rather than recomputed: the quote stops
   * offering it the moment the quantity goes up, so the token has to outlive the card.
   */
  const [topupAccepted, setTopupAccepted] = useState<AcceptedTopup | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const inFlight = useRef(false);
  // Anti-spam honeypot: hidden from people, so anything in here came from a script.
  const honeypot = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hydrated) return;
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(f)); } catch { /* ignore */ }
  }, [f, hydrated]);

  const linesKey = cart.lines.map((l) => `${l.variantId}:${l.quantity}:${l.price}`).join("|");
  const province = f.fulfillment === "delivery" ? f.provinceCode : "";

  // "Reached checkout with a cart", reported once per visit to this page.
  const reportedCheckout = useRef(false);
  useEffect(() => {
    if (!hydrated || reportedCheckout.current || !cart.lines.length) return;
    reportedCheckout.current = true;
    track("InitiateCheckout", {
      value: cart.lines.reduce((s, l) => s + (offerLineTotal(l.sku, l.quantity, l.price) ?? l.price * l.quantity), 0) - netPairDiscount(cart.lines),
      currency: "VND",
      content_ids: cart.lines.map((l) => l.variantId),
      content_type: "product",
      num_items: cart.lines.reduce((s, l) => s + l.quantity, 0),
    });
  }, [hydrated, cart.lines]);

  const acceptedUpsell: AcceptedUpsell | null =
    upsellTaken && offer
      ? { variantId: offer.variantId, quantity: offer.quantity, issuedAt: offer.issuedAt, signature: offer.signature }
      : null;

  // Asked for once per visit. The offer is tied to the checkout id, so it does not change under
  // the customer while they fill the form.
  const offerAsked = useRef(false);
  useEffect(() => {
    if (!hydrated || offerAsked.current || !cart.lines.length) return;
    offerAsked.current = true;
    let alive = true;
    fetchUpsellOffer({ checkoutId: getCheckoutId(), locale, lines: cart.lines })
      .then((o) => { if (alive) setOffer(o); })
      .catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, linesKey, locale]);

  // Depends on the offer only once it is accepted: an offer merely arriving changes no price, and
  // asking again for it cost every checkout a second round of Sapo calls.
  useEffect(() => {
    if (!cart.lines.length) return;
    const ctrl = new AbortController();
    fetchQuote({ lines: cart.lines, couponCode: cart.couponCode, fulfillment: f.fulfillment, provinceCode: province || null, upsell: acceptedUpsell, topup: topupAccepted, batteryDeal: !!cart.batteryDeal, netLamp: lampTaken }, ctrl.signal)
      .then((r) => {
        if (r.ok) { setQuote(r.quote); setQuoteError(null); }
        else setQuoteError(r.error === "unavailable" || r.error === "network" ? dict.checkout.errorUnavailable : dict.errors.genericBody);
      })
      .catch(() => undefined);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, cart.couponCode, cart.batteryDeal, f.fulfillment, province, acceptedUpsell?.variantId, topupAccepted, lampTaken]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  if (!hydrated) return <div className="h-96" aria-busy="true" />;
  if (!cart.lines.length && status.kind !== "submitting") {
    return <EmptyState title={dict.cart.empty} body={dict.cart.emptyHint} action={<ButtonLink href={routes.products(locale)}>{dict.cart.continue}</ButtonLink>} />;
  }

  const validate = (): boolean => {
    const e: typeof errors = {};
    const req = (k: keyof Draft, label: string) => { if (!f[k].trim()) e[k] = t(dict.checkout.fieldRequired, { field: label.toLowerCase() }); };
    req("fullName", dict.checkout.fullName);
    const phone = f.phone.replace(/[\s.-]/g, "").replace(/^\+?84/, "0");
    if (!/^0\d{9}$/.test(phone)) e.phone = dict.checkout.fieldPhone;
    if (f.fulfillment === "delivery") {
      if (!f.provinceCode) e.provinceCode = t(dict.checkout.fieldRequired, { field: dict.checkout.province.toLowerCase() });
      req("ward", dict.checkout.ward);
      req("street", dict.checkout.street);
      if (f.street.trim() && f.street.trim().length < 3) e.street = t(dict.checkout.fieldRequired, { field: dict.checkout.street.toLowerCase() });
    }
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) document.getElementById(`co-${first}`)?.focus();
    return !first;
  };

  const finish = (order: PublicOrderConfirmation) => {
    // Reported once per order number: the same order comes back here when "Kiểm tra lại" finds an
    // order that was already created. The order number is also the event id, so a Conversions API
    // copy of this event is not counted twice either.
    trackOnce(
      "Purchase",
      {
        value: order.total,
        currency: "VND",
        content_ids: order.lines.map((l) => l.variantId),
        content_type: "product",
        num_items: order.lines.reduce((s, l) => s + l.quantity, 0),
      },
      order.ref,
    );
    try {
      sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
      // Fills in the tracking page while this tab stays open. Never leaves the browser.
      sessionStorage.setItem(LAST_PHONE_KEY, f.phone.trim());
      sessionStorage.removeItem(CHECKOUT_KEY);
      sessionStorage.removeItem(DRAFT_KEY);
    } catch { /* ignore */ }
    cartActions.clear();
    router.push(routes.orderConfirmed(locale));
  };

  const showError = (message: string) => {
    setStatus({ kind: "error", message });
    setTimeout(() => errorRef.current?.focus(), 0);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return; // double-click guard (server idempotency is the real protection)
    if (!validate() || !quote) return;
    if (quote.changes.length) return showError(dict.checkout.changesBody);
    if (!quote.orderable) return showError(dict.checkout.shippingUnavailable);
    inFlight.current = true;
    setStatus({ kind: "submitting" });
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkoutId: getCheckoutId(),
          locale,
          lines: cart.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity, seenPrice: l.price })),
          couponCode: cart.couponCode,
          upsell: acceptedUpsell,
          topup: topupAccepted,
          batteryDeal: !!cart.batteryDeal,
          netLamp: lampTaken,
          fulfillment: f.fulfillment,
          customer: { fullName: f.fullName, phone: f.phone },
          address: f.fulfillment === "delivery" ? { provinceCode: f.provinceCode, ward: f.ward, street: f.street } : null,
          note: f.note || undefined,
          confirmedTotal: quote.total,
          token: orderToken,
          website: honeypot.current?.value || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; order?: PublicOrderConfirmation; quote?: QuoteWithOffers; error?: string };
      if (res.status === 201 && data.order) return finish(data.order);
      if (res.status === 202) { setStatus({ kind: data.status === "processing" ? "processing" : "unknown" }); return; }
      if (res.status === 409 && data.quote) { setQuote(data.quote); return showError(dict.checkout.changesBody); }
      if (res.status === 422 && data.quote) { setQuote(data.quote); return showError(dict.checkout.shippingUnavailable); }
      if (res.status === 429) return showError(data.status === "blocked" ? dict.checkout.errorBlocked : dict.checkout.errorRateLimited);
      if (res.status === 400 && data.status === "refused") return showError(data.error === "too-large" ? dict.checkout.errorTooLarge : dict.checkout.errorRefused);
      if (res.status === 400) return showError(dict.checkout.errorValidation);
      if (data.status === "disabled") return showError(dict.checkout.liveOrdersDisabled);
      return showError(dict.checkout.errorUnavailable);
    } catch {
      // Network failure: the order may or may not exist. Same checkoutId makes the retry safe.
      setStatus({ kind: "unknown" });
    } finally {
      inFlight.current = false;
    }
  };

  /**
   * Re-sends the SAME request with the SAME checkoutId. The server reconciles first (finds the order
   * if it was created) and only re-attempts creation after the grace period — never a duplicate.
   */
  const checkAgain = () => submit({ preventDefault() {} } as React.FormEvent);

  const busy = status.kind === "submitting" || status.kind === "processing";
  const locked = busy || status.kind === "unknown";
  const ship = quote?.shipping;
  // The summary shows the server's own line, not the browser's copy: a quantity offer changes
  // the unit price, and a shopper must never read one figure here and be charged another.
  const pricedByVariant = new Map(quote?.lines.map((l) => [l.variantId, l]) ?? []);
  // The server decides whether the offer actually applied; the button only records the intent.
  const upsellLine = quote?.lines.find((l) => l.upsell) ?? null;
  // The battery deal's packs, as the server priced them: shown as one row, because to the shopper
  // it is one thing ("10 viên pin"), however Sapo has to stock it.
  const batteryLines = quote?.lines.filter((l) => l.bundle) ?? [];
  const batteryTotal = batteryLines.reduce((s, l) => s + l.lineTotal, 0);
  const batteryWas = batteryLines.reduce((s, l) => s + (l.compareAtPrice ?? l.unitPrice) * l.quantity, 0);
  // Offered while the basket earns it and has not taken it. One offer card at a time, so while
  // this one is up the cross-sell waits.
  const batteryOffered = !!quote?.batteryDeal.offered && !quote.batteryDeal.applied;
  const lampLine = quote?.lines.find((l) => l.netLamp) ?? null;
  const lampOffered = !!quote?.netLamp.offered && !quote.netLamp.applied;
  // The cross-sell waits while a deal card is up, and never offers the lamp again at another price.
  const upsellWaits = !!quote?.topupOffer || batteryOffered || lampOffered || (!!lampLine && offer?.variantId === NET_LAMP.variantId);
  const shippingLabel: string | number =
    f.fulfillment === "pickup" ? dict.checkout.shippingFree
      : !ship || ship.status === "needs-province" ? dict.checkout.shippingChooseProvince
      : ship.status === "unavailable" ? "—"
      : ship.status === "ok" && ship.fee === 0 ? dict.checkout.shippingFree
      : ship.status === "ok" ? ship.fee : "—";

  const step = "rounded-lg border border-line bg-paper p-5 md:p-6";
  const stepTitle = "mb-5 flex items-center gap-3 text-subheading";
  const num = "inline-flex size-7 items-center justify-center rounded-full bg-green text-caption font-semibold text-on-green";

  return (
    <form onSubmit={submit} noValidate className="grid gap-10 lg:grid-cols-12 lg:gap-12" aria-busy={busy}>
      {/* Honeypot. Kept out of the accessibility tree and off the keyboard path, so only a script fills it. */}
      <div aria-hidden="true" className="pointer-events-none absolute left-[-9999px] top-0 h-0 w-0 overflow-hidden">
        <label htmlFor="co-website">Website</label>
        <input id="co-website" ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <input type="hidden" name="t" value={orderToken} data-testid="order-token" readOnly />
      <div className="min-w-0 space-y-6 lg:col-span-7">
        {!ordersEnabled ? <Notice tone="error">{dict.checkout.liveOrdersDisabled}</Notice> : null}

        <fieldset className={step} disabled={locked}>
          <legend className="sr-only">{dict.checkout.stepContact}</legend>
          <h2 className={stepTitle} aria-hidden="true"><span className={num}>1</span>{dict.checkout.stepContact}</h2>
          <div className="grid gap-4">
            <div>
              <Field id="co-fullName" label={dict.checkout.fullName} error={errors.fullName}>
                <input id="co-fullName" className={inputClass} autoComplete="name" value={f.fullName} onChange={(e) => set("fullName", e.target.value)} aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? "co-fullName-error" : undefined} required maxLength={80} />
              </Field>
            </div>
            <Field id="co-phone" label={dict.checkout.phone} hint={dict.checkout.phoneHint} error={errors.phone}>
              <input id="co-phone" className={inputClass} type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "co-phone-error" : "co-phone-hint"} required maxLength={15} />
            </Field>
          </div>
        </fieldset>

        <fieldset className={step} disabled={locked}>
          <legend className="sr-only">{pickupEnabled ? dict.checkout.stepFulfillment : dict.checkout.stepDelivery}</legend>
          <h2 className={stepTitle} aria-hidden="true"><span className={num}>2</span>{pickupEnabled ? dict.checkout.stepFulfillment : dict.checkout.stepDelivery}</h2>
          {pickupEnabled ? (
            <div role="radiogroup" aria-label={dict.checkout.stepFulfillment} className="grid gap-3 sm:grid-cols-2">
              {([
                ["delivery", dict.checkout.delivery, dict.checkout.deliveryDesc, IconTruck],
                ["pickup", dict.checkout.pickup, dict.checkout.pickupDesc, IconStore],
              ] as const).map(([value, label, desc, Icon]) => (
                <label key={value} className={cx("flex cursor-pointer gap-3 rounded-md border p-4 transition-colors duration-150", f.fulfillment === value ? "border-green bg-surface-alt" : "border-line-strong hover:border-green")}>
                  <input type="radio" name="fulfillment" value={value} checked={f.fulfillment === value} onChange={() => set("fulfillment", value)} className="mt-1 size-5 accent-green" data-testid={`fulfillment-${value}`} />
                  <span>
                    <span className="flex items-center gap-2 font-semibold text-ink"><Icon size={20} className="text-green" />{label}</span>
                    <span className="mt-1 block text-caption text-ink-muted">{desc}</span>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="flex items-center gap-2 rounded-md border border-green bg-surface-alt p-4 font-semibold text-ink" data-testid="fulfillment-delivery-only">
              <IconTruck size={20} className="text-green" />
              {dict.checkout.delivery}
              <span className="font-normal text-ink-muted">· {dict.checkout.deliveryDesc}</span>
            </p>
          )}

          {f.fulfillment === "delivery" ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <Field id="co-provinceCode" label={dict.checkout.province} error={errors.provinceCode}>
                  <ProvinceField
                    id="co-provinceCode"
                    value={f.provinceCode}
                    // Đổi tỉnh thì xoá phường cũ: phường của tỉnh trước không thuộc tỉnh mới.
                    onChange={(code) => setF((d) => ({ ...d, provinceCode: code, ward: "" }))}
                    error={errors.provinceCode}
                    placeholder={dict.checkout.provincePlaceholder}
                    notFoundLabel={dict.checkout.provinceNotFound}
                  />
                </Field>
              </div>
              <Field id="co-ward" label={dict.checkout.ward} error={errors.ward}>
                <WardField
                  id="co-ward"
                  provinceCode={f.provinceCode}
                  value={f.ward}
                  onChange={(v) => set("ward", v)}
                  error={errors.ward}
                  placeholder={{ noProvince: dict.checkout.wardPlaceholderNoProvince, ready: dict.checkout.wardPlaceholder }}
                  emptyHint={dict.checkout.wardUnlisted}
                />
              </Field>
              <Field id="co-street" label={dict.checkout.street} error={errors.street}>
                <input id="co-street" className={inputClass} value={f.street} onChange={(e) => set("street", e.target.value)} aria-invalid={!!errors.street} autoComplete="address-line1" maxLength={160} />
              </Field>
              {ship?.status === "unavailable" ? <Notice tone="error" className="md:col-span-2">{pickupEnabled ? dict.checkout.shippingUnavailable : dict.checkout.shippingUnavailableNoPickup}</Notice> : null}
              {sampleShipping ? <p className="text-caption text-ink-muted md:col-span-2">{dict.common.mockBadge}: {dict.checkout.shippingFee}</p> : null}
            </div>
          ) : (
            <div className="mt-6 rounded-md bg-surface-alt p-4 text-small">
              <p className="font-semibold text-ink">{dict.checkout.pickupStore}</p>
              {store ? (
                <div className="mt-2 space-y-1">
                  <p lang={store.name.lang} className="text-green">{store.name.value}</p>
                  <p>{store.address}</p>
                  {store.phone ? <p>{store.phone}</p> : null}
                  {store.hours.length ? <p className="text-ink-muted">{dict.checkout.hours}: {store.hours.map((h) => h.value).join("; ")}</p> : null}
                </div>
              ) : (
                <p className="mt-2 text-ink-muted">{dict.checkout.storeInfoMissing}</p>
              )}
            </div>
          )}

          <div className="mt-6">
            <Field id="co-note" label={dict.checkout.note} optionalLabel={dict.common.optional}>
              <textarea id="co-note" rows={3} className={cx(inputClass, "h-auto py-3")} value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={500} />
            </Field>
          </div>
        </fieldset>

        <section className={step} aria-labelledby="pay-title">
          <h2 id="pay-title" className={stepTitle}><span className={num} aria-hidden="true">3</span>{dict.checkout.payment}</h2>
          <p className="flex items-center gap-3 rounded-md border border-green bg-surface-alt p-4 font-semibold text-ink" data-testid="payment-method">
            {f.fulfillment === "pickup" ? dict.checkout.paymentStore : dict.checkout.paymentCod}
          </p>
          <p className="mt-3 text-caption text-ink-muted">{dict.checkout.paymentNote}</p>
        </section>
      </div>

      <aside className="min-w-0 lg:col-span-5" aria-labelledby="co-summary">
        <div className="space-y-5 rounded-lg bg-surface-alt p-5 md:p-6 lg:sticky lg:top-24">
          <div className="flex items-baseline justify-between">
            <h2 id="co-summary" className="text-subheading">{dict.checkout.summary}</h2>
            <Link href={routes.cart(locale)} className="text-caption font-semibold text-green underline underline-offset-4">{dict.checkout.edit}</Link>
          </div>
          <ul className="space-y-3">
            {cart.lines.map((l) => {
              const priced = pricedByVariant.get(l.variantId);
              return (
                <li key={l.variantId} className="flex min-w-0 gap-3 text-small">
                  {l.image ? <Image src={l.image} alt="" width={56} height={56} unoptimized={l.image.endsWith(".svg")} className="size-14 shrink-0 rounded-sm object-cover" /> : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{l.name}</span>
                    <span className="text-caption text-ink-muted">{[l.variantTitle, `× ${priced?.quantity ?? l.quantity}`].filter(Boolean).join(" ")}</span>
                    {priced?.bulk ? <span className="block text-caption font-semibold text-green" data-testid="bulk-line">{dict.checkout.bulkApplied}</span> : null}
                  </span>
                  <SummaryLinePrice
                    price={priced?.unitPrice ?? l.price}
                    compareAt={priced?.compareAtPrice ?? l.compareAt}
                    quantity={priced?.quantity ?? l.quantity}
                    total={priced?.lineTotal}
                    locale={locale}
                    dict={dict}
                  />
                </li>
              );
            })}
            {upsellLine ? (
              <li className="flex min-w-0 gap-3 rounded-sm bg-surface p-2 text-small" data-testid="upsell-line">
                {offer?.image ? (
                  <Image src={offer.image.url} alt="" width={56} height={56} unoptimized={offer.image.url.endsWith(".svg")} className="size-14 shrink-0 rounded-sm object-cover" />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{upsellLine.name}</span>
                  <span className="block text-caption text-green">{[dict.checkout.upsellBadge, `× ${upsellLine.quantity}`].join(" · ")}</span>
                  <button type="button" className="mt-0.5 text-caption text-ink-muted underline underline-offset-4" onClick={() => setUpsellTaken(false)}>
                    {dict.checkout.upsellRemove}
                  </button>
                </span>
                <SummaryLinePrice price={upsellLine.unitPrice} compareAt={upsellLine.compareAtPrice} quantity={upsellLine.quantity} locale={locale} dict={dict} />
              </li>
            ) : null}
            {batteryLines.length ? (
              <li className="flex min-w-0 gap-3 rounded-sm bg-surface p-2 text-small" data-testid="battery-line">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{t(dict.cart.batteryLine, { count: BATTERY_DEAL_COUNT })}</span>
                  <span className="block text-caption text-green">{dict.checkout.batteryBadge}</span>
                  <button type="button" className="mt-0.5 text-caption text-ink-muted underline underline-offset-4" onClick={() => cartActions.setBatteryDeal(false)} data-testid="battery-remove">
                    {dict.checkout.batteryRemove}
                  </button>
                </span>
                <span className="shrink-0 text-right">
                  {batteryWas > batteryTotal ? <s className="block text-caption text-ink-muted">{formatPrice(batteryWas, locale)}</s> : null}
                  <span className="block font-semibold text-green">{formatPrice(batteryTotal, locale)}</span>
                </span>
              </li>
            ) : null}
            {lampLine ? (
              <li className="flex min-w-0 gap-3 rounded-sm bg-surface p-2 text-small" data-testid="net-lamp-line">
                {quote?.netLampProduct?.image ? (
                  <Image src={quote.netLampProduct.image.url} alt="" width={56} height={56} unoptimized={quote.netLampProduct.image.url.endsWith(".svg")} className="size-14 shrink-0 rounded-sm object-cover" />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{lampLine.name}</span>
                  <span className="block text-caption text-green">{[dict.checkout.netLampBadge, `× ${lampLine.quantity}`].join(" · ")}</span>
                  <button type="button" className="mt-0.5 text-caption text-ink-muted underline underline-offset-4" onClick={() => setLampTaken(false)} data-testid="net-lamp-remove">
                    {dict.checkout.netLampRemove}
                  </button>
                </span>
                <SummaryLinePrice price={lampLine.unitPrice} compareAt={lampLine.compareAtPrice} quantity={lampLine.quantity} locale={locale} dict={dict} />
              </li>
            ) : null}
          </ul>

          {voucher && quote && (quote.bulkSavings > 0 || quote.netDiscount > 0) ? (
            <p className="rounded-sm border border-yellow bg-surface px-4 py-3 text-small text-ink-muted" data-testid="voucher-superseded">
              {dict.checkout.voucherSuperseded}
            </p>
          ) : voucher && quote ? (
            <VoucherCard
              voucher={voucher}
              subtotal={quote.subtotal}
              applied={quote.coupon?.code === voucher.code}
              appliedDiscount={quote.coupon?.discount ?? 0}
              locale={locale}
              dict={dict}
              onApply={() => cartActions.setCoupon(voucher.code)}
              onRemove={() => cartActions.setCoupon(null)}
            />
          ) : null}

          {batteryOffered && quote ? (
            <section className="rounded-sm border border-green/35 bg-surface p-4" aria-labelledby="battery-title" data-testid="battery-offer">
              <h3 id="battery-title" className="text-caption font-semibold uppercase tracking-wide text-green">{dict.checkout.batteryTitle}</h3>
              <p className="mt-2 text-small">{t(dict.checkout.batteryBody, { count: BATTERY_DEAL_COUNT })}</p>
              {quote.batteryDeal.regularPrice > quote.batteryDeal.price ? (
                <p className="mt-2 text-small">
                  <s className="text-ink-muted">{formatPrice(quote.batteryDeal.regularPrice, locale)}</s>{" "}
                  <span className="font-semibold text-green">{formatPrice(quote.batteryDeal.price, locale)}</span>
                </p>
              ) : null}
              <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => cartActions.setBatteryDeal(true)} data-testid="battery-add">
                {t(dict.checkout.batteryAdd, { count: BATTERY_DEAL_COUNT, price: formatPrice(quote.batteryDeal.price, locale) })}
              </Button>
            </section>
          ) : null}

          {lampOffered && quote?.netLampProduct ? (
            <NetLampCard
              product={quote.netLampProduct}
              price={quote.netLamp.price}
              regularPrice={quote.netLamp.regularPrice}
              // Said before a province is chosen too, but not to an order that already ships free.
              earnsFreeShipping={quote.netLamp.shipsFree && !(ship?.status === "ok" && ship.fee === 0) && f.fulfillment === "delivery"}
              locale={locale}
              dict={dict}
              onAdd={() => {
                setLampTaken(true);
                track("AddToCart", {
                  value: quote.netLamp.price,
                  currency: "VND",
                  content_ids: [NET_LAMP.variantId],
                  content_type: "product",
                  num_items: 1,
                });
              }}
            />
          ) : null}

          {quote?.topupOffer ? (
            <TopupCard
              offer={quote.topupOffer}
              locale={locale}
              dict={dict}
              onAdd={() => {
                const o = quote.topupOffer!;
                // Order matters: hold the token before the quantity changes, because the next
                // quote will no longer offer it.
                setTopupAccepted({ variantId: o.variantId, issuedAt: o.issuedAt, signature: o.signature });
                cartActions.setQuantity(o.variantId, TOPUP_AT_QUANTITY + 1);
                track("AddToCart", {
                  value: o.unitPrice,
                  currency: "VND",
                  content_ids: [o.variantId],
                  content_type: "product",
                  num_items: 1,
                });
              }}
            />
          ) : null}

          {offer && !upsellLine && !upsellWaits ? (
            <UpsellCard
              offer={offer}
              locale={locale}
              dict={dict}
              onAdd={() => {
                setUpsellTaken(true);
                track("AddToCart", {
                  value: offer.unitPrice * offer.quantity,
                  currency: "VND",
                  content_ids: [offer.variantId],
                  content_type: "product",
                  num_items: offer.quantity,
                });
              }}
            />
          ) : null}

          {quote?.changes.length ? (
            <Notice title={dict.checkout.changesTitle}>
              <ul className="list-disc space-y-1 pl-5" data-testid="quote-changes">{quote.changes.map((c, i) => <li key={i}>{describeChange(c, locale, dict)}</li>)}</ul>
              <Button
                size="sm"
                variant="secondary"
                className="mt-3"
                onClick={() => {
                  cartActions.reconcile(quote.lines);
                  if (quote.changes.some((c) => c.kind === "coupon")) cartActions.setCoupon(null);
                  setStatus({ kind: "idle" });
                }}
              >
                {dict.checkout.confirmChanges}
              </Button>
            </Notice>
          ) : null}

          {quote ? (
            <TotalsList
              locale={locale}
              dict={dict}
              subtotal={quote.subtotal}
              discount={quote.discount}
              couponCode={quote.coupon?.code}
              discountNote={quote.netDiscount > 0 ? dict.cart.netDiscountNote : null}
              shipping={shippingLabel}
              shippingListPrice={ship?.status === "ok" && ship.listFee > ship.fee ? ship.listFee : null}
              total={quote.total}
            />
          ) : (
            <p className="text-small text-ink-muted" aria-live="polite">{quoteError ?? dict.common.loading}</p>
          )}
          {/* When it arrives, named for the zone the order was actually charged in — before the
              province is chosen it is the honest nationwide range, not a promise. */}
          <p className="text-small text-ink" data-testid="delivery-estimate">
            <IconTruck size={16} className="mr-1.5 inline-block align-[-2px] text-green" />
            {deliveryEstimate(ship?.status === "ok" ? ship.deliveryDays : null, dict)}
          </p>

          {quoteError && quote ? <Notice tone="error">{quoteError}</Notice> : null}

          <div ref={errorRef} tabIndex={-1} className="outline-none" aria-live="assertive">
            {status.kind === "error" ? <Notice tone="error">{status.message}</Notice> : null}
            {status.kind === "processing" ? (
              <Notice>
                {dict.checkout.errorProcessing}
                <Button size="sm" variant="secondary" className="mt-3" onClick={checkAgain}>{dict.checkout.checkAgain}</Button>
              </Notice>
            ) : null}
            {status.kind === "unknown" ? (
              <Notice tone="error">
                {dict.checkout.errorUnknown}
                <Button size="sm" variant="secondary" className="mt-3" onClick={checkAgain}>{dict.checkout.checkAgain}</Button>
              </Notice>
            ) : null}
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={!ordersEnabled || locked || !quote || !!quoteError || !quote.orderable || quote.changes.length > 0}
            data-testid="place-order"
          >
            {busy ? dict.checkout.placing : `${dict.checkout.placeOrder}${quote ? `, ${formatPrice(quote.total, locale)}` : ""}`}
          </Button>
          <p className="text-caption text-ink-muted">{dict.checkout.agree}</p>

          {/* The three worries that stop a first-time COD buyer: paying before seeing the goods,
              being stuck with the wrong thing, and having nobody to ask. */}
          <section className="rounded-sm border border-line bg-surface-alt p-4" aria-labelledby="trust-title" data-testid="trust-block">
            <h3 id="trust-title" className="text-caption font-semibold uppercase tracking-wide text-green">{dict.promo.trustTitle}</h3>
            <ul className="mt-2 space-y-1.5 text-small">
              <li>{dict.promo.trustCod}</li>
              <li>
                {dict.promo.trustReturns}{" "}
                <Link href={routes.policy(locale, "doi-tra")} className="font-semibold text-green underline underline-offset-4">
                  {dict.product.returnsLink}
                </Link>
              </li>
              {zaloPhone || messengerPageId ? (
                <li>
                  {zaloPhone ? t(dict.promo.trustSupport, { phone: zaloPhone }) : dict.promo.trustSupportChat}{" "}
                  <span className="inline-flex flex-wrap gap-x-3">
                    {zaloPhone ? (
                      <a href={zaloHref(zaloPhone)} data-testid="trust-zalo" className="font-semibold text-green underline underline-offset-4" target="_blank" rel="noopener noreferrer">
                        Zalo
                      </a>
                    ) : null}
                    {messengerPageId ? (
                      <a href={messengerHref(messengerPageId)} data-testid="trust-messenger" className="font-semibold text-green underline underline-offset-4" target="_blank" rel="noopener noreferrer">
                        Messenger
                      </a>
                    ) : null}
                  </span>
                </li>
              ) : null}
            </ul>
          </section>
        </div>
      </aside>
    </form>
  );
}

/**
 * How long delivery takes in the zone this order falls in, stated by that zone. Until a province
 * is chosen there is no zone, so the shopper gets the honest nationwide range instead of a
 * promise the shop has not worked out yet.
 */
function deliveryEstimate(days: [number, number] | null, dict: Pick<D, "promo">): string {
  if (!days) return dict.promo.deliveryGeneric;
  const [min, max] = days;
  return min === max ? t(dict.promo.deliveryOneDay, { days: min }) : t(dict.promo.deliveryDays, { min, max });
}

/** A cart line in the order summary: struck original price, the price paid, and the saving. */
function SummaryLinePrice({
  price, compareAt, quantity, total, locale, dict,
}: {
  price: number;
  compareAt?: number | null;
  quantity: number;
  /**
   * What this line actually costs, when that is not price x quantity. A quantity offer is
   * marginal -- the third one is cheaper than the first -- so it has no single unit price to
   * multiply out, and the server's figure is the only honest one to print.
   */
  total?: number;
  locale: Locale;
  dict: Pick<D, "cart">;
}) {
  const charged = total ?? price * quantity;
  // Struck through: the sale price it was marked down from, or, on a quantity offer, what the
  // same basket would have cost one at a time.
  const was = compareAt != null && compareAt > price ? compareAt * quantity : price * quantity > charged ? price * quantity : null;
  const off = was ? Math.round((1 - charged / was) * 100) : 0;
  return (
    <span className="shrink-0 text-right">
      {was ? (
        <>
          <s className="block text-caption font-normal text-ink-muted">{formatPrice(was, locale)}</s>
          <span className="block font-semibold text-green">{formatPrice(charged, locale)}</span>
          <span className="block text-caption text-green">{t(dict.cart.saved, { percent: off })}</span>
        </>
      ) : (
        formatPrice(charged, locale)
      )}
    </span>
  );
}

/**
 * The checkout offer: one product at the deeper discount, with delivery on the house. Drawn as a
 * single quiet card rather than a banner — it sits beside an order the customer has already
 * decided on, and should read as a kindness, not a sales pitch.
 */
/**
 * OVIAN's standing voucher, put in front of the shopper rather than waiting to be typed.
 *
 * Three states, all driven by the server's own subtotal: it is theirs to take, it is already
 * on, or their basket is a little short — and in that last case the card says by how much,
 * which is the only one of the three that asks anything of them.
 */
function VoucherCard({
  voucher, subtotal, applied, appliedDiscount, locale, dict, onApply, onRemove,
}: {
  voucher: Coupon;
  subtotal: number;
  applied: boolean;
  appliedDiscount: number;
  locale: Locale;
  dict: Pick<D, "checkout">;
  onApply: () => void;
  onRemove: () => void;
}) {
  const state = voucherState(voucher, subtotal, applied, appliedDiscount);
  return (
    <section className="rounded-sm border border-yellow bg-surface p-4" aria-labelledby="voucher-title" data-testid="voucher-card">
      <h3 id="voucher-title" className="text-caption font-semibold uppercase tracking-wide text-green">{dict.checkout.voucherTitle}</h3>
      <p className="mt-2 text-small">
        {t(dict.checkout.voucherTerms, { percent: voucher.value, max: formatPrice(voucher.maxDiscount ?? 0, locale) })}
      </p>

      {state.kind === "applied" ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-small">
          <span className="font-semibold text-green" data-testid="voucher-applied">
            {t(dict.checkout.voucherApplied, { amount: formatPrice(state.discount, locale) })}
          </span>
          <button type="button" className="text-caption text-ink-muted underline underline-offset-4" onClick={onRemove}>
            {dict.checkout.voucherRemove}
          </button>
        </p>
      ) : state.kind === "short" ? (
        <p className="mt-3 text-small text-ink-muted" data-testid="voucher-short">
          {t(dict.checkout.voucherShort, { amount: formatPrice(state.shortfall, locale) })}
        </p>
      ) : (
        <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={onApply} data-testid="voucher-apply">
          {t(dict.checkout.voucherApply, { amount: formatPrice(state.estimate, locale) })}
        </Button>
      )}
    </section>
  );
}

/**
 * "Mua thêm cái thứ 4 chỉ 59.000." Shown only to a basket the server says has earned it, and
 * drawn from the server's own figures so it cannot promise a total the quote then contradicts.
 *
 * The struck-through price is what a fourth would cost by simply raising the quantity, not the
 * shelf price -- advertising a saving against a price nobody would have paid is not a saving.
 */
function TopupCard({ offer, locale, dict, onAdd }: { offer: TopupOffer; locale: Locale; dict: Pick<D, "checkout">; onAdd: () => void }) {
  return (
    <section className="rounded-sm border border-green/35 bg-surface p-4" aria-labelledby="topup-title" data-testid="topup-offer">
      <h3 id="topup-title" className="text-caption font-semibold uppercase tracking-wide text-green">{dict.checkout.topupTitle}</h3>
      <p className="mt-2 text-small">{dict.checkout.topupBody}</p>
      <p className="mt-2 flex flex-wrap items-baseline gap-2">
        <s className="text-caption text-ink-muted">{formatPrice(offer.ordinaryUnitPrice, locale)}</s>
        <span className="text-subheading font-semibold text-green">{formatPrice(offer.unitPrice, locale)}</span>
      </p>
      <p className="mt-1 text-caption text-ink-muted" data-testid="topup-total">
        {t(dict.checkout.topupTotal, { total: formatPrice(offer.lineTotal, locale) })}
      </p>
      <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={onAdd} data-testid="topup-add">
        {dict.checkout.topupAdd}
      </Button>
    </section>
  );
}

/** The lamp a net buyer can add for 89.000, struck through against what it sells for alone. */
function NetLampCard({ product, price, regularPrice, earnsFreeShipping, locale, dict, onAdd }: { product: { name: string; image: { url: string } | null }; price: number; regularPrice: number; earnsFreeShipping: boolean; locale: Locale; dict: Pick<D, "checkout">; onAdd: () => void }) {
  return (
    <section className="rounded-sm border border-green/35 bg-surface p-4" aria-labelledby="net-lamp-title" data-testid="net-lamp-offer">
      <h3 id="net-lamp-title" className="text-caption font-semibold uppercase tracking-wide text-green">{dict.checkout.netLampTitle}</h3>
      <div className="mt-3 flex gap-3">
        {product.image ? (
          <Image src={product.image.url} alt="" width={72} height={72} unoptimized={product.image.url.endsWith(".svg")} className="size-18 shrink-0 rounded-sm object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-small font-medium">{product.name}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-2">
            <s className="text-caption text-ink-muted">{formatPrice(regularPrice, locale)}</s>
            <span className="text-subheading font-semibold text-green">{formatPrice(price, locale)}</span>
          </p>
        </div>
      </div>
      <p className="mt-3 text-caption text-ink-muted">{earnsFreeShipping ? dict.checkout.netLampBodyShip : dict.checkout.netLampBody}</p>
      <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={onAdd} data-testid="net-lamp-add">
        {t(dict.checkout.netLampAdd, { price: formatPrice(price, locale) })}
      </Button>
    </section>
  );
}

function UpsellCard({ offer, locale, dict, onAdd }: { offer: UpsellOffer; locale: Locale; dict: Pick<D, "checkout">; onAdd: () => void }) {
  const total = offer.unitPrice * offer.quantity;
  const wouldPay = offer.listPrice * offer.quantity;
  return (
    <section className="rounded-sm border border-green/35 bg-surface p-4" aria-labelledby="upsell-title" data-testid="upsell-offer">
      <h3 id="upsell-title" className="text-caption font-semibold uppercase tracking-wide text-green">{dict.checkout.upsellTitle}</h3>
      <div className="mt-3 flex gap-3">
        {offer.image ? (
          <Image
            src={offer.image.url}
            alt=""
            width={72}
            height={72}
            unoptimized={offer.image.url.endsWith(".svg")}
            className="size-18 shrink-0 rounded-sm object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-small font-medium">{offer.name}</p>
          {offer.variantTitle ? <p className="text-caption text-ink-muted">{offer.variantTitle}</p> : null}
          <p className="mt-1 flex flex-wrap items-baseline gap-2">
            <s className="text-caption text-ink-muted">{formatPrice(wouldPay, locale)}</s>
            <span className="text-small font-semibold text-green">{formatPrice(total, locale)}</span>
            <span className="text-caption font-semibold text-green">{dict.checkout.upsellBadge}</span>
          </p>
        </div>
      </div>
      <p className="mt-3 text-caption text-ink-muted">{offer.quantity === 2 ? dict.checkout.upsellTwo : dict.checkout.upsellOne}</p>
      <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={onAdd}>
        {offer.quantity === 2 ? dict.checkout.upsellAddTwo : dict.checkout.upsellAddOne}
      </Button>
    </section>
  );
}
