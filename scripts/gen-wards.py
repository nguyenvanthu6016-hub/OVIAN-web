import openpyxl, sys, io, os, re, unicodedata, collections, json
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

ROOT = r"C:\Users\ASUS\Desktop\Claude\ovian-store"
# Province codes exactly as src/lib/checkout/provinces.ts already defines them.
CODES = ["ha-noi","ho-chi-minh","hai-phong","da-nang","hue","can-tho","an-giang","bac-ninh","ca-mau","cao-bang","dak-lak","dien-bien","dong-nai","dong-thap","gia-lai","ha-tinh","hung-yen","khanh-hoa","lai-chau","lam-dong","lang-son","lao-cai","nghe-an","ninh-binh","phu-tho","quang-ngai","quang-ninh","quang-tri","son-la","tay-ninh","thai-nguyen","thanh-hoa","tuyen-quang","vinh-long"]

def slug(s):
    s = s.replace("Đ","D").replace("đ","d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-zA-Z0-9]+","-", s).strip("-").lower()
    return s

wb = openpyxl.load_workbook(os.path.join(r"C:\Users\ASUS\Desktop\Claude\viec-linh-tinh","vietnam-sap-nhap-phuong-xa-v2.xlsx"), read_only=True, data_only=True)
ws = wb["Sheet1"]
by_code = collections.OrderedDict()
unmatched = set()
for i, r in enumerate(ws.iter_rows(values_only=True)):
    if i == 0: continue
    prov, ward = r[3], r[4]
    if not prov or not ward: continue
    bare = re.sub(r"^(Thành phố|Tỉnh)\s+", "", str(prov).strip())
    code = slug(bare)
    if code not in CODES:
        unmatched.add((str(prov).strip(), code)); continue
    by_code.setdefault(code, set()).add(str(ward).strip())

if unmatched:
    print("KHÔNG KHỚP:", unmatched); sys.exit(1)
missing = [c for c in CODES if c not in by_code]
if missing:
    print("TỈNH THIẾU PHƯỜNG:", missing); sys.exit(1)

def vsort(name):
    # Group the list the way a shopper scans it: Phường, then Xã, then Đặc khu, each alphabetical.
    kind = 0 if name.startswith("Phường") else 1 if name.startswith("Xã") else 2
    return (kind, slug(name))

out = os.path.join(ROOT, "src", "lib", "checkout", "wards")
os.makedirs(out, exist_ok=True)
total = 0
for code in CODES:
    names = sorted(by_code[code], key=vsort)
    total += len(names)
    body = ",\n".join('  "%s"' % n.replace('"','\\"') for n in names)
    with open(os.path.join(out, code + ".ts"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("// Sinh tự động — không sửa tay. Nguồn: vietnam-sap-nhap-phuong-xa-v2.xlsx (nghị quyết sáp nhập 2025).\n")
        fh.write("// Chạy lại: scripts/gen-wards.py\n")
        fh.write("const wards = [\n%s,\n] as const;\nexport default wards;\n" % body)
print("Đã ghi", len(CODES), "file,", total, "phường/xã. Dài nhất:", max(max(len(n) for n in v) for v in by_code.values()))
