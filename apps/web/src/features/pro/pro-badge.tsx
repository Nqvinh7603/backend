"use client";

import { useCurrentUser } from "@/features/auth/current-user";
import { showsProBadge } from "./upsell";
import { cn } from "@/lib/utils";

// Nhãn "Pro" nhỏ trên thẻ bài, dòng bài và dòng câu hỏi của mục cần Pro (access pro / pro_only). Cùng dáng ô vuông với
// nhãn chặng (StageBadge): nền xanh nhạt, chữ xanh, bo góc nhỏ, không viền. Người đã có Pro (hay quản trị) đọc được hết nên
// không cần nhãn: ẩn hẳn. Trong lúc chưa biết phiên (khách, đang tải) vẫn hiện, vì bản HTML dựng sẵn là bản của khách.
// max: câu chỉ có ở Pro Max (21/12/2026): nhãn "Pro Max", vẫn hiện với người Pro thường (họ cũng thấy trang khoá).
export function ProBadge({ className, access = "pro", max = false }: { className?: string; access?: string; max?: boolean }) {
  const { user } = useCurrentUser();
  if (!showsProBadge(access, user, max)) return null;
  return <span className={cn("inline-flex h-5 shrink-0 items-center rounded-sm bg-primary-light px-1.5 text-tag font-semibold whitespace-nowrap text-primary", className)}>{max ? "Pro Max" : "Pro"}</span>;
}
