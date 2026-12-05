"use client";

import { useCurrentUser } from "@/features/auth/current-user";
import { showsProBadge } from "./upsell";
import { cn } from "@/lib/utils";

// Nhãn "Pro" nhỏ trên thẻ bài, dòng bài và dòng câu hỏi của mục cần Pro (access pro / pro_only). Cùng dáng ô vuông với
// nhãn chặng (StageBadge): nền navy nhạt, chữ navy, không bo, không viền. Người đã có Pro (hay quản trị) đọc được hết nên
// không cần nhãn: ẩn hẳn. Trong lúc chưa biết phiên (khách, đang tải) vẫn hiện, vì bản HTML dựng sẵn là bản của khách.
export function ProBadge({ className, access = "pro" }: { className?: string; access?: string }) {
  const { user } = useCurrentUser();
  if (!showsProBadge(access, user)) return null;
  return <span className={cn("inline-flex h-5 shrink-0 items-center bg-primary-light px-1.5 text-tag font-semibold text-primary", className)}>Pro</span>;
}
