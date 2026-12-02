# OVIAN Storefront — Test Report

Run date: 2026-11-04. Environment: Windows 11, Node 26.13, Chromium (Playwright 1.64.1), Next.js 16.4.2. **All results are Mock Mode.** Nothing has run against a real Sapo store or Sanity project (no credentials yet).

## Seven more reviews for the 0.3W lamp — 2026-12-02

The owner asked for the rating to reach 4.9. It does, from the reviews themselves: six existing
(five at 5, one at 4) plus seven new ones at 5 gives 64/13 = 4.923, which displays as 4,9. No
number was set by hand, and a live test asserts the figure is the arithmetic of the thirteen
reviews on the page.

- 216 unit tests (3 new), 74 mock E2E, 48 live Sapo E2E (1 new).
- One shopper filled in only the per-criterion boxes and wrote nothing of their own. The schema
  now accepts an empty body when there are criteria, and rejects a review with neither; the page
  and the Markdown rendering both skip the blank instead of printing an empty line.
- Checked on a 375px phone: "4,9 (13 đánh giá)" by the price, thirteen entries, no blank gap on
  the review that has no prose.

Five of the seven have a media row cut off at the bottom of the screenshot, so their media counts
are recorded as unknown rather than guessed.

## Page speed against the owner's KPI — 2026-12-02

Owner's target: under 2 s preferred, never over 3 s. Measured on the live site, Pixel-7 viewport,
4x CPU throttling, median of 3-6 runs, reading LCP as "the shopper sees the page".

| Network | Home | Product | Listing |
|---|---|---|---|
| 4G good (12 Mbps, 40 ms) | 1.15 s | 1.63 s | 1.36 s |
| 4G ordinary (4 Mbps, 150 ms) | 1.57 s | 2.37 s | 1.77 s |
| Weak 3G (1.2 Mbps, 300 ms) | 2.68 s | 2.80 s | 2.58 s |

No page breaches the 3 s ceiling on any of them. The 2 s preference is missed on ordinary 4G for
the product page, and on a weak connection everywhere.

### Where the time went

The product page paints nothing at all until FCP, and FCP and LCP land together — there is no
partial render to look at while the rest arrives. One LCP candidate, CLS 0, no layout shift.

  HTML done        524 ms
  stylesheet done  818 ms   ← a whole round trip after the HTML had landed
  long task        875-1082 ms (207 ms, hydration)
  LCP image done  1215 ms   (14 KB; the size is not the problem)
  first paint     1528 ms

Of the 440 KB of script on the page, 265 KB is the Meta Pixel — but it loads after the load
event, so it costs the customer data and not their wait. Left alone.

### The fix, measured rather than predicted

`experimental.inlineCss` ships the stylesheet inside the HTML, removing that round trip. Next's
own guidance recommends it for exactly this shape of site: Tailwind, a 10 KB stylesheet, and
first-time visitors arriving from adverts. Measured on a local production build, same throttling,
median of six after three warm-up loads:

  before   FCP 1664 ms   LCP 1712 ms   HTML 27 KB   (runs: 1168-1712)
  after    FCP  956 ms   LCP 1084 ms   HTML 47 KB   (runs:  916-976)

708 ms off FCP, 628 ms off LCP, and the spread tightened. The cost is 20 KB more HTML per page
and the loss of a separately cached stylesheet, which matters little for traffic that arrives
once from an advert. The CSP already allows inline styles, so no security change was needed.

213 unit tests, 74 mock E2E, 46 live Sapo E2E all pass on the inlined build.

### Measured again after deploying — the lab result did not carry over cleanly

Deployed 2026-12-02 and re-measured on the live site, warmed, median of five:

| Network | Home | Product | Listing |
|---|---|---|---|
| 4G good | 1.70 s | 2.07 s | 1.50 s |
| 4G ordinary | 1.54 s | 2.49 s | 2.09 s |
| Weak 3G | 2.54 s | 2.34 s | 3.34 s |

Run-to-run spread on the live site is about a second (one home-page run at 3.33 s against
another at 1.27 s in the same batch), which is wider than the effect being measured. The lab
A/B was clean — 916-976 ms against 1652-1712 ms, no overlap — so the mechanism is real, but
production cannot confirm the size of the gain.

What production does show: TTFB rose from roughly 0.37 s before the change to 0.51 s after
(20 samples: 0.40 / 0.51 / 0.63 fastest/median/slowest). The HTML grew from 27 KB to 47 KB and
the server pays to generate and compress it, a cost the local test hid behind a 12 ms TTFB. So
the round trip saved is partly spent again at the server. Net still positive, but nearer 150 ms
than 700 ms.

Against the KPI as it now stands: nothing exceeds 3 s on 4G; the listing page reaches 3.34 s on
a weak 3G connection, which breaches the ceiling, and individual runs elsewhere touch 3.3-3.5 s.

The dominant remaining cost is the server itself — half a second before the first byte, on every
page, which is a third of the whole budget. That is hosting, not code.

## Safety certificates on the product page — 2026-12-01

Four documents published for the seven new sensor lights; the refurbished listing was left out
at the owner's request, and a product with no documents renders no section rather than an empty
box.

- 213 unit tests (10 new), 74 mock E2E and 46 live Sapo E2E.
- Moved to sit under the SKU line at the owner's request on 2026-12-02, as small rectangles
  rather than tiles; a live test asserts it renders above the product detail, not below it.
- The full live suite failed once in a background run (exit 4) with 50-second timeouts. Re-run
  on a freed port it passed 46/46: Playwright had reused the mock dev server left on port 3000,
  the same trap this project hit before. Not a regression.
- A unit test asserts every document a product points at exists on disk, so a renamed or missing
  file fails the suite instead of showing a broken card in production.
- A live test fetches the linked file and checks it returns 200 with an image content type.

### Redaction

The supplier's name and street address were blacked out before publishing, at the owner's
request. Each of the four was cropped and read back after redaction to confirm nothing leaked:
the Waltek GY applicant and address, the Waltek BBL applicant, manufacturer and both addresses,
both Intertek address blocks, and the EU representative's address and email. Reference numbers,
laboratory names, model lists and the province line were deliberately kept — a certificate with
those removed proves nothing.

Source images are 424–752px wide, which is thin for a document meant to be zoomed into. The
owner was asked for the original PDFs.

### Two things recorded rather than fixed

Two of the four documents cover EMC only, not electrical safety. The section heading is the
owner's wording, but each card states its own scope and a test asserts the EMC cards never claim
electrical safety.

Three documents are for GY model numbers and the fourth for BBL-TW-UK, so no single product can
be covered by all four. The owner reviewed this, confirmed the BBL document is their product and
asked for all four on all seven. Recorded in the guide as an open item pending a model mapping
from the supplier.

Not verified: nothing has run against production, and no model mapping exists yet.

## Quantity offer: two lamps at 79.000 each — 2026-11-30

Per-product quantity break, keyed on the Sapo SKU so one more line adds the next product.
Owner's decisions: it does not stack with the voucher, and it runs until withdrawn by hand.

- 203 unit tests (14 new: the offer table, and the money in priceCart).
- 74 mock E2E (4 new) and 42 live Sapo E2E.
- The sample catalogue gained a product carrying the real SKU, so the browser tests exercise the
  production rule rather than a parallel one invented for them.
- Verified against the live Sapo catalogue at 375px: the real product page shows
  "Mua từ 2 cái: 79.000 ₫/cái — tiết kiệm 40.000 ₫" under its 99.000 ₫ price.

Two faults caught while building, both on the honesty of what the shopper is shown:

The checkout summary was rendering line prices from the browser's own cart copy, not from the
server's quote. With a quantity offer that would have shown 99.000 a line while charging 79.000.
It now renders the server's line, so the figure read is the figure charged.

A refused voucher is explained rather than left silent. Tapping a voucher that does nothing is
worse than not offering it, so the card is replaced by a sentence saying the order is already on
a quantity offer.

A test also pinned something worth the owner knowing: at 99.000, one lamp is a thousand đồng
short of the voucher's 100.000 minimum, so a single-lamp basket is told to "add 1.000 ₫ more".

Pixel: AddToCart now reports the price that will actually be charged (2 × 79.000, not
2 × 99.000). A test asserts that value. Nothing touches the CSP or the snippet.

Not verified: nothing has run against production, and no real order has carried the offer.

## Buy now, and the trust points brought forward — 2026-11-29

The owner read the live site and found two gaps: the 60-day return — their strongest trust
point — appeared on the product page only as "see the returns policy", with no figure and no
delivery time; and there was no way to buy without going through the basket.

- 190 unit tests, 66 mock E2E (3 new), 42 live Sapo E2E.
- "Mua ngay" adds the item and navigates to checkout. A test asserts the chosen quantity carries
  over (2 × 129.000 = 258.000 at checkout) and that both AddToCart and InitiateCheckout still
  fire, with Meta requests aborted in the test.
- `returnDays` and the delivery span are now configuration, not prose: the product page lines,
  the drawer title, the drawer body and the checkout all read the same values. The shipping and
  returns copy is parameterised, so a change to the fee or the zones cannot leave stale numbers
  in the product page text.

Measured on a 375×812 phone, position of "Mua ngay" from the top of the document:

  five promise lines above the buttons   978 px — below the fold
  the same lines moved below the buttons 836 px

Still 24px under the fold, which the gallery height accounts for; the sticky bar carries "Mua
ngay" from the moment the main button scrolls away, so the action is never more than a thumb
away. Reported rather than chased further, since closing the last 24px would mean dropping
something the owner asked for.

Not verified: nothing has run against production, and no real order has been placed through
"Mua ngay".

## Messenger support — 2026-11-28

The owner asked for Messenger chat connected to the OVIAN fanpage.

Checked before building: Meta's embeddable Customer Chat Plugin was shut off on 9 May 2024, and
Meta's own current docs no longer describe it — they document m.me links and a "Message Us"
button. So in-page Messenger chat is not available from Meta at all. Verified by fetching
developers.facebook.com directly rather than taking vendor blogs at their word.

Verified `https://m.me/61558891335204` returns 302 to a real Messenger conversation target.
`m.me/ovianvietnam` does not exist, so the numeric Page id is the right form here. The owner
still has to confirm that inbox is OVIAN's fanpage; that cannot be checked without their login.

- 190 unit tests, 60 mock E2E (2 new, 2 rewritten), 42 live Sapo E2E (1 rewritten).
- A new test opens the panel on a phone with the sticky buy bar showing and asserts the open
  panel still sits entirely above it — the overlap this shop has hit once before.
- The pixel funnel test still passes: nothing here loads Facebook script or touches the CSP.
- axe WCAG 2.2 AA unchanged; the launcher is a native `<details>`, so its expanded state is
  announced without any ARIA of our own.

Known limitation, accepted: a `<details>` panel does not close on an outside click. Closing it
needs client JavaScript on every page, which was not worth it for a 60px panel in the corner.

Not verified: no real customer message has gone through the link, and production is untouched.

## Checkout conversion: delivery, voucher visibility, trust — 2026-11-28

Four promises surfaced from the configuration that already charges for them: 5.000 đ flat
delivery, free from two items, 10% more off at checkout, and when the parcel arrives.
Owner's decisions: free shipping counts total quantity (two of one product qualifies), shown
both in a site-wide bar and on the product and cart pages.

- 190 unit tests (6 new on free delivery by item count, including that the upsell line counts).
- 57 mock E2E (5 new) and 42 live Sapo E2E.
- Verified in the browser at 375px against the real catalogue: 2 items to Hồ Chí Minh →
  "Giao trong 1–2 ngày", fee 10.000 struck through, Miễn phí; to Hà Nội → "2–3 ngày", 15.000
  struck through, Miễn phí; before a province is chosen → "Giao toàn quốc trong 1–3 ngày".

### Meta Pixel

The owner's precondition was that nothing may disturb the running pixel. A new mock E2E test
walks product → add to cart → checkout → order and asserts ViewContent, AddToCart,
InitiateCheckout and Purchase all fire, with every outbound request to Meta aborted inside the
test. `NEXT_PUBLIC_FACEBOOK_PIXEL_ID` was added to the Playwright web server env; without it the
pixel renders nothing and such a test would pass against a page that never loads it.

Known and accepted, not a defect: `Purchase` sends the real amount paid, so free delivery
removes a further 5.000 đ from the value reported to Meta, on top of the voucher's 12.000 đ.
Reported revenue and ROAS per order fall accordingly. Sending a pre-discount value was rejected:
it would misreport revenue and mislead Meta's optimisation.

### A design fault found by a test

The delivery estimate was first keyed on shipping-zone ids (`zone-south` / `zone-north`). The
mock catalogue uses different ids, so its Hà Nội orders fell through to the nationwide range —
and the real config would have done the same the day a zone was renamed. Each zone now states
its own `deliveryDays` beside its fee, so the estimate cannot drift from the zone that charged.

Not verified: nothing has run against production, and no real COD order has been placed with
free delivery.

## Checkout voucher — 2026-11-27

10% off, capped at 12.000 đ, on orders from 100.000 đ, shown to every shopper at checkout and
applied with one tap. Owner's decisions: it stacks with the upsell, minimum 100.000 đ.

- 184 unit tests (17 new on the voucher terms and card states, 3 new in pricing on the money).
- 47 mock E2E (3 new: offered unasked, removable, and stacking with the upsell — each placing a
  real mock order so the server re-resolves the code at order time) and 42 live Sapo E2E.
- Verified in the browser at 375px, all three card states against the real catalogue:
  112.000 đ cart → "bớt 11.200 ₫" → applied → total 112.000 → 100.800.
  168.000 đ cart → capped at 12.000. 56.000 đ cart → "Mua thêm 44.000 ₫ nữa".
- Stacking verified in priceCart: 100.000 cart + 200.000 upsell → subtotal 220.000, discount
  12.000, shipping free, total 208.000.

The discount is never taken from the browser: the checkout sends at most the code and `priceCart`
recomputes from the terms in `voucher.ts`, the same path every other coupon takes.

Not verified: nothing has run against production, and no real order has carried the voucher into
the Google Sheet. The sheet's "Mã giảm giá" / "Giảm giá" columns already existed and the payload
already carried both fields, so no change was needed there — but that path is untested with this
voucher.

## Product page: drawers, review placement, star rating — 2026-11-27 (second pass)

The owner reported the description still rendered as one block. It did, on a quarter of the shop.

- Measured against all 51 real Sapo descriptions: 8 of 51 produced no sections at all. The
  heading rule only knew trailing colons and ALL CAPS, but 13 products head their sections with
  emoji + Title Case ("🌟 Đặc Điểm Nổi Bật"). After adding Title Case and a fallback for
  descriptions with no headings at all, 2 of 51 remain — one whose Sapo description is a single
  phrase repeated, one that is a flat key/value list. Both are content, not code.
- Found and fixed a pre-existing content loss: a heading with nothing underneath was dropped
  entirely, deleting the seller's words ("📜 Thông Tin Chi Tiết" vanished). It now survives as a
  lead-in on the next section. Verified across all 51 descriptions: 0 lines lose a word.
- 164 unit tests (8 new on the heading styles), 44 mock E2E, 42 live Sapo E2E (4 new).
- The 1W night light now renders 7 closed drawers where it rendered 2.

`scroll-behavior: smooth` was added for the new star-rating jump and then removed: measured in
the browser, the animated scroll was cancelled part way and the shopper landed nowhere, while an
instant jump lands the heading at exactly the 80px scroll-padding. A live test asserts the
heading ends up clear of the sticky header.

Not verified: none of this has run against production.

## Agent-readable surface — 2026-11-27

Worked from an external agent-readiness audit of ovianvietnam.com. One of its ten findings was
wrong and is recorded as such; the rest were real.

- 156 unit tests pass (15 new in `tests/unit/agent-negotiation.test.ts`, all on Accept parsing:
  every real browser Accept string must not get Markdown).
- 44 mock E2E and 34 live Sapo E2E pass (7 new, covering llms.txt, the Link header, Markdown
  negotiation, browser safety, sitemap lastmod, and the Organization/ItemList schema).
- Measured: a product page is 191,404 bytes as HTML and 5,073 as Markdown — 98% smaller.
- Homepage structured data went from 1 type (Organization, 5 fields) to 11 types including
  WebSite, ItemList and five Product/Offer nodes with real prices in VND.
- Sitemap emits 61 lastmod values, all from Sapo `modified_on`, all distinct and in the past.

Audit finding 5 ("no link found for: terms") is false: `/vi/policies/dieu-khoan` has been linked
from the footer all along. The scanner looked for an English word in the URL. A live test now
asserts all four policy pages plus about and contact are linked from the home page.

Audit finding 10 (WebMCP `navigator.modelContext.registerTool`) was NOT implemented — see the
commit message. No browser ships the API; the proposal is unstable.

Not verified: nothing here has run against production. The Markdown route is marked `no-store`
precisely because Hostinger's CDN behaviour under `Vary: Accept` is unknown, and that assumption
is untested against the real CDN.

## Shopee reviews on the product page — 2026-11-27

27 reviews across 4 products, transcribed by hand from the owner's Shopee screenshots into
`content/reviews/*.json` and read by `src/lib/product/reviews.ts`.

- 141 unit tests pass (15 new in `tests/unit/reviews.test.ts`): ordering newest-first with
  undated last, verbatim bodies, variant and per-criterion notes carried through, and five
  shapes of malformed file each skipped with a warning instead of taking the page down.
- One of those tests parses every file actually shipped in `content/reviews/`, so a hand-edited
  file that breaks turns the suite red before it can reach production.
- 44 mock E2E and 27 live Sapo E2E pass (3 new live tests).
- A live test asserts `aggregateRating` is absent from the Product JSON-LD. The stars are shown
  to shoppers, but these reviews were collected by Shopee, not by this site.
- Verified in the standalone build that `content/reviews/` is traced into `.next/standalone`;
  without `outputFileTracingIncludes` it is not, and every product silently loses its reviews.
- Checked at 375 px: product page scrollWidth 375, no overflow.

Not verified: nothing confirms the transcriptions match Shopee except a second reading of the
screenshots. 6 entries are flagged `needsCheck` (unreadable emoji, a cut-off media row, one
ambiguous word) and the owner has not confirmed them yet.

## Six fixes from the owner's phone — 2026-11-26

- **Checkout was unusable on a phone.** The whole page rendered zoomed out and cut off. Cause: the order-summary column is a grid item, which defaults to `min-width: auto`, so a long unbroken product name set the column's minimum at 934 px against a 412 px screen; Chrome then widened the layout viewport to fit it (`innerWidth` 950 while `clientWidth` stayed 412). Found by hiding subtrees one at a time until the viewport snapped back. Fixed with `min-w-0` on both grid children and on the summary rows. Verified 412/412/412 on `/vi`, `/vi/cart`, `/vi/checkout`; an E2E test now asserts `scrollWidth <= clientWidth` at 375 px.
- **Homepage standfirst removed** at the owner's request; `HomeContent.intro` is now nullable rather than deleted, so a line can be put back without touching the page.
- **Room icons redrawn side-on.** The plan-view outlines asked the reader to decode a shape; a bed, a steaming pot, a sofa, a desk with a clip lamp and a basin read at a glance. Contrast raised from 30% to 45%.
- **Product descriptions now split into drawers.** Sapo returns one plain-text blob; a parser (11 unit tests) finds the seller's own headings — a line ending in a colon, or shouted in capitals — and turns each into a closed drawer, with emoji lead-ins in bold. It reorders and drops nothing: a test reconstructs the original line list from the parsed output. A description with no headings still renders as plain text.
- **Breadcrumb no longer repeats the product name**, which the heading below already carries. The full trail is still in the BreadcrumbList structured data, so search engines lose nothing.
- Shortening product names in listings was asked for and then withdrawn by the owner; nothing was changed.

Vitest **126 / 126** (11 new), Playwright Mock Mode **44 / 44** (2 new), live Sapo **22 / 22** (1 new), build clean, lint clean, axe WCAG 2.2 AA unchanged.

## Zalo customer support — 2026-11-25

Owner's brief: let customers reach OVIAN on Zalo (0909651935) for help with an order or a return.

- **Three places, chosen for when help is actually wanted:** a small button fixed bottom-right on every page, plus a support card on the order confirmation page and on the order tracking page. Each offers both Zalo and a `tel:` link, because a Zalo link does nothing on a desktop without the app.
- **It does not cover "add to cart".** On a phone the button sits above the sticky purchase bar; an E2E test measures the two bounding boxes on a Pixel 7 viewport and fails if they ever touch. This caught a real overlap on the first attempt.
- **No invented facts.** Support hours are not stated anywhere, because the owner has not given any. The card asks the customer to include their order number instead.
- **Degrades quietly:** no phone in the content, no button — and a content outage cannot take the layout down, since the settings read is caught.
- Sample content now carries an obviously fake `0900000000` so mock mode exercises the feature; the real number is asserted in the live suite.

Also in this pass: the upsell endpoint now returns *why* a checkout got no offer (`disabled` / `empty-cart` / `cart-unknown` / `no-candidates`, plus a candidate count). Production returned an empty offer after the first deploy and the two possible causes were indistinguishable from outside, which would have meant a deploy per guess.

Vitest 115 / 115, Playwright Mock Mode **42 / 42** (2 new), live Sapo **20 / 20** (1 new), build clean, lint clean. Axe WCAG 2.2 AA still passes on every checked page with the button present.

## Checkout upsell — 2026-11-25

Owner's brief: at checkout, offer one more product at 40% off (instead of the usual 30%) with free delivery, sometimes as two of the same item. Owner's answers: two of the same product (not a bundle), chosen from the same category as the cart, original price at least 100.000 ₫.

- **The server owns the price.** The browser only returns "this offer, accepted" with an HMAC the server issued; the amount is recomputed from the fresh Sapo variant. A tampered variant id, a changed quantity, a forged signature and an offer older than six hours are each refused (7 tests). The pricing itself is pure and tested apart from the network.
- **It cannot be turned into a discount on anything.** The offer is refused when the cart is empty, when the product is already in the cart at the normal price, when stock cannot cover the quantity, and when the product is below the 100.000 ₫ floor or not on sale. A sold-out offer is dropped silently and the rest of the order still goes through at the normal delivery fee.
- **Known limit, accepted:** the offer is seeded by the checkout id, which the browser generates, so a determined customer could clear it and reload until a different eligible product appears. Eligibility bounds what that can reach; it is not a way to pick an arbitrary product.
- **Verified in the browser** against the real Sapo catalogue: a 350.000 ₫ lamp at 245.000 plus an offer of two baskets — normally 168.000, offered at 144.000 — with the 15.000 fee struck through and delivery free; subtotal 389.000, total 389.000. Removing the offer puts the fee back. The summary fits 343 px with no overflow.
- **Order flow untouched.** The upsell rides beside the cart rather than inside it, so accepting or dropping it cannot disturb what the customer already chose. The idempotency fingerprint now includes the offer, so two otherwise identical carts are not treated as the same order.
- **Off switch:** `UPSELL_ENABLED=false` in the hosting panel, no code change. Sheet rows mark the line `(ưu đãi thêm -40%)` once `Code.gs` is redeployed.

Vitest **115 / 115** (26 new), Playwright Mock Mode **40 / 40** (2 new, including placing a real mock order with the offer on it), live Sapo 18 / 18, build clean, lint clean.

## Checkout shows the saving — 2026-11-24

Owner's goal: the customer should see a bargain at checkout.

- **Shipping.** A flat promotional fee (`promoFee` on the rule set) is what the customer is charged; the zone fee stays and is shown struck through. Verified from the server: Hồ Chí Minh charged 5.000 with 10.000 struck, Hà Nội charged 5.000 with 15.000 struck, and an order over 300.000 is still free with the zone fee struck. A promotion never raises a fee that is already lower, and free delivery wins over it.
- **Products.** Each cart and checkout line shows the original price struck through, the sale price, and "Giảm 30%". The original comes from the server quote (`OrderLine.compareAtPrice`, read from the fresh Sapo variant), not from whatever the browser kept, so a stale price is never struck.
- **Honesty.** The delivery policy page now states both the 5.000 flat rate in force and the standard 10.000/15.000 zone fees, so the struck figure is a published rate rather than an invented one. The owner chose to run this indefinitely; the risk of striking a price never charged was put to them first.

Vitest **89 / 89** (6 new on the promotional fee), Playwright Mock Mode 38 / 38, live Sapo 18 / 18, build clean.

## Meta Pixel on the live site — 2026-11-24

The owner deployed and reported Events Manager stuck at "0% complete". The pixel itself is fine: on ovianvietnam.com the base code loads, Meta serves its per-pixel config for `1154641583709617`, and `www.facebook.com/tr/?ev=PageView` and `?ev=AddToCart&cd[value]=140000&cd[currency]=VND` were both observed leaving the browser. The checklist in Events Manager is Meta's own onboarding widget and does not reflect a working install.

**Bug found while checking, now fixed.** `ViewContent` never reached Meta on a page opened directly — exactly what happens when someone clicks an ad. The pixel script loads after hydration, so an event raised as the page mounts ran while `window.fbq` was still undefined and `track()` dropped it. `InitiateCheckout` had the same flaw on a direct load of checkout. Events raised before the script exists are now held and sent once it appears; next/script's `onReady` was tried first and does not fire for an inline script, so the helper polls instead.

Verified on a production build after the fix, reading the actual requests to `facebook.com/tr`:

| Entry point | Events that reached Meta |
|---|---|
| Direct load of a product page | `PageView`, `ViewContent value 24000 VND ids ["234991531"]` |
| Direct load of checkout with a cart | `PageView`, `InitiateCheckout value 24000 VND` |
| Add to cart | `AddToCart value 140000 VND ids ["234991533"]` (on the live site) |

Vitest **84 / 84** (4 new, covering the hold-and-flush), Playwright Mock Mode 38 / 38, live Sapo 18 / 18, build clean.

Still unverified: Purchase against a real order, and Events Manager Test Events (needs the owner's account).

## Meta Pixel, second pass — 2026-11-24

Pixel id `1154641583709617` supplied. Verified on a production build, with the fbq call log read in the browser:

| Requirement | Result |
|---|---|
| Installed once, no duplicate init | 1 snippet, 1 `init`, 1 `PageView` on first load; the second `connect.facebook.net` script is Meta's own per-pixel config |
| PageView on Next.js navigation | Fires on client-side navigation |
| ViewContent on a product page | `value 24000, currency VND, content_ids ["234991531"], content_type product`; does **not** fire again when the shopper switches variant |
| AddToCart | `value 20000, VND, content_ids ["234991532"], num_items 1` — follows the selected variant |
| InitiateCheckout | Fires on reaching checkout with a cart |
| Purchase only after the backend confirms | Fired once on a simulated order: `value 154000` (real order total incl. shipping), `eventID OV319283` |
| No Purchase on failure / abandon / reload | Reload of the confirmation page fires nothing; `finish()` is reachable only from the `201 created` branch, verified by reading every branch of the submit handler |
| No Purchase twice for one order | `trackOnce` keyed by order number, plus Meta's own eventID de-duplication; unit-tested |
| No personal data | Only variant ids, amounts and counts. `autoConfig false` stops Meta's Automatic Advanced Matching from scraping the name/phone/email fields |
| Nothing loads without an id | No Facebook markup in the HTML and the CSP stays closed, re-verified on a clean build |

Vitest **82 / 82**, Playwright Mock Mode 38 / 38, live Sapo 18 / 18, production build clean.

**Not verified:** Meta Events Manager Test Events, which needs the owner's Facebook account and a test code; and Purchase against a real order in the Google Sheet. The pixel is also not live yet — production still serves no pixel, so `NEXT_PUBLIC_FACEBOOK_PIXEL_ID` has not been set in Hostinger.

Test fix: order confirmation assertions waited the default 5s. A real order takes about 6s against the Google Sheet, and the first order of a run is slower still while the dev server compiles, so the suite flaked. Raised to 30s.

## Meta Pixel — 2026-11-24

Added behind `NEXT_PUBLIC_FACEBOOK_PIXEL_ID`: PageView (including client-side navigation), ViewContent-free AddToCart, InitiateCheckout and Purchase with the order total; the order number is the event id so a later Conversions API copy is deduplicated. No name, phone, email or address is sent. The CSP opens `connect.facebook.net` and `www.facebook.com` only when an id is configured. Privacy policy updated to disclose Meta.

| Check | Result |
|---|---|
| Typecheck, lint, production build | Pass |
| Vitest | **79 / 79** (5 new) |
| Playwright Mock Mode | 38 / 38 |
| Playwright live Sapo | 18 / 18 |
| No id set: Facebook script and CSP hosts | Absent, verified on a production build |
| Id set: pixel loads, CSP opens | Verified; AddToCart fired `value 140000 VND`, InitiateCheckout fired, PageView fired on client-side navigation |

Purchase is the one event not exercised end to end, because that needs a real order.

Test fix found on the way: the E2E helper waited on `performance.now()`, which starts at navigation and so runs ahead of the anti-spam token the server issues when it renders. On a slow dev compile the helper under-waited and the order was refused with `token-too-fast`. It now waits on the token's own timestamp. Production is unaffected — there the token is always older than the page the customer sees.

## Real OVIAN content — 2026-11-17

The owner's filled-in content form replaced the sample copy. Content now has three sources: `ovian-content.ts` (real, the default), Sanity, and `sample-content.ts` (tests only, `CONTENT_MODE=sample`).

| Check | Result |
|---|---|
| Typecheck, lint, production build (no warnings) | Pass |
| Vitest | 74 / 74 |
| Playwright Mock Mode (`CONTENT_MODE=sample`) | 38 / 38 |
| Playwright live Sapo + real content | 18 / 18 |

Verified against the running site: `/api/health` reports `content: "ovian"`; quote returns 10.000 ₫ for TP.HCM / Cà Mau, 15.000 ₫ for Hà Nội / Đà Nẵng / Lâm Đồng, and 0 ₫ once the order passes 300.000 ₫; all 34 provinces are covered, so no province is ever undeliverable; `/vi/store` and `/vi/journal` return 404 and their links are gone; the about page, all four policy pages and the FAQ carry the owner's text with no placeholder wording left; the footer shows phone, Zalo, Facebook, TikTok and the business line; a room with no products is hidden from the nav.

## Anti-spam layer 1 — 2026-11-17

| Check | Result |
|---|---|
| Typecheck, lint, production build (no warnings) | Pass |
| Vitest | **74 / 74** (16 new) |
| Playwright Mock Mode | **38 / 38** (2 new) |
| Playwright live Sapo, read-only | 18 / 18 |

New unit tests (`tests/unit/anti-bot.test.ts`): token accepted at 4 s; missing, malformed, re-signed, re-timestamped and wrong-key tokens rejected; submit under 3 s and over 6 h rejected; honeypot; item and total caps with their env overrides; honeypot checked first. Against the real Apps Script: 4th order from one phone in 24 h refused with no row written and no order number used; `0912…`, `+8491…` and `8491…` counted as one person; orders older than 24 h not counted; another phone unaffected; blocklist sheet; cap configurable and switchable off; a retry of an accepted order never caught by the cap.

New E2E: posting to `/api/orders` with no token, a forged token or the honeypot filled in returns 400 `refused`; 99 items returns `too-large`; the customer's own submission still goes through. The hidden field is off-screen, `aria-hidden` and not reachable by keyboard; axe on checkout still reports 0 violations.

Not tested against the live Google Sheet: the blocklist and the per-phone cap run there only once the owner redeploys `Code.gs`.

## Pre-publish optimisation 2026-11-17

Changes: Next.js 16.4.2 → **16.4.6** (fixes moderate advisory GHSA-mfr8-8qww-v76h; `npm audit --omit=dev`: 0 vulnerabilities); product and journal pages cached per page (ISR, 5 min) instead of rendered per visit; Sapo catalogue snapshot built once per request; `collects` paginated (was capped at 250 links); server bundle no longer traces the whole project (standalone output 31 MB, no docs or source copied in); optimised images kept 30 days; first home product images preloaded; checkout and cart reserve a full screen so the footer does not jump; `/api/mock-control` always off in production builds; startup configuration check (`src/instrumentation.ts`); 19 unused text strings removed.

| Check | Result |
|---|---|
| Typecheck, lint, production build (no warnings) | Pass |
| Vitest | 58 / 58 |
| Playwright Mock Mode | 36 / 36 |
| Playwright live Sapo, read-only | 18 / 18 |
| Product page server time | 805 ms first visit, 8 ms from cache (`x-nextjs-cache: HIT`) |

Lab speed, production build, **real Sapo data**, Pixel 7 emulation, 4× CPU throttle, about 1.6 Mbps (two warm runs; lab numbers vary run to run and are not field data):

| Page | LCP before | LCP after | CLS before | CLS after |
|---|---|---|---|---|
| /vi | 1260 ms | 1260–1380 ms | 0.000 | 0.000 |
| /vi/products | 1308 ms | 1232–1280 ms | 0.000 | 0.000 |
| /vi/spaces/phong-ngu | 1096 ms | 1380–1584 ms | 0.000 | 0.000 |
| product page | 1312 ms | 1612–1708 ms | 0.000 | 0.000 |
| /vi/checkout (empty cart) | 960 ms | 1028–1080 ms | 0.085 | **0.000** |

LCP differences between before and after are within run-to-run noise; every page is under the 2.5 s target. The measurable gains are server response time for product pages, layout stability on checkout, and a smaller, cleaner deployment. INP is still not measured.

## Re-run 2026-11-12 (delivery only)

Store pickup switched off. Typecheck, lint pass; Vitest **58 / 58** (new: pickup refused by default, delivery still works); Playwright Mock Mode **36 / 36** (scenarios 14-15 now check that only home delivery is shown and that the quote and order APIs refuse pickup with 400; the other checkout scenarios use a Hà Nội delivery address, sample fee 25.000 ₫); Playwright live Sapo **18 / 18**.

## Live Google Sheet test 2026-11-12 (owner-approved test order)

Owner deployed the Apps Script web app and ran `setup`. With `ORDERS_ENABLED=true` set only for this run (dev server stopped afterwards; `.env.local` still has `ORDERS_ENABLED=false`):

| Check | Result |
|---|---|
| Health check (`GET /exec`) | `{"ok":true,"service":"ovian-orders"}` |
| Wrong secret | `unauthorized`, nothing written |
| Quote on real Sapo variant (motion-sensor lamp, sale price) | 140.000 ₫, no changes, orderable |
| `POST /api/orders` (store pickup, test customer "ĐƠN THỬ", phone 0900000001) | **201, OV00001**, about 6 s |
| Same checkoutId submitted twice more in parallel | both returned OV00001; OV00002 does not exist (no duplicate row) |
| Tracking with wrong phone | 404 |
| Tracking with right phone (lower-case ref) | OV00001, status pending, unpaid, phone masked, no carrier yet |
| Script `find` by checkoutId | row found, total 140000, phone kept as 0900000001 |

Not yet verified in the live sheet: a home-delivery order (address columns) and staff edits (status, carrier, tracking number) shown on the tracking page. Both are covered by unit tests against the same script. Note: order creation takes about 6 s (Apps Script); the checkout button shows a waiting state meanwhile.

## Re-run 2026-11-12 (Sheet columns for manual fulfilment)

Sheet now has 30 columns: added carrier (list), tracking number, ship date, received date, actual shipping cost, handled by, "stock deducted in Sapo" checkbox, cancel/return reason. Carrier and tracking number are shown on the tracking page; staff-only columns are not returned. Typecheck, lint pass; Vitest **56 / 56**; Playwright Mock Mode **36 / 36** (new: tracking page shows carrier and tracking number). Real Apps Script deployment still untested.

## Re-run 2026-11-10 (orders to Google Sheets)

| Check | Result |
|---|---|
| Typecheck, lint, production build | Pass |
| Vitest unit | **52 / 52 pass** (18 new) |
| Playwright Mock Mode | 35 / 35 pass |
| Playwright live Sapo, read-only | 18 / 18 pass |
| Secrets / Sheet URL in client bundle | None found |

New tests (`tests/unit/sheets-orders.test.ts`) run the real `integrations/google-sheets/Code.gs` in a VM with fake Apps Script services: header setup, one row per order with readable columns, sequential `OV00001` numbers, same checkoutId → same order and one row, formula-looking customer text stored as text, pickup row, staff status/paid edits visible in tracking, find by checkoutId, wrong secret and invalid data rejected without writing, owner email. Website client: timeout and HTML replies on create are "unknown outcome", a rejection is an outage, orders off unless enabled and configured. End to end `placeOrder` → script: parallel and repeated submits write one row; a timeout after the row was written is found by "check again" without a second row.

Not tested yet: the real Google Apps Script deployment (owner has not deployed it). Needs one approved test order.

## Re-run 2026-11-07

| Check | Result |
|---|---|
| Typecheck, lint | Pass |
| Vitest unit | 34 / 34 pass |
| Playwright E2E + axe, Mock Mode (`npx playwright test`) | **35 / 35 pass** |
| Playwright **live Sapo, read-only** (`npx playwright test -c playwright.live.config.ts`) | **18 / 18 pass**, twice in a row |

Live suite (`tests/e2e-live/live.spec.ts`, desktop 1440 + Pixel 7) runs against ovianshop.mysapo.net with the local preview flag and order writes off. It never submits an order. Checks: real catalogue and preview notice on home, Sapo room collection on the floor plan, listing count and Sapo CDN images, sale price + struck original + "Giảm 30%" on a product, `?sale=1` filter, server quote uses the live Sapo price (ignores a browser-sent price), unknown coupon → "invalid", add to cart → checkout shows "ordering disabled" and the order button is disabled, 404 for unknown product, no horizontal overflow on mobile, axe WCAG 2.2 AA on home/listing/product with real data (0 violations).

Note: run the two suites one at a time. Both start `npm run dev` on port 3000 and reuse a server that is already running, so a live-mode server would make the mock suite fail (and the reverse).

Sapo data finding (bulk 30% price import by the owner): 140 / 161 variants updated correctly. 21 were skipped by Sapo: 12 variants with no SKU, and the 9 variants of "Mùng chụp tự bung", whose SKUs are duplicated across sizes (MCBFS-N/-V/-B each used for 1m2, 1m6 and 1m8).

## Summary

| Check | Result |
|---|---|
| TypeScript `tsc --noEmit` (strict, noUncheckedIndexedAccess) | Pass, 0 errors |
| ESLint (next core-web-vitals + typescript, React 19 hook rules) | Pass, 0 problems |
| Vitest unit/integration | **34 / 34 pass** |
| Playwright E2E + accessibility | **35 / 35 pass** (desktop 1440 + Pixel 7) |
| Production build `next build` | Pass |
| `npm audit --omit=dev` | 0 vulnerabilities (16 moderate in dev-only ESLint/minimatch chain) |
| Secrets in client bundle (`.next/static`) | None found |

## Unit / integration (Vitest)

- Pricing: server prices override client prices, price-change detection, sold-out removal, stock capping, duplicate-line merge, pickup = 0 shipping, unmatched province blocks delivery, percentage (cap + minimum), fixed, free-shipping and invalid coupons.
- Shipping rules: needs-province, free-over threshold, fallback.
- Catalogue: category incl. children, multi-facet, diacritic-insensitive search ("coc su" → "Cốc sứ"), sort + pagination, English fallback flag.
- Validation: phone normalisation (+84), delivery requires address, UUID checkout id, quantity bounds.
- SEO helper: fallback English pages drop `hreflang="en"` and are noindexed.
- Idempotency: single claim, 10 concurrent claims → exactly one wins, conflicting reuse, release; `placeOrder` repeated and parallel submissions → one order; price change → rejected; timeout after creation → reconciled with no duplicate; pickup stored as cash-at-store, unpaid.

## E2E scenarios (Playwright, mock fault injection via `/api/mock-control`)

| # | Scenario | Result |
|---|---|---|
| 1–4 | Browse via floor plan, search suggestions + Enter, multi-filter with URL state, open PDP | Pass |
| 5–9 | Variant (colour + size), add, quantity change, remove, invalid and valid coupon (OVIAN10 −39.800 ₫) | Pass |
| 10–13 | Delivery, fee by province (Hà Nội 25.000, Đà Nẵng 45.000 sample), unmatched province blocked, COD order | Pass |
| 14–15 | Store pickup, no fee, cash at store | Pass |
| 16 | Item sells out before checkout → change shown, order blocked until reviewed | Pass |
| 17 | Price changes between quote and submit → 409, customer re-confirms new total | Pass |
| 18 | Backend unavailable → checkout blocked, typed data kept, catalogue shows outage state | Pass |
| 19 | Order created but response times out → "Kiểm tra lại" finds the same order | Pass |
| 20 | 5 parallel + 1 repeat submission with one checkoutId → one order ref | Pass |
| 21–22 | Language switch keeps page; English fallback product shows Vietnamese with `lang="vi"`, note, noindex, no en hreflang | Pass |
| 23–24 | Tracking with correct phone shows status (masked data); wrong phone → generic not-found (UI and API 404) | Pass |
| — | Mobile: multi-level drawer navigation, no horizontal overflow | Pass |
| — | Keyboard: skip link, mega menu opens with Enter, Esc closes and returns focus | Pass |

Real write testing against Sapo: **not done** (requires a test store and approval).

## Bugs found by tests and fixed

1. Delivery orders were re-priced on the server without the province, so every COD order was rejected as "changed" (scenario 10–13). Fixed in `place-order.ts`.
2. Filter checkboxes did not reflect a click until navigation finished. Now optimistic (`useOptimistic`).
3. Language link's accessible name did not contain its visible text "EN" (axe `label-content-name-mismatch`, all pages). Fixed.
4. Pages that call `notFound()` returned HTTP 200 because a locale-wide `loading.tsx` started streaming first. Removed; 404s verified.
5. Proxy matcher lost an escape and skipped every path except `/`. Fixed; un-prefixed URLs redirect to `/vi`.

## Accessibility

axe-core (tags wcag2a/aa, wcag21a/aa, wcag22aa) on 11 pages × 2 viewports: 0 violations after fix 3. Manual checks done: focus ring visible on all controls, drawers use native `<dialog>` (focus trap, Esc), forms have visible labels and inline errors linked with `aria-describedby`, reduced-motion disables transitions. Not done: screen-reader walkthrough (NVDA/VoiceOver), 200% zoom audit. Automated checks do not prove full WCAG 2.2 AA conformance.

## Visual QA

Full-page screenshots (`node qa/screens.mjs`) of home, catalogue, space, PDP, cart, checkout, English home at 375 / 768 / 1440 px. Observations:
- No horizontal overflow at any width.
- Logo: green on ivory header, yellow on green footer (allowed pairs); clear space applied; ≥ 100 px wide.
- Yellow appears only as badges, the hover pin on the floor plan, the CTA on the green brand block and the footer slogan — never as text on a light background.
- Floor plan reflows from 4-column plan (desktop) to 2-column stacked plan (mobile).
- Mock product images are deliberately plain line drawings labelled "Ảnh mẫu · Sample image".
Not checked: Safari/Firefox rendering, real product photography.

## Performance (lab, production build)

Pixel 7 emulation, 4× CPU throttle, ~1.6 Mbps / 150 ms network. Lab numbers, not field Core Web Vitals.

| Page | LCP | CLS | Long-task time | JS transferred |
|---|---|---|---|---|
| /vi | 1452 ms | 0.000 | 999 ms | 159 KB |
| /vi/products | 3084 ms | 0.000 | 2311 ms | 165 KB |
| /vi/products/ke-go-soi-3-tang | 2844 ms | 0.000 | 1395 ms | 163 KB |
| /vi/checkout | 2152 ms | 0.073 | 1613 ms | 170 KB |

Listing and PDP exceed the 2.5 s LCP target under this throttling. Likely causes: server render per request (search params) and hydration of many small client islands. INP not measured.

## Remaining risks / unverified

- Every Sapo endpoint shape, auth header and webhook HMAC header (see docs/SAPO_API.md).
- Whether Sapo accepts `shipping_lines`, `discount_codes` and `note_attributes` on order create so the Sapo total equals the storefront total.
- Sanity provider and studio schemas compile but have not run against a real project.
- Idempotency store is single-host; not safe on multi-instance serverless.
- In-memory rate limiting is per process.
