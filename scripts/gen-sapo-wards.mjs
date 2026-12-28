// Lấy mã tỉnh và phường/xã của Sapo (đơn vị hành chính 2 cấp) về src/lib/orders/sapo-address-data.json.
// Chỉ đọc. Chạy lại khi Sapo đổi danh sách:  node --env-file=.env.local scripts/gen-sapo-wards.mjs
import { writeFileSync } from "node:fs";

const { SAPO_STORE_DOMAIN: domain, SAPO_API_KEY: key, SAPO_API_SECRET: secret } = process.env;
const get = async (path) => {
  const res = await fetch(`https://${domain}/admin${path}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
  return res.json();
};
const slug = (s) =>
  s.replace(/[Đđ]/g, "d").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

// Không có level=2 thì Sapo trả về danh sách 63 tỉnh cũ.
const { provinces } = await get("/provinces.json?level=2");
const { wards } = await get("/wards.json?level=2");
const out = {};
for (const p of provinces) {
  out[slug(p.name)] = {
    code: p.code,
    name: p.name,
    wards: Object.fromEntries(wards.filter((w) => w.province_id === p.id).map((w) => [w.code, w.name.normalize("NFC").trim()])),
  };
}
const body = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n");
writeFileSync(new URL("../src/lib/orders/sapo-address-data.json", import.meta.url), `{\n${body}\n}\n`);
console.log(provinces.length, "tỉnh,", wards.length, "phường/xã");
