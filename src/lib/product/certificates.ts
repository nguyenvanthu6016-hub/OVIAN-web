import type { Locale } from "@/lib/i18n/config";

/**
 * Test certificates and declarations of conformity for the products that have them.
 *
 * The documents in public/certificates were redacted before publishing: the supplier's name and
 * street address are blacked out at OVIAN's request, so a competitor cannot read this page and
 * find the factory. Model numbers and the issuing laboratory stay, because a certificate with
 * those removed proves nothing and reads as something to be suspicious of.
 *
 * Each card says what its document actually is. Two of these four cover EMC — radio interference
 * — and not electrical safety, so they are labelled EMC rather than lumped in as safety proof.
 */
export interface Certificate {
  id: string;
  /** Short badge on the card: CE, EMC, ETL. */
  badge: string;
  /** What this document is, in full. */
  name: { vi: string; en: string };
  /** The standard or scheme, shown under the name. */
  scope: { vi: string; en: string };
  /** Two or three words for the chip itself, where there is no room for the full scope. */
  short: { vi: string; en: string };
  image: { src: string; width: number; height: number };
}

export const CERTIFICATES: Record<string, Certificate> = {
  "ce-doc": {
    id: "ce-doc",
    badge: "CE",
    name: { vi: "Công bố hợp chuẩn EU", en: "EU Declaration of Conformity" },
    scope: { vi: "An toàn điện (LVD), nhiễu điện từ (EMC) và RoHS", en: "Electrical safety (LVD), EMC and RoHS" },
    short: { vi: "An toàn điện", en: "Safety" },
    image: { src: "/certificates/ce-doc-gy005.png", width: 424, height: 606 },
  },
  etl: {
    id: "etl",
    badge: "ETL",
    name: { vi: "Chứng nhận ETL — Intertek", en: "ETL listing — Intertek" },
    scope: { vi: "An toàn điện theo UL 1786 và CSA C22.2 #256", en: "Electrical safety to UL 1786 and CSA C22.2 #256" },
    short: { vi: "An toàn điện", en: "Safety" },
    image: { src: "/certificates/etl-intertek.png", width: 679, height: 843 },
  },
  "emc-gy": {
    id: "emc-gy",
    badge: "EMC",
    name: { vi: "Chứng nhận EMC — Waltek", en: "EMC certificate — Waltek" },
    scope: { vi: "Nhiễu điện từ theo chỉ thị 2014/30/EU", en: "Electromagnetic compatibility, 2014/30/EU" },
    short: { vi: "Chống nhiễu", en: "Interference" },
    image: { src: "/certificates/emc-waltek-gy.png", width: 743, height: 882 },
  },
  "emc-bbl": {
    id: "emc-bbl",
    badge: "EMC",
    name: { vi: "Chứng nhận EMC — Waltek", en: "EMC certificate — Waltek" },
    scope: { vi: "Nhiễu điện từ theo chỉ thị 2014/30/EU", en: "Electromagnetic compatibility, 2014/30/EU" },
    short: { vi: "Chống nhiễu", en: "Interference" },
    image: { src: "/certificates/emc-waltek-bbl.png", width: 752, height: 880 },
  },
};

/**
 * Which documents belong to which product. Matched on the Sapo SKU first and the web address
 * second, because one of OVIAN's products has no SKU filled in yet.
 *
 * Approved by the owner on 2026-12-01 for the seven new sensor lights; the refurbished
 * [Hàng 99%] listing was deliberately left out. A product not named here shows no section at all
 * rather than an empty box.
 *
 * Every product carries all four documents. That is the owner's decision of 2026-12-02, made
 * knowing that only two of the four name the 0.3W lamp's model (GY005): the EU declaration and
 * the Intertek listing do, the two Waltek EMC certificates do not. The factory on all of them is
 * OVIAN's own supplier, which was verified rather than assumed. Narrowing this to the documents
 * that name each model is one line per product, once the remaining models are known.
 */
const ALL_FOUR = ["ce-doc", "etl", "emc-gy", "emc-bbl"];

export const CERTIFICATES_BY_PRODUCT: Record<string, readonly string[]> = {
  // By SKU
  "DEN-ST-LN01": ALL_FOUR,
  "DEN-ST-LN02": ALL_FOUR,
  "DEN-ST-LN04": ALL_FOUR,
  "Den-LN-05": ALL_FOUR,
  "den-MT-LN03": ALL_FOUR,
  "den-chuyen-dong-0.6w-02": ALL_FOUR,
  // By web address: this product has no SKU in Sapo yet.
  "den-ngu-chat-lieu-acrylic-cam-bien-anh-sang-1w-dieu-chinh-nhieu-muc-sang-thie-ket-hien-dai": ALL_FOUR,
};

/** What a chip needs, resolved to one language and ready to send to the browser. */
export interface CertificateCard {
  id: string;
  badge: string;
  short: string;
  label: string;
  scopeText: string;
  href: string;
}

/** The documents to show for a product, in a fixed order; empty when it has none. */
export function certificatesFor(keys: (string | null | undefined)[], locale: Locale): CertificateCard[] {
  const ids = keys.reduce<readonly string[] | undefined>((found, k) => found ?? (k ? CERTIFICATES_BY_PRODUCT[k] : undefined), undefined);
  if (!ids) return [];
  return ids
    .map((id) => CERTIFICATES[id])
    .filter((c): c is Certificate => !!c)
    .map((c) => ({
      id: c.id,
      badge: c.badge,
      short: c.short[locale],
      label: c.name[locale],
      scopeText: c.scope[locale],
      href: c.image.src,
    }));
}
