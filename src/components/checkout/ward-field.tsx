"use client";

import { useEffect, useMemo, useState } from "react";
import { loadWards } from "@/lib/checkout/wards";
import { Combobox, normalizeVi } from "@/components/ui/combobox";

const EMPTY: readonly string[] = [];
/** Gõ "an khánh" phải ra "Phường An Khánh": không ai gõ chữ "Phường" trước. */
const WARD_PREFIX = /^(phuong|xa|dac khu|thi tran)\s+/;

/**
 * Ô phường/xã: bấm vào là xổ ra toàn bộ phường/xã của tỉnh đã chọn, gõ thì lọc dần, và vẫn
 * nhận chữ khách tự ghi.
 *
 * Tự ghi là cố ý, không phải chỗ hở: danh sách sinh từ một file dữ liệu có thể thiếu hoặc lệch
 * so với giấy tờ của khách, và một đơn COD ghi tên phường hơi khác vẫn giao được, còn một ô
 * không cho gõ thì mất hẳn đơn. Vì vậy ô này không bao giờ ép khách chọn trong danh sách.
 */
export function WardField({
  id,
  provinceCode,
  value,
  onChange,
  error,
  placeholder,
  emptyHint,
}: {
  id: string;
  provinceCode: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Chữ mờ trong ô khi chưa chọn tỉnh và khi đã chọn. */
  placeholder: { noProvince: string; ready: string };
  /** Hiện khi gõ ra chữ không có trong danh sách — nói rõ là vẫn gửi được. */
  emptyHint: string;
}) {
  // Giữ kèm mã tỉnh của danh sách đã nạp, nên lúc khách vừa đổi tỉnh là ô này rỗng ngay, không
  // phải chờ một lượt dựng lại nữa mới xoá danh sách của tỉnh cũ.
  const [loaded, setLoaded] = useState<{ code: string; wards: readonly string[] }>({ code: "", wards: [] });
  const [picked, setPicked] = useState("");
  const all = useMemo(() => (loaded.code === provinceCode ? loaded.wards : EMPTY), [loaded, provinceCode]);

  // Danh sách theo tỉnh đang chọn. `cancelled` để một lần chọn tỉnh chậm mạng không ghi đè
  // danh sách của tỉnh khách vừa đổi sang.
  useEffect(() => {
    if (!provinceCode) return;
    let cancelled = false;
    void loadWards(provinceCode).then((wards) => {
      if (!cancelled) setLoaded({ code: provinceCode, wards });
    });
    return () => {
      cancelled = true;
    };
  }, [provinceCode]);

  const known = useMemo(() => new Set(all.map(normalizeVi)), [all]);
  const unlisted = !!value.trim() && all.length > 0 && !known.has(normalizeVi(value));

  return (
    <>
      <Combobox
        id={id}
        items={all}
        text={value}
        onTextChange={(t) => {
          onChange(t);
          setPicked("");
        }}
        onPick={(w) => {
          onChange(w);
          setPicked(w);
        }}
        pickedText={picked}
        ignorePrefix={WARD_PREFIX}
        placeholder={provinceCode ? placeholder.ready : placeholder.noProvince}
        invalid={!!error}
        describedBy={error ? `${id}-error` : unlisted ? `${id}-unlisted` : undefined}
        maxLength={80}
      />
      {unlisted && !error ? (
        <p id={`${id}-unlisted`} className="mt-1.5 text-caption text-ink-muted">
          {emptyHint}
        </p>
      ) : null}
    </>
  );
}
