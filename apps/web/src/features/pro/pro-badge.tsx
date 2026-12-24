"use client";

import { LockKeyhole } from "lucide-react";
import { useCurrentUser } from "@/features/auth/current-user";
import { showsProBadge } from "./upsell";
import { cn } from "@/lib/utils";

// Nhãn "Pro" nhỏ trên thẻ bài, dòng bài và dòng câu hỏi của mục cần Pro (access pro / pro_only): ổ khoá + chữ màu hổ phách
// (--pro-ink), không nền, không viền, cùng kiểu với nhãn khoá ở trang Bài tập. --pro-ink có bản riêng trên thẻ ngả màu và
// bản tối (tile-surface.css) nên đọc được ở cả hai. Người đã có Pro (hay quản trị) đọc được hết nên không cần nhãn: ẩn hẳn. Trong lúc chưa biết phiên (khách, đang tải) vẫn hiện, vì bản HTML dựng sẵn là bản của khách.
// max: câu chỉ có ở Pro Max (21/12/2026): nhãn "Pro Max", vẫn hiện với người Pro thường (họ cũng thấy trang khoá).
export function ProBadge({ className, access = "pro", max = false }: { className?: string; access?: string; max?: boolean }) {
  const { user } = useCurrentUser();
  if (!showsProBadge(access, user, max)) return null;
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center gap-1 text-tag font-medium whitespace-nowrap text-(--pro-ink)", className)}>
      <LockKeyhole className="size-3" aria-hidden="true" />
      {max ? "Pro Max" : "Pro"}
    </span>
  );
}
