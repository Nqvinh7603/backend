"use client";

import { useEffect, useState } from "react";
import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { InlinePresenceDot } from "./presence-dot";
import { studyingNowLabel } from "./presence-format";

// "● 12 người đang ôn" ở hero trang chủ: chỉ một con số ẩn danh (API đếm thành viên online trong 2 phút, giữ cache ~60 giây),
// không ảnh hay tên ai. Dưới 3 người hoặc lỗi thì không vẽ gì. Hỏi một lần khi mở trang.
export function StudyingNow({ locale }: { locale: Locale }) {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let isCurrent = true;
    api<{ count: number }>("/presence/online").then(
      (result) => isCurrent && setCount(result.count),
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, []);

  const label = studyingNowLabel(locale, count);
  if (!label) return null;
  return (
    <p className="inline-flex items-center gap-2 text-meta text-muted-foreground tabular-nums">
      <InlinePresenceDot />
      {label}
    </p>
  );
}
