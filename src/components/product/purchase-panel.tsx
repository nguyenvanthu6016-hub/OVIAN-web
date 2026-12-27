"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Product, Variant } from "@/lib/commerce/types";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { t, formatPrice } from "@/lib/i18n/format";
import { cartActions, cartDrawer, pushRecent } from "@/lib/client/stores";
import { routes } from "@/lib/routes";
import { track } from "@/lib/analytics/pixel";
import { offerLineTotal, offerTable } from "@/lib/checkout/quantity-breaks";
import { BATTERY_DEAL_COUNT, BATTERY_DEAL_PRICE, earnsBatteryDeal } from "@/lib/checkout/battery-deal";
import { isDealNet, netOfferTable, netPairDiscount } from "@/lib/checkout/net-deal";
import type { CertificateCard } from "@/lib/product/certificates";

import { QuantityStepper } from "@/components/cart/quantity";
import { IconCheck, IconStar } from "@/components/ui/icons";
import { Badge, Button, Price, cx } from "@/components/ui/primitives";
import { Gallery } from "./gallery";
import { WishlistButton } from "./wishlist-button";

type D = Pick<Dictionary, "product" | "common">;

function initialSelection(p: Product): Record<string, string> {
  const v = p.variants.find((x) => x.available) ?? p.variants[0];
  return v ? { ...v.options } : {};
}

function findVariant(p: Product, sel: Record<string, string>): Variant | undefined {
  return p.variants.find((v) => p.options.every((o) => v.options[o.key] === sel[o.key]));
}

/** Gallery + purchase controls share the selected variant (for variant images). */
/** Star summary shown beside the price, so a shopper sees there are reviews before scrolling. */
export interface ReviewSummary {
  count: number;
  average: number;
  /** Pre-formatted on the server: the locale's own decimal mark. */
  averageText: string;
}

/** One rung of the quantity ladder, as the shopper reads it: take this many, pay this. */
export interface BulkOffer {
  quantity: number;
  /** What the products cost. */
  total: number;
  /** Delivery on top at this quantity — 0 once the basket earns free delivery. */
  shipping: number;
  /** Products plus delivery: the figure the shopper actually hands over. */
  payable: number;
  saving: number;
}

export function ProductPurchase({
  product, locale, dict, reviews, promises = [], certificates = [], shipFee = null, freeFromItems = null,
}: {
  product: Product;
  locale: Locale;
  dict: D;
  reviews?: ReviewSummary | null;
  promises?: string[];
  certificates?: CertificateCard[];
  /** From the same shipping rules that charge the customer, so the ladder cannot overstate. */
  shipFee?: number | null;
  freeFromItems?: number | null;
}) {
  const router = useRouter();
  const [sel, setSel] = useState<Record<string, string>>(() => initialSelection(product));
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [showSticky, setShowSticky] = useState(false);
  const mainBtn = useRef<HTMLDivElement>(null);
  const variant = findVariant(product, sel);

  useEffect(() => pushRecent(product.id), [product.id]);

  // "Looked at this product", once per product — not again when the shopper switches colour or size.
  const viewed = useRef<string | null>(null);
  useEffect(() => {
    if (viewed.current === product.id || !variant) return;
    viewed.current = product.id;
    track("ViewContent", {
      value: variant.price,
      currency: "VND",
      content_ids: [variant.id],
      content_type: "product",
    });
  }, [product.id, variant]);

  useEffect(() => {
    const el = mainBtn.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setShowSticky(!e!.isIntersecting && e!.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // A value is selectable if some available variant matches it together with the other current selections.
  const valueState = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const o of product.options)
      for (const val of o.values) {
        const ok = product.variants.some((v) => v.available && v.options[o.key] === val && product.options.every((o2) => o2.key === o.key || !sel[o2.key] || v.options[o2.key] === sel[o2.key]));
        m.set(`${o.key}:${val}`, ok);
      }
    return m;
  }, [product, sel]);

  // Read from the selected variant, so a product whose variants differ says the right thing.
  /**
   * The quantity ladder, delivery included, because a shopper comparing one against two is really
   * comparing what they pay — and two is where delivery stops being charged.
   */
  const netHere = isDealNet(variant?.sku);
  const bulkRows: BulkOffer[] = variant
    ? (netHere ? netOfferTable(variant.sku, variant.price) : offerTable(variant.sku, variant.price)).map((r) => {
        const free = freeFromItems !== null && r.quantity >= freeFromItems;
        const shipping = free ? 0 : (shipFee ?? 0);
        return { ...r, shipping, payable: r.total + shipping };
      })
    : [];
  const max = variant?.inventoryQuantity ?? null;
  const available = !!variant?.available;
  /**
   * The clock's "10 viên pin chỉ +15.000". Not ticked to begin with: this shop is paid on
   * delivery, and a parcel that costs more than the shopper remembers choosing is one that gets
   * refused at the door.
   */
  const batteryDealHere = earnsBatteryDeal(variant?.sku);
  const [withBatteries, setWithBatteries] = useState(false);
  const low = available && max !== null && max <= 3;

  /**
   * Put the item in the basket, then either show the basket or go straight to paying.
   *
   * "Mua ngay" is the same add — same AddToCart event, same quantity, same variant — and then a
   * navigation instead of the drawer. Most of this shop's visitors arrive on one product from an
   * ad and want that one thing; making them open a basket first is a step that only loses people.
   */
  const add = (then: "drawer" | "checkout" = "drawer") => {
    if (!variant || !available) return;
    // The quantity offer is applied by the server, so the value Meta is told has to be the one
    // the shopper will be charged, not the shelf price multiplied out.
    const value =
      (offerLineTotal(variant.sku, qty, variant.price) ?? variant.price * qty) - netPairDiscount([{ sku: variant.sku, quantity: qty }]);
    track("AddToCart", {
      value,
      currency: "VND",
      content_ids: [variant.id],
      content_type: "product",
      num_items: qty,
    });
    cartActions.add(
      {
        variantId: variant.id,
        productId: product.id,
        handle: product.handle,
        sku: variant.sku,
        name: product.name.value,
        variantTitle: Object.keys(variant.options).length ? variant.title : "",
        price: variant.price,
        compareAt: variant.compareAtPrice,
        image: product.images[variant.imageIndex ?? 0]?.url ?? product.images[0]?.url ?? null,
        maxQuantity: max,
      },
      qty,
    );
    // Recorded with the basket, not reported to Meta on its own: the AddToCart above stays exactly
    // what it was, and the Purchase event carries the real total from the server either way.
    if (batteryDealHere && withBatteries) cartActions.setBatteryDeal(true);
    if (then === "checkout") {
      router.push(routes.checkout(locale));
      return;
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
    cartDrawer.open();
  };

  const priceEl = variant ? (
    <Price size="lg" price={variant.price} compareAt={variant.compareAtPrice} locale={locale} labels={{ original: dict.product.originalPrice, sale: dict.product.salePrice }} />
  ) : null;

  const percent = variant?.compareAtPrice ? Math.round((1 - variant.price / variant.compareAtPrice) * 100) : 0;

  return (
    <>
      <div className="lg:col-span-7">
        <Gallery images={product.images} activeIndex={variant?.imageIndex} labels={{ gallery: dict.product.gallery, imageOf: dict.product.imageOf, zoom: dict.product.zoom, close: dict.common.close }} />
      </div>

      <div className="lg:col-span-5">
        <div className="lg:sticky lg:top-24">
          <h1 lang={product.name.lang} className={product.name.value.length > 60 ? "text-subheading font-semibold md:text-heading" : "text-heading md:text-display"}>{product.name.value}</h1>
          {product.summary ? <p lang={product.summary.lang} className="mt-2 text-ink-muted">{product.summary.value}</p> : null}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {priceEl}
            {percent > 0 ? <Badge>{t(dict.product.sale, { percent })}</Badge> : null}
          </div>

          {product.options.map((o) => (
            <fieldset key={o.key} className="mt-6">
              <legend className="mb-2 text-small text-ink">
                <span className="font-semibold">{o.name}</span>
                {sel[o.key] ? <span className="text-ink-muted">: {sel[o.key]}</span> : null}
              </legend>
              <div className="flex flex-wrap gap-2">
                {o.values.map((val) => {
                  const ok = valueState.get(`${o.key}:${val}`);
                  const active = sel[o.key] === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const next = { ...sel, [o.key]: val };
                        // If the combination doesn't exist, jump to the first variant that has this value.
                        if (!findVariant(product, next)) {
                          const v = product.variants.find((x) => x.options[o.key] === val && x.available) ?? product.variants.find((x) => x.options[o.key] === val);
                          if (v) return setSel({ ...v.options });
                        }
                        setSel(next);
                        setQty(1);
                      }}
                      className={cx(
                        "inline-flex min-h-11 items-center rounded-md border px-4 text-small transition-colors duration-150 cursor-pointer",
                        active ? "border-green bg-green text-on-green" : "border-line-strong bg-paper text-ink hover:border-green",
                        !ok && !active && "text-ink-muted line-through decoration-ink-muted/60",
                      )}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}

          {bulkRows.length ? (
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-sm border border-line" data-testid="bulk-offer">
              {bulkRows.map((r) => {
                // Marks the rung with the deepest saving -- that, and only that, is what this
                // computes. The owner chose wording about how often it is chosen (2026-12-05);
                // nothing here counts orders, so do not read the badge as a measurement.
                // Not on the nets: that wording was agreed for the lamps only.
                const best = !netHere && r.saving > 0 && r.saving === Math.max(...bulkRows.map((x) => x.saving));
                return (
                  <li key={r.quantity} className={cx("flex items-center gap-3 px-3 py-2.5", best && "bg-surface-alt")}>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small font-semibold">
                        {t(dict.product.ladderRow, { count: r.quantity })}
                        {best ? (
                          <span className="rounded-full bg-green/12 px-2 py-0.5 text-caption font-semibold text-green">{dict.product.ladderBest}</span>
                        ) : null}
                      </span>
                      <span className="block text-caption text-ink-muted">
                        {[
                          t(dict.product.ladderEach, { price: formatPrice(Math.round(r.total / r.quantity), locale) }),
                          r.shipping === 0 ? dict.product.ladderFreeShip : t(dict.product.ladderShip, { fee: formatPrice(r.shipping, locale) }),
                        ].join(" · ")}
                      </span>
                      {r.saving > 0 ? (
                        <span className="block text-caption font-medium text-green">
                          {t(dict.product.ladderSaving, { amount: formatPrice(r.saving, locale) })}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-subheading font-semibold">{formatPrice(r.payable, locale)}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {netHere ? <p className="mt-2 text-caption text-ink-muted" data-testid="net-mix-note">{dict.product.netMixNote}</p> : null}

          {batteryDealHere && available ? (
            <label
              className={cx(
                "mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded-sm border px-3 py-2.5 transition-colors duration-150",
                withBatteries ? "border-green bg-surface-alt" : "border-line hover:border-green",
              )}
              data-testid="battery-deal"
            >
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-[var(--color-green)]"
                checked={withBatteries}
                onChange={(e) => setWithBatteries(e.target.checked)}
                data-testid="battery-deal-toggle"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2 text-small font-semibold">
                  {t(dict.product.batteryDealLabel, { count: BATTERY_DEAL_COUNT })}
                  <span className="text-green">{t(dict.product.batteryDealPrice, { price: formatPrice(BATTERY_DEAL_PRICE, locale) })}</span>
                </span>
                <span className="block text-caption text-ink-muted">{dict.product.batteryDealNote}</span>
              </span>
            </label>
          ) : null}

          <p className={cx("mt-5 flex items-center gap-2 text-small", available ? "text-green" : "text-danger")} aria-live="polite">
            <span aria-hidden="true" className={cx("size-2 rounded-full", available ? "bg-green" : "bg-danger")} />
            {!available ? dict.product.soldOut : low ? t(dict.product.lowStock, { count: max! }) : dict.product.inStock}
          </p>

          <div ref={mainBtn} className="mt-4 flex flex-wrap items-center gap-3">
            <QuantityStepper id="pdp-qty" value={qty} onChange={setQty} max={max} labels={{ quantity: dict.product.quantity, decrease: dict.product.decrease, increase: dict.product.increase }} />
            <Button size="lg" className="min-w-48 flex-1" disabled={!available} onClick={() => add("checkout")} data-testid="buy-now">
              {available ? dict.product.buyNow : dict.product.soldOut}
            </Button>
          </div>
          {available ? (
            <Button size="lg" variant="secondary" className="mt-3 w-full" onClick={() => add("drawer")} data-testid="add-to-cart">
              {added ? <><IconCheck size={20} /> {dict.product.added}</> : dict.product.addToCart}
            </Button>
          ) : null}
          {promises.length ? (
            /* Below the buttons, not above them: five lines of reassurance pushed "Mua ngay"
               off the bottom of a phone screen, and a reason to buy is no use to someone who
               has to scroll to find the way to buy. */
            <ul className="mt-4 space-y-0.5" data-testid="product-promises">
              {promises.map((line) => (
                <li key={line} className="flex items-start gap-1.5 text-caption text-ink">
                  <IconCheck size={14} className="mt-0.5 shrink-0 text-green" />
                  {line}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-3">
            <WishlistButton variant="full" productId={product.id} name={product.name.value} labels={{ save: dict.product.save, saved: dict.product.saved }} />
          </div>
          {reviews ? (
            <a
              href="#reviews-title"
              data-testid="rating-jump"
              className="mt-4 inline-flex items-center gap-2 rounded-md py-1 text-small text-ink hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <span className="inline-flex items-center gap-0.5 text-green" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => <IconStar key={i} size={16} filled={i <= Math.round(reviews.average)} />)}
              </span>
              <span className="font-semibold">{reviews.averageText}</span>
              <span className="text-ink-muted">({t(dict.product.reviewsCount, { count: reviews.count })})</span>
            </a>
          ) : null}
          {variant?.sku ? <p className="mt-4 text-caption text-ink-muted">{dict.product.sku}: {variant.sku}</p> : null}

          {certificates.length ? (
            /* Beside the buy decision, where a shopper weighing a mains-powered lamp will see it.
               Small rectangles, not big tiles: this is reassurance, and it must not push the
               product detail further down the page than it already is. Each chip still names
               what its own document covers, because two of these are EMC and not safety. */
            <section className="mt-5 border-t border-line pt-4" aria-labelledby="certs-title" data-testid="certificates">
              <h2 id="certs-title" className="text-caption font-semibold uppercase tracking-wide text-green">
                {dict.product.certificates}
              </h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {certificates.map((c) => (
                  <li key={c.id}>
                    <a
                      href={c.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`${c.label} — ${c.scopeText}`}
                      className="flex min-h-11 flex-col justify-center rounded-sm border border-line bg-surface-alt px-2.5 py-1 leading-tight transition-colors hover:border-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
                    >
                      <span className="text-caption font-semibold text-green">{c.badge}</span>
                      <span className="text-[0.6875rem] text-ink-muted">{c.short}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>

      {/* Mobile sticky purchase bar */}
      <div data-testid="sticky-buy" className={cx("fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-sm transition-transform duration-200 lg:hidden", showSticky ? "translate-y-0" : "translate-y-full")} aria-hidden={!showSticky}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-caption text-ink-muted">{product.name.value}{variant && Object.keys(variant.options).length ? `, ${variant.title}` : ""}</p>
            <p className="text-small font-semibold">{variant ? formatPrice(variant.price, locale) : ""}</p>
          </div>
          <Button size="lg" disabled={!available} onClick={() => add("checkout")} tabIndex={showSticky ? 0 : -1} data-testid="sticky-buy-now">
            {available ? dict.product.buyNow : dict.product.soldOut}
          </Button>
        </div>
      </div>
    </>
  );
}
