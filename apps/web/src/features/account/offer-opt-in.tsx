"use client";

import { Mail } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { offerOptInVisible } from "./marketing";
import { accountStrings } from "./strings";

// Một dòng hỏi nhận mã giảm giá đặt đúng chỗ người dùng đang cân nhắc Pro (trang thanh toán, khung khoá Pro).
// Chỉ hiện cho tài khoản thật chưa đồng ý và chưa từ chối; bấm là đồng ý rõ ràng (Nghị định 91/2020), ghi nguồn tương ứng.
export function OfferOptIn({ locale, source, className }: { locale: Locale; source: "checkout" | "paywall"; className?: string }) {
  const text = accountStrings(locale).marketing;
  const { user, realUser } = useCurrentUser();
  const [isDone, setDone] = useState(false);
  const [isBusy, setBusy] = useState(false);
  if (isDone || !user || user.id !== realUser?.id || !offerOptInVisible(realUser)) return null;

  async function accept() {
    setBusy(true);
    try {
      await api("/me/marketing", { method: "PUT", body: { consent: true, source } });
      setDone(true);
      toast.success(text.offer.accepted);
    } catch {
      toast.error(text.prompt.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", className)}>
      <Mail className="size-4 shrink-0 text-primary max-sm:hidden" aria-hidden />
      <p className="min-w-0 flex-1 text-ui text-foreground">
        {text.offer.text} <span className="text-muted-foreground">{text.offer.hint}</span>
      </p>
      <Button size="sm" variant="outline" disabled={isBusy} onClick={accept}>
        {text.offer.accept}
      </Button>
    </div>
  );
}
