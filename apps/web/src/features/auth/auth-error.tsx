"use client";

import { TriangleAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";

// Câu lỗi khi Spring Boot chuyển về sau một lần đăng nhập không thành (?error=failed|disabled|invite_required…).
export function AuthError({ messages }: { messages: Record<string, string> }) {
  const code = useSearchParams().get("error");
  if (!code) return null;
  return (
    <p role="alert" className="flex items-start gap-2.5 rounded-lg bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      {messages[code] ?? messages.failed}
    </p>
  );
}
