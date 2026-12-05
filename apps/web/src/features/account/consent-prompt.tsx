"use client";

import { Mail, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { shouldShowPrompt } from "./marketing";
import { accountStrings } from "./strings";

// Thẻ hỏi một lần ở đầu Hôm nay: thành viên chưa đồng ý, chưa từ chối và chưa đóng thẻ trong 30 ngày (server quyết qua
// me.marketingPrompt). "Nhận ưu đãi" ghi đồng ý (nguồn prompt); "Không, cảm ơn" ghi từ chối nên không hỏi lại; X ẩn 30 ngày.
export function ConsentPrompt({ locale }: { locale: Locale }) {
  const text = accountStrings(locale).marketing.prompt;
  const { user, realUser } = useCurrentUser();
  const [isHidden, setHidden] = useState(false);
  const [isBusy, setBusy] = useState(false);
  // Chỉ tài khoản thật (không phải chế độ "xem với vai trò") và chỉ khi API mới bảo hiện.
  if (isHidden || !user || user.id !== realUser?.id || !shouldShowPrompt(realUser)) return null;

  async function answer(consent: boolean) {
    setBusy(true);
    try {
      await api("/me/marketing", { method: "PUT", body: { consent, source: "prompt" } });
      setHidden(true);
      toast.success(consent ? text.accepted : text.declined);
    } catch {
      toast.error(text.failed);
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    setHidden(true);
    // Đóng là ẩn ngay; server nhớ 30 ngày. Lỗi mạng thì lần mở sau thẻ hiện lại, không cần báo.
    api("/me/marketing/dismiss", { method: "POST" }).catch(() => undefined);
  }

  return (
    <section aria-labelledby="consent-title" className="mt-8 flex items-start gap-4 border border-border bg-card px-5 py-4 sm:px-6">
      <Mail className="mt-1 size-5 shrink-0 text-primary max-sm:hidden" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id="consent-title" className="text-item text-foreground">
          {text.title}
        </h2>
        <p className="mt-0.5 text-desc text-muted-foreground">{text.body}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={isBusy} onClick={() => answer(true)}>
            {text.accept}
          </Button>
          <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => answer(false)}>
            {text.decline}
          </Button>
        </div>
      </div>
      <Button variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0 text-muted-foreground" aria-label={text.close} title={text.close} onClick={dismiss}>
        <X />
      </Button>
    </section>
  );
}
