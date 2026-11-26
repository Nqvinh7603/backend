"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { isGatedRequest, normalizeGatePath } from "./gate";
import { classifyProRoute } from "./pro-gate";

// Link tới mọi trang: trang cần đăng nhập thì khách (và lúc chưa biết là ai) không prefetch, để trình duyệt không tự tải
// trước một trang sẽ bị đẩy sang đăng nhập. Người đã đăng nhập vẫn có prefetch như thường.
export function MemberLink({ prefetch, ...props }: ComponentProps<typeof Link>) {
  const { user } = useCurrentUser();
  const href = typeof props.href === "string" ? props.href : (props.href.pathname ?? "");
  const path = href.split(/[?#]/)[0];
  // Trang câu hỏi phỏng vấn: không bao giờ prefetch (với Pro, mỗi lần tải trang câu pro là một lượt trong hạn mức ngày).
  const shouldSkip = (!user && isGatedRequest(path)) || classifyProRoute(normalizeGatePath(path))?.kind === "question";
  return <Link {...props} prefetch={shouldSkip ? false : prefetch} />;
}
