"use client";

import { useEffect } from "react";
import { browserReadDwellEnv, watchReadDwell } from "@/lib/read-dwell";

const VISITOR_KEY = "sr-reader";
const SCROLL_PX = 600;
const sent = new Set<string>();

// Mã ngẫu nhiên của trình duyệt, chỉ để API đếm mỗi người một lần mỗi bài mỗi ngày (máy chủ chỉ giữ bản băm đổi theo ngày).
function visitorId(): string | undefined {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

// Báo API một lượt đọc khi người đọc thật sự đọc: ở lại trang ~10 giây (lúc tab đang hiện) hoặc cuộn xuống.
// Chạy sau khi trang mở thật, nên prefetch không tính; bot và trùng lặp do API lọc.
export function ReadBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    if (sent.has(slug)) return;
    return watchReadDwell(
      browserReadDwellEnv(),
      () => {
        if (sent.has(slug)) return;
        sent.add(slug);
        void fetch("/api/posts/reads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, visitor: visitorId() }),
          credentials: "omit",
          keepalive: true,
        }).catch(() => undefined);
      },
      { scrollPx: SCROLL_PX },
    );
  }, [slug]);
  return null;
}
