"use client";

import { useState } from "react";
import { provinceName, provinces } from "@/lib/checkout/provinces";
import { Combobox } from "@/components/ui/combobox";

const NAMES = provinces.map((p) => p.name);
/** "TP. Hồ Chí Minh" cũng phải tìm thấy khi gõ "hồ chí minh". */
const PROVINCE_PREFIX = /^(tp\.?|thanh pho|tinh)\s+/;

/**
 * Ô tỉnh/thành: bấm vào xổ ra cả 34 tỉnh/thành, gõ thì lọc, không dấu cũng ra.
 *
 * Khác ô phường/xã ở một điểm then chốt: chữ khách tự gõ KHÔNG được nhận làm giá trị. Mã tỉnh
 * là khoá tính phí giao hàng và được kiểm lại ở máy chủ bằng một danh sách đóng, nên một cái tên
 * ngoài danh sách chỉ có thể dẫn tới đơn bị từ chối. Gõ xong mà không chọn thì ô tự trả về đúng
 * tỉnh đang chọn, thay vì giữ lại chữ dở dang trông như đã chọn rồi.
 */
export function ProvinceField({
  id,
  value,
  onChange,
  error,
  placeholder,
  notFoundLabel,
}: {
  id: string;
  /** Mã tỉnh, ví dụ "ho-chi-minh". Rỗng là chưa chọn. */
  value: string;
  onChange: (provinceCode: string) => void;
  error?: string;
  placeholder: string;
  /** Hiện trong danh sách khi gõ ra không tỉnh nào khớp. */
  notFoundLabel: string;
}) {
  // Chữ đang gõ, kèm mã tỉnh lúc bắt đầu gõ. Hết gõ (chọn xong, hoặc đóng danh sách) thì bỏ đi
  // và ô hiện lại tên tỉnh đang chọn. Không dùng effect để đồng bộ: suy ra lúc dựng là đủ, và
  // bản nháp khôi phục từ sessionStorage cũng hiện đúng ngay lượt đầu.
  const [typed, setTyped] = useState<{ forCode: string; text: string } | null>(null);
  const selectedName = value ? provinceName(value) : "";
  const text = typed && typed.forCode === value ? typed.text : selectedName;

  return (
    <Combobox
      id={id}
      items={NAMES}
      text={text}
      onTextChange={(t) => setTyped({ forCode: value, text: t })}
      onPick={(_name, index) => {
        setTyped(null);
        onChange(provinces[index]!.code);
      }}
      onClose={() => setTyped(null)}
      pickedText={selectedName}
      ignorePrefix={PROVINCE_PREFIX}
      placeholder={placeholder}
      invalid={!!error}
      describedBy={error ? `${id}-error` : undefined}
      maxLength={40}
      emptyLabel={notFoundLabel}
    />
  );
}
