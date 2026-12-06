"use client";

import { useEffect } from "react";

const VISITOR_KEY = "sr-reader";
const DWELL_MS = 10_000;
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
    if (sent.has(slug) || navigator.webdriver) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      if (sent.has(slug)) return;
      sent.add(slug);
      cleanup();
      void fetch("/api/posts/reads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, visitor: visitorId() }),
        credentials: "omit",
        keepalive: true,
      }).catch(() => undefined);
    };
    const startTimer = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") timer = setTimeout(send, DWELL_MS);
    };
    const onScroll = () => {
      if (window.scrollY > SCROLL_PX) send();
    };
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", startTimer);
    };
    startTimer();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", startTimer);
    return cleanup;
  }, [slug]);
  return null;
}
