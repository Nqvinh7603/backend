"use client";

import { type CSSProperties, type ReactNode, useRef, useState } from "react";
import type { CoverId } from "@/features/notebook/notebook-cover";

export type HubItem = { key: string; cover: CoverId; row: ReactNode; panel: ReactNode };

// Bảy bậc thang và một khung xem mẫu. Rộng: bảy bậc cạnh nhau, khung của bậc đang chọn ngay dưới, cùng màu; màn hẹp: khung mở ngay
// dưới bậc vừa bấm. Cùng một HTML cho cả hai (li là display: contents khi rộng), mọi link có sẵn trong HTML tĩnh.
export function HubList({ items }: { items: HubItem[] }) {
  const [active, setActive] = useState(items[0].key);
  // Hình chỉ cử động khi có người chọn, không phải lúc trang vừa mở.
  const [isTouched, setTouched] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const select = (key: string) => {
    setActive(key);
    setTouched(true);
    // Màn hẹp: khung phía trên vừa đóng làm bậc này trôi khỏi màn, kéo nó lại.
    requestAnimationFrame(() => {
      const button = listRef.current?.querySelector<HTMLElement>(`[aria-controls="hub-${key}"]`);
      if (button && button.getBoundingClientRect().top < 64) button.scrollIntoView({ block: "start" });
    });
  };
  return (
    <ol ref={listRef} className="kinds-list" data-touched={isTouched ? "" : undefined}>
      {items.map((item, index) => {
        const isActive = item.key === active;
        return (
          <li key={item.key}>
            <button type="button" aria-expanded={isActive} aria-controls={`hub-${item.key}`} onClick={() => select(item.key)} data-nb-book={item.cover} className="kind" style={{ "--i": index } as CSSProperties}>
              {item.row}
            </button>
            <div id={`hub-${item.key}`} hidden={!isActive} data-nb-book={item.cover} className="kind-panel">
              {item.panel}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
