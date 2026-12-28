"use client";

import { type ReactNode, useRef, useState } from "react";

export type HubItem = { key: string; row: ReactNode; panel: ReactNode };

// Danh sách bảy loại bài và một khung xem mẫu. Rộng: danh sách bên trái, khung của loại đang chọn bên phải; màn hẹp: khung mở ngay
// dưới dòng vừa bấm. Cùng một HTML cho cả hai (li là display: contents khi rộng), mọi link có sẵn trong HTML tĩnh.
export function HubList({ items }: { items: HubItem[] }) {
  const [active, setActive] = useState(items[0].key);
  const listRef = useRef<HTMLOListElement>(null);
  const select = (key: string) => {
    setActive(key);
    // Màn hẹp: khung phía trên vừa đóng làm dòng này trôi khỏi màn, kéo nó lại.
    requestAnimationFrame(() => {
      const button = listRef.current?.querySelector<HTMLElement>(`[aria-controls="hub-${key}"]`);
      if (button && button.getBoundingClientRect().top < 64) button.scrollIntoView({ block: "start" });
    });
  };
  return (
    <ol ref={listRef} className="kinds-list">
      {items.map((item) => {
        const isActive = item.key === active;
        return (
          <li key={item.key}>
            <button type="button" aria-expanded={isActive} aria-controls={`hub-${item.key}`} onClick={() => select(item.key)} className="kind">
              {item.row}
            </button>
            <div id={`hub-${item.key}`} hidden={!isActive} className="kind-panel">
              {item.panel}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
