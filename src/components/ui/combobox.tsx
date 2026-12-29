"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cx, inputClass } from "@/components/ui/primitives";

/**
 * Bỏ dấu để so khớp. Khách gõ "da nang" phải ra "Đà Nẵng", và "ben thanh" phải ra
 * "Phường Bến Thành" — không ai muốn bị buộc bật bộ gõ tiếng Việt giữa lúc thanh toán.
 */
export function normalizeVi(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}

/**
 * Ô có danh sách xổ xuống và gõ được để lọc.
 *
 * Dùng chung cho ô tỉnh/thành và ô phường/xã, vì hai ô này cần hệt nhau về cách mở, cách lọc,
 * cách đi bằng phím và cách đọc cho trình đọc màn hình — chỉ khác ở chỗ chữ khách tự gõ có được
 * giữ làm giá trị hay không. Khác biệt đó nằm ở nơi gọi, không nằm ở đây.
 */
export function Combobox({
  id,
  items,
  text,
  onTextChange,
  onPick,
  onClose,
  placeholder,
  invalid,
  describedBy,
  maxLength,
  ignorePrefix,
  pickedText,
  emptyLabel,
}: {
  id: string;
  items: readonly string[];
  /** Chữ đang nằm trong ô. Nơi gọi giữ, nên bản nháp lưu được và khôi phục được. */
  text: string;
  onTextChange: (text: string) => void;
  onPick: (item: string, index: number) => void;
  /** Gọi khi danh sách đóng mà không chọn gì — chỗ ô tỉnh trả chữ về đúng tên đã chọn. */
  onClose?: () => void;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  maxLength?: number;
  /** Tiền tố bỏ qua khi so khớp, ví dụ /^(phuong|xa)\s+/ để gõ "an khánh" vẫn ra "Phường An Khánh". */
  ignorePrefix?: RegExp;
  /** Chữ ứng với mục vừa chọn. Khi ô đang mang đúng chữ này thì xổ lại cả danh sách. */
  pickedText?: string;
  /** Hiện khi gõ ra không còn mục nào khớp. Bỏ trống thì danh sách đóng luôn. */
  emptyLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const listId = `${useId()}-list`;
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const key = (s: string) => {
    const n = normalizeVi(s);
    return ignorePrefix ? n.replace(ignorePrefix, "") : n;
  };

  const shut = () => {
    setOpen(false);
    setCursor(-1);
    onClose?.();
  };

  // Bấm ra ngoài thì đóng.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) shut();
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  });

  // Bỏ dấu cả danh sách một lần, không phải lại từ đầu ở mỗi phím gõ (có tỉnh tới 168 phường/xã).
  const keys = useMemo(
    () => new Map(items.map((it) => [it, key(it)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, ignorePrefix],
  );

  /**
   * Mở lại ô đang mang một lựa chọn thì xổ ra cả danh sách — khách còn đổi ý được, và một danh
   * sách chỉ có đúng dòng họ vừa chọn thì chẳng để làm gì. Đang gõ thì lọc, kể cả khi gõ trọn
   * vẹn một tên có thật.
   */
  const matches = useMemo(() => {
    const q = key(text);
    if (!q || (pickedText !== undefined && text === pickedText)) return items;
    const hit = items.filter((it) => keys.get(it)!.includes(q));
    // Khớp từ đầu tên lên trước: gõ "đ" thì muốn thấy "Đà Nẵng", "Đồng Nai" trước "Lâm Đồng".
    // Trong mỗi nhóm giữ nguyên thứ tự gốc, nên danh sách không nhảy lung tung giữa các lần gõ.
    return [...hit.filter((it) => keys.get(it)!.startsWith(q)), ...hit.filter((it) => !keys.get(it)!.startsWith(q))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, keys, text, pickedText, ignorePrefix]);

  // Kẹp lúc đọc, không phải bằng một effect: danh sách lọc ngắn lại thì chỉ số cũ hết hiệu lực
  // ngay trong lượt dựng này, chứ không phải sau một lượt nữa.
  const active = cursor < matches.length ? cursor : -1;

  const take = (item: string) => {
    onPick(item, items.indexOf(item));
    setOpen(false);
    setCursor(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      if (!matches.length) return;
      const next = e.key === "ArrowDown" ? (active + 1) % matches.length : (active <= 0 ? matches.length : active) - 1;
      setCursor(next);
      listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (e.key === "Enter" && open && active >= 0 && matches[active]) {
      e.preventDefault();
      take(matches[active]!);
      return;
    }
    if (e.key === "Escape" && open) {
      e.preventDefault();
      shut();
    }
  };

  const showList = open && (matches.length > 0 || !!emptyLabel);

  return (
    <div ref={boxRef} className="relative">
      <input
        id={id}
        className={inputClass}
        value={text}
        onChange={(e) => {
          onTextChange(e.target.value);
          setOpen(true);
          setCursor(-1);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        maxLength={maxLength}
      />
      {showList ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-line-strong bg-surface py-1 shadow-lg"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-3 text-small text-ink-muted">{emptyLabel}</li>
          ) : (
            matches.map((it, i) => (
              <li
                key={it}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // onMouseDown, không onClick: ô nhập mất focus trước khi click kịp chạy.
                onMouseDown={(e) => {
                  e.preventDefault();
                  take(it);
                }}
                onMouseEnter={() => setCursor(i)}
                className={cx("cursor-pointer px-3 py-3 text-small", i === active ? "bg-surface-alt text-ink" : "text-ink-muted")}
              >
                {it}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
