"use client";

import { BellRing } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { promptRequest, shouldShowPrompt, type PromptChoice } from "./marketing";
import { accountStrings } from "./strings";

// Một dòng hỏi ở Hôm nay: "Bật nhắc lịch ôn qua email?" cho thành viên chưa đồng ý, chưa từ chối và chưa bấm "Không" trong
// 30 ngày (server quyết qua me.marketingPrompt). Cũng là lời hỏi lần đầu cho người đăng ký bằng Google ở màn đăng nhập
// (không có ô tích). "Bật" ghi đồng ý (nguồn prompt); "Không" chỉ ẩn 30 ngày (marketing_prompt_dismissed_at).
export function ConsentPrompt({ locale }: { locale: Locale }) {
  const text = accountStrings(locale).marketing.prompt;
  const { user, realUser } = useCurrentUser();
  const [isHidden, setHidden] = useState(false);
  const [isBusy, setBusy] = useState(false);
  // Chỉ tài khoản thật (không phải chế độ "xem với vai trò") và chỉ khi API mới bảo hiện.
  if (isHidden || !user || user.id !== realUser?.id || !shouldShowPrompt(realUser)) return null;

  async function answer(choice: PromptChoice) {
    const request = promptRequest(choice);
    if (choice === "decline") {
      // Ẩn ngay; server nhớ 30 ngày. Lỗi mạng thì lần mở sau dòng này hiện lại, không cần báo.
      setHidden(true);
      api(request.path, { method: request.method }).catch(() => undefined);
      return;
    }
    setBusy(true);
    try {
      await api(request.path, { method: request.method, body: request.body });
      setHidden(true);
      toast.success(text.accepted);
    } catch {
      toast.error(text.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="consent-title" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 border border-border bg-card px-4 py-3 sm:px-5">
      <BellRing className="size-4 shrink-0 text-primary max-sm:hidden" aria-hidden />
      <p className="min-w-0 flex-1 basis-64 text-desc text-muted-foreground">
        <span id="consent-title" className="font-semibold text-foreground">
          {text.title}
        </span>{" "}
        {text.body}
      </p>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" disabled={isBusy} onClick={() => answer("accept")}>
          {text.accept}
        </Button>
        <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => answer("decline")}>
          {text.decline}
        </Button>
      </div>
    </section>
  );
}
