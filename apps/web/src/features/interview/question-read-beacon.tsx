"use client";

import { useEffect } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { browserReadDwellEnv, watchReadDwell } from "@/lib/read-dwell";

const sent = new Set<string>();

function csrfToken() {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

// Câu hỏi đã đọc (07/12/2026): thành viên đã đăng nhập mở trang câu (free hay Pro) và để tab hiện ~10 giây thì báo API
// một lần (POST /api/me/question-reads, mỗi người mỗi câu mỗi ngày một dòng, giữ 90 ngày). API dùng nó để tính
// "đã học thật" cho lời mời bạn bè. Khách không gửi; prefetch và trình duyệt tự động không tính; lỗi thì bỏ qua.
export function QuestionReadBeacon({ question }: { question: string }) {
  const { realUser, isLoading } = useCurrentUser();
  const signedIn = !isLoading && realUser !== null;
  useEffect(() => {
    if (!signedIn || sent.has(question)) return;
    return watchReadDwell(browserReadDwellEnv(), () => {
      if (sent.has(question)) return;
      sent.add(question);
      const token = csrfToken();
      void fetch("/api/me/question-reads", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token && { "X-XSRF-TOKEN": token }) },
        body: JSON.stringify({ question }),
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => undefined);
    });
  }, [question, signedIn]);
  return null;
}
