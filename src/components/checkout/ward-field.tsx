"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { loadWards } from "@/lib/checkout/wards";
import { cx, inputClass } from "@/components/ui/primitives";

/**
 * Bỏ dấu và bỏ cả tiền tố "Phường/Xã/Đặc khu" khi so khớp: khách gõ "an khanh" phải thấy
 * "Phường An Khánh", và không ai muốn bị buộc gõ đúng chữ "Phường" trước.
 */
const EMPTY: readonly string[] = [];

function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/^(phuong|xa|dac khu|thi tran)\s+/, "")
    .trim();
}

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
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  // Tên vừa chọn từ danh sách. Dùng để phân biệt "ô đang mang một lựa chọn" với "khách đang gõ":
  // hai trường hợp này cần hai danh sách khác nhau, xem `matches`.
  const [picked, setPicked] = useState("");
  const all = useMemo(() => (loaded.code === provinceCode ? loaded.wards : EMPTY), [loaded, provinceCode]);
  const listId = `${useId()}-ward-list`;
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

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

  // Bấm ra ngoài thì đóng, giữ nguyên chữ đang gõ.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  // Mở lại ô đang mang một phường đã chọn thì xổ ra cả danh sách — khách còn đổi ý được, và một
  // danh sách chỉ có đúng dòng họ vừa chọn thì chẳng để làm gì. Còn khi đang gõ thì lọc, kể cả
  // lúc gõ trọn vẹn một tên có thật.
  const matches = useMemo(() => {
    const q = normalize(value);
    if (!q || value === picked) return all;
    return all.filter((w) => normalize(w).includes(q));
  }, [all, value, picked]);

  // Kẹp lúc đọc, không phải bằng một effect: danh sách lọc ngắn lại thì chỉ số cũ hết hiệu lực
  // ngay trong lượt dựng này, chứ không phải sau một lượt nữa.
  const active = cursor < matches.length ? cursor : -1;

  const choose = (name: string) => {
    onChange(name);
    setPicked(name);
    setOpen(false);
    setCursor(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (!matches.length) return;
      const next = e.key === "ArrowDown" ? (active + 1) % matches.length : (active <= 0 ? matches.length : active) - 1;
      setCursor(next);
      listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (e.key === "Enter" && open && active >= 0 && matches[active]) {
      e.preventDefault();
      choose(matches[active]!);
      return;
    }
    if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
      setCursor(-1);
    }
  };

  const unlisted = !!value.trim() && all.length > 0 && !all.some((w) => normalize(w) === normalize(value));

  return (
    <div ref={boxRef} className="relative">
      <input
        id={id}
        className={inputClass}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setPicked("");
          setOpen(true);
          setCursor(-1);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={provinceCode ? placeholder.ready : placeholder.noProvince}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : unlisted ? `${id}-unlisted` : undefined}
        role="combobox"
        aria-expanded={open && matches.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        maxLength={80}
      />
      {open && matches.length > 0 ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-line-strong bg-surface py-1 shadow-lg"
        >
          {matches.map((w, i) => (
            <li
              key={w}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // onMouseDown, không onClick: ô nhập mất focus trước khi click kịp chạy.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(w);
              }}
              onMouseEnter={() => setCursor(i)}
              className={cx("cursor-pointer px-3 py-3 text-small", i === active ? "bg-surface-alt text-ink" : "text-ink-muted")}
            >
              {w}
            </li>
          ))}
        </ul>
      ) : null}
      {unlisted && !error ? (
        <p id={`${id}-unlisted`} className="mt-1.5 text-caption text-ink-muted">
          {emptyHint}
        </p>
      ) : null}
    </div>
  );
}
