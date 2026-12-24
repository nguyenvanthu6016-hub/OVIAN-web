import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sapoProvider } from "@/lib/commerce/sapo/provider";

/**
 * The checkout's authoritative price and stock read. It may use the cached catalogue to learn which
 * product a variant belongs to, and for nothing else.
 */
type V = { id: number; price: number; inventory_quantity: number };
type P = { id: number; variants: V[] };

let catalogue: P[]; // what the cached listing says (may be out of date)
let live: P[]; // what Sapo says right now
let calls: string[];
let listingDown: boolean;
let productStatus: number;

const raw = (p: P) => ({
  id: p.id, name: `SP ${p.id}`, alias: `sp-${p.id}`, status: "active", options: [], images: [],
  variants: p.variants.map((v) => ({ ...v, sku: `SKU-${v.id}`, title: "Default", inventory_management: "bizweb", inventory_policy: "deny" })),
});
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.stubEnv("SAPO_STORE_DOMAIN", "test.mysapo.net");
  vi.stubEnv("SAPO_ACCESS_TOKEN", "test-token");
  vi.stubEnv("SAPO_LIST_UNPUBLISHED", "true");
  calls = [];
  listingDown = false;
  productStatus = 200;
  live = [
    { id: 1, variants: [{ id: 11, price: 112000, inventory_quantity: 5 }, { id: 12, price: 99000, inventory_quantity: 0 }] },
    { id: 2, variants: [{ id: 21, price: 147000, inventory_quantity: 9 }] },
  ];
  catalogue = structuredClone(live);
  vi.stubGlobal("fetch", async (url: string) => {
    const path = String(url).replace("https://test.mysapo.net/admin", "");
    calls.push(path);
    if (path.startsWith("/products.json")) return listingDown ? reply({}, 400) : reply({ products: catalogue.map(raw) });
    const product = path.match(/^\/products\/(\d+)\.json$/);
    if (product) {
      if (productStatus !== 200) return reply({}, productStatus);
      const hit = live.find((p) => p.id === Number(product[1]));
      return hit ? reply({ product: raw(hit) }) : reply({}, 404);
    }
    const variant = path.match(/^\/variants\/(\w+)\.json$/);
    if (variant) {
      const owner = live.find((p) => p.variants.some((v) => v.id === Number(variant[1])));
      return owner ? reply({ variant: { id: Number(variant[1]), product_id: owner.id } }) : reply({}, 404);
    }
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const reads = () => calls.filter((c) => !c.startsWith("/products.json"));

describe("getVariantsFresh", () => {
  it("reads each product once and asks nothing about its variants", async () => {
    const got = await sapoProvider.getVariantsFresh(["11", "12", "21", "11"]);
    expect([...got.keys()].sort()).toEqual(["11", "12", "21"]);
    expect(reads().sort()).toEqual(["/products/1.json", "/products/2.json"]);
  });

  it("takes price and stock from the live read, never from the cached catalogue", async () => {
    live[0]!.variants[0] = { id: 11, price: 150000, inventory_quantity: 0 };
    const hit = (await sapoProvider.getVariantsFresh(["11"])).get("11")!;
    expect(hit.variant.price).toBe(150000);
    expect(hit.variant.available).toBe(false);
  });

  it("finds a variant the cached catalogue has not heard of", async () => {
    live[1]!.variants.push({ id: 22, price: 50000, inventory_quantity: 3 });
    const got = await sapoProvider.getVariantsFresh(["11", "22"]);
    expect(got.get("22")!.variant.price).toBe(50000);
    expect(got.has("11")).toBe(true);
  });

  it("follows a variant that has moved to another product", async () => {
    live[0]!.variants = [];
    live[1]!.variants.push({ id: 11, price: 112000, inventory_quantity: 5 });
    expect((await sapoProvider.getVariantsFresh(["11"])).get("11")!.product.id).toBe("2");
  });

  it("leaves out a variant or product deleted since the catalogue was cached", async () => {
    live = [{ id: 1, variants: [{ id: 11, price: 112000, inventory_quantity: 5 }] }];
    expect([...(await sapoProvider.getVariantsFresh(["11", "12", "21"])).keys()]).toEqual(["11"]);
  });

  it("still works when the catalogue cannot be read", async () => {
    listingDown = true;
    expect((await sapoProvider.getVariantsFresh(["11"])).get("11")!.variant.price).toBe(112000);
  });

  it("fails rather than guessing when the live read fails", async () => {
    productStatus = 400;
    await expect(sapoProvider.getVariantsFresh(["11"])).rejects.toThrow();
  });
});
