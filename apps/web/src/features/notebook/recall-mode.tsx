"use client";

import { EyeOff } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Chế độ "Che đáp án / Tự nhớ": ẩn ý của mọi khối đánh số (chỉ còn tiêu đề), chạm một khối để mở; dòng Ôn nhanh thành thẻ lật.
// Các trang sổ là HTML dựng trên server: ở đây chỉ bật data-recall trên khung và đặt data-open lên phần tử được chạm.
// Nhớ lựa chọn trong localStorage (mỗi trình duyệt), mặc định tắt; đọc / ghi bọc try/catch (chế độ riêng tư, chặn lưu trữ).
const STORAGE_KEY = "sr_notebook_recall";
const TARGETS = "[data-nb-block],[data-nb-recall]";

function readStored() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

function store(isOn: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, isOn ? "on" : "off");
  } catch {
    // Không lưu được thì chỉ mất lựa chọn ở lần sau.
  }
}

export function RecallMode({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  const [isOn, setIsOn] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Đọc sau khi gắn: HTML tĩnh luôn là bản tắt, khỏi lệch hydrate.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chỉ đọc localStorage một lần sau khi gắn
    if (readStored()) setIsOn(true);
  }, []);

  // Bật: mỗi khối / thẻ thành nút bấm được bằng bàn phím; tắt: bỏ hết, mở lại toàn bộ.
  useEffect(() => {
    const items = root.current?.querySelectorAll<HTMLElement>(TARGETS) ?? [];
    for (const item of items) {
      item.removeAttribute("data-open");
      if (isOn) {
        item.tabIndex = 0;
        item.setAttribute("role", "button");
        item.setAttribute("aria-expanded", "false");
      } else {
        item.removeAttribute("tabindex");
        item.removeAttribute("role");
        item.removeAttribute("aria-expanded");
      }
    }
  }, [isOn]);

  function toggleItem(target: EventTarget | null) {
    if (!isOn || !(target instanceof Element)) return;
    if (target.closest("a")) return;
    const item = target.closest<HTMLElement>(TARGETS);
    if (!item || !root.current?.contains(item)) return;
    const isOpen = item.hasAttribute("data-open");
    item.toggleAttribute("data-open", !isOpen);
    item.setAttribute("aria-expanded", String(!isOpen));
  }

  function switchMode() {
    const next = !isOn;
    setIsOn(next);
    store(next);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          onClick={switchMode}
          className={cn(
            "inline-flex h-10 items-center gap-2 border px-3 text-ui font-semibold",
            isOn ? "border-primary bg-primary-light text-primary" : "border-border-strong hover:bg-item-hover",
          )}
        >
          <EyeOff className="size-4" aria-hidden />
          {label}
        </button>
        <span className="text-desc text-muted-foreground">{hint}</span>
      </div>
      <div
        ref={root}
        data-recall={isOn ? "on" : "off"}
        className="mt-4 space-y-8"
        onClick={(event) => toggleItem(event.target)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          if (!(event.target instanceof Element) || !event.target.matches(TARGETS)) return;
          event.preventDefault();
          toggleItem(event.target);
        }}
      >
        {children}
      </div>
    </div>
  );
}
