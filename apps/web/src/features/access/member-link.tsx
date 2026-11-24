"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { isGatedRequest } from "./gate";

// Link tới mọi trang: trang cần đăng nhập thì khách (và lúc chưa biết là ai) không prefetch, để trình duyệt không tự tải
// trước một trang sẽ bị đẩy sang đăng nhập. Người đã đăng nhập vẫn có prefetch như thường.
export function MemberLink({ prefetch, ...props }: ComponentProps<typeof Link>) {
  const { user } = useCurrentUser();
  const href = typeof props.href === "string" ? props.href : (props.href.pathname ?? "");
  const shouldSkip = !user && isGatedRequest(href.split(/[?#]/)[0]);
  return <Link {...props} prefetch={shouldSkip ? false : prefetch} />;
}
