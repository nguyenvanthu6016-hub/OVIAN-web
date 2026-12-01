import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CERTIFICATES, CERTIFICATES_BY_PRODUCT, certificatesFor } from "@/lib/product/certificates";

describe("which products carry documents", () => {
  it("shows nothing at all for a product with none", () => {
    // An empty box invites more suspicion than no box, so there is no section to render.
    expect(certificatesFor(["OV-SH-001-OAK", "ke-go-soi-3-tang"], "vi")).toEqual([]);
    expect(certificatesFor([null, undefined], "vi")).toEqual([]);
  });

  it("matches on the SKU", () => {
    expect(certificatesFor(["DEN-ST-LN04", "bất-kỳ"], "vi")).toHaveLength(4);
  });

  it("falls back to the web address, for the product whose SKU is still blank in Sapo", () => {
    const byHandle = certificatesFor([undefined, "den-ngu-chat-lieu-acrylic-cam-bien-anh-sang-1w-dieu-chinh-nhieu-muc-sang-thie-ket-hien-dai"], "vi");
    expect(byHandle).toHaveLength(4);
  });

  it("leaves the refurbished listing out, as the owner asked", () => {
    expect(CERTIFICATES_BY_PRODUCT["TL99-DEN-04"]).toBeUndefined();
  });
});

describe("what each card claims", () => {
  it("calls an EMC certificate EMC, not a safety certificate", () => {
    // Two of these four cover radio interference only. Presenting them as proof of electrical
    // safety would overstate what the laboratory actually tested.
    for (const id of ["emc-gy", "emc-bbl"]) {
      expect(CERTIFICATES[id]?.badge).toBe("EMC");
      expect(CERTIFICATES[id]?.scope.vi).toContain("Nhiễu điện từ");
      expect(CERTIFICATES[id]?.scope.vi).not.toContain("An toàn điện");
    }
  });

  it("calls the two safety documents what they are", () => {
    expect(CERTIFICATES["ce-doc"]?.scope.vi).toContain("An toàn điện");
    expect(CERTIFICATES["etl"]?.scope.vi).toContain("An toàn điện");
  });

  it("is written in both languages", () => {
    for (const c of Object.values(CERTIFICATES)) {
      expect(c.name.vi).not.toBe("");
      expect(c.name.en).not.toBe("");
      expect(c.scope.en).not.toBe("");
    }
  });
});

describe("the files themselves", () => {
  it("every document a product points at actually exists", () => {
    for (const c of Object.values(CERTIFICATES)) {
      expect(existsSync(`public${c.image.src}`), c.image.src).toBe(true);
    }
  });

  it("every product's list names documents that exist", () => {
    for (const [key, ids] of Object.entries(CERTIFICATES_BY_PRODUCT)) {
      for (const id of ids) expect(CERTIFICATES[id], `${key} → ${id}`).toBeDefined();
    }
  });
});

describe("the short label on the chip", () => {
  it("never calls an EMC document electrical safety", () => {
    // The chip has room for two words, and those two words are the only thing most shoppers
    // will read. They must not be the wrong two words.
    for (const id of ["emc-gy", "emc-bbl"]) {
      expect(CERTIFICATES[id]?.short.vi).toBe("Chống nhiễu");
      expect(CERTIFICATES[id]?.short.vi).not.toContain("An toàn");
    }
    for (const id of ["ce-doc", "etl"]) expect(CERTIFICATES[id]?.short.vi).toBe("An toàn điện");
  });
});
