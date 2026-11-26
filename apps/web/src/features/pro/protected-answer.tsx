"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { proStrings } from "./strings";

// Vùng đáp án của câu pro (chỉ Pro / quản trị nhận được trang này): hai lớp răn đe chép hàng loạt, không phải DRM.
// 1. Watermark: email người xem + ngày (giờ Việt Nam) lặp chéo, rất nhạt, nằm trên chữ nhưng không bắt chuột; in ra cũng có.
//    Chữ đáp án giữ nguyên màu (tương phản ≥ 4.5:1): lớp phủ chỉ ~7% độ đậm.
// 2. Không bôi đen, không chuột phải, không chép / cắt / kéo chữ; thử thì hiện "Nội dung được bảo vệ".
//    Nút "Chép" của khối code vẫn dùng được (học thì cần chạy thử code), và thêm một dòng nguồn ghi email (code-copy.tsx).
// Bài viết, từ vựng và câu free không dùng component này.
export function watermarkTile(label: string) {
  const safe = label.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="190"><text x="170" y="95" text-anchor="middle" dominant-baseline="middle" transform="rotate(-24 170 95)" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="500" fill="rgb(100,116,139)" fill-opacity="0.16">${safe}</text></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

export function vietnamDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function ProtectedAnswer({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { user } = useCurrentUser();
  const [isToastShown, setToastShown] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const email = user?.email ?? "";
  const tile = useMemo(() => (email ? watermarkTile(`${email} · ${vietnamDate()}`) : null), [email]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const block = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    setToastShown(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastShown(false), 2000);
  };

  return (
    <div data-protected-answer="" data-viewer={email || undefined} className="relative select-none [-webkit-touch-callout:none]" onCopy={block} onCut={block} onContextMenu={block} onDragStart={block}>
      {children}
      {tile && <div aria-hidden="true" data-watermark="" className="pro-watermark pointer-events-none absolute inset-0 z-10" style={{ backgroundImage: tile }} />}
      <div role="status" aria-live="polite" className={isToastShown ? "fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border border-border bg-card px-4 py-2 text-ui font-medium text-foreground shadow-md" : "sr-only"}>
        {isToastShown ? proStrings(locale).protectedToast : ""}
      </div>
    </div>
  );
}
