"use client";

import { type ReactNode, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type HubItem = { key: string; row: ReactNode; panel: ReactNode };

// Danh sách loại bài và một khung xem mẫu. Từ 1024px: danh sách bên trái, khung của loại đang chọn bên phải; màn hẹp: khung mở
// ngay dưới dòng vừa bấm. Cùng một HTML cho cả hai (li là display: contents), mọi link có sẵn trong HTML tĩnh.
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
    <ol ref={listRef} className="mt-8 border border-border bg-card lg:grid lg:grid-cols-[19rem_minmax(0,1fr)]" style={{ gridTemplateRows: `repeat(${items.length}, auto) 1fr` }}>
      {items.map((item, index) => {
        const isActive = item.key === active;
        return (
          <li key={item.key} className="border-b border-border last:border-b-0 lg:contents">
            <button
              type="button"
              aria-expanded={isActive}
              aria-controls={`hub-${item.key}`}
              onClick={() => select(item.key)}
              className={cn(
                "flex min-h-16 w-full scroll-mt-20 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:col-start-1 lg:border-b lg:border-border",
                isActive && "bg-primary-light hover:bg-primary-light",
              )}
              style={{ gridRow: index + 1 }}
            >
              {item.row}
            </button>
            <div id={`hub-${item.key}`} hidden={!isActive} className="border-t border-border p-4 sm:p-6 lg:col-start-2 lg:border-t-0 lg:border-l" style={{ gridRow: "1 / -1" }}>
              {item.panel}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
