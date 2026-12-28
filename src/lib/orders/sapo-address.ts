import "server-only";
import { provinceName } from "@/lib/checkout/provinces";
import data from "./sapo-address-data.json";

/**
 * Turns the address a shopper typed into Sapo's own province and ward codes.
 *
 * Staff pick a carrier in Sapo from these codes, so an order without them needs its address
 * re-entered by hand. The website's ward list and Sapo's differ on some fifty names: tone marks
 * (Thủy / Thuỷ), apostrophes (M'Drắk / M’Drắk), and communes since upgraded to wards (Xã Lạng
 * Giang / Phường Lạng Giang). Shoppers may also type a ward of their own.
 *
 * The rule throughout: match exactly one ward, or none. A guessed code would send a parcel to the
 * wrong place; a missing one is flagged for staff to fill in.
 */

interface SapoProvince {
  code: string;
  name: string;
  /** ward code → ward name */
  wards: Record<string, string>;
}
const provinces = data as unknown as Record<string, SapoProvince>;

export interface SapoAddressMatch {
  provinceCode: string | null;
  province: string;
  wardCode: string | null;
  ward: string;
}

const plain = (s: string) =>
  s.replace(/\([^)]*\)/g, " ").replace(/[Đđ]/g, "d").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const squash = (s: string) => s.replace(/[^a-z0-9]/g, "");

const accented = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** "P. Bình Tân" → { kind: "phuong", base: "binhtan" } */
function parse(name: string): { kind: string | null; base: string } {
  const s = plain(name);
  const m = /^(phuong|xa|dac khu|p|x)(?:\s*\.\s*|\s+)(.+)$/.exec(s);
  if (!m) return { kind: null, base: squash(s) };
  const kind = m[1] === "p" ? "phuong" : m[1] === "x" ? "xa" : m[1]!;
  return { kind, base: squash(m[2]!) };
}

export function matchSapoAddress(provinceCode: string, ward: string): SapoAddressMatch {
  const p = provinces[provinceCode];
  const typed = ward.trim();
  if (!p) return { provinceCode: null, province: provinceName(provinceCode), wardCode: null, ward: typed };

  const want = parse(typed);
  const sameName = Object.entries(p.wards)
    .map(([code, name]) => ({ code, name, ...parse(name) }))
    .filter((w) => w.base === want.base);
  const sameKind = sameName.filter((w) => w.kind === want.kind);
  const loose = sameKind.length ? sameKind : sameName;
  // Some provinces hold two wards that differ only by an accent (Xã Ba Tô, Xã Ba Tơ).
  const hits = loose.length > 1 ? loose.filter((w) => accented(w.name) === accented(typed)) : loose;
  const hit = hits.length === 1 ? hits[0]! : null;
  return { provinceCode: p.code, province: p.name, wardCode: hit?.code ?? null, ward: hit?.name ?? typed };
}
