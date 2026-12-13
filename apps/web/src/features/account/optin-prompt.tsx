"use client";

import { Mail, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DAILY_BAR_KEY, dailyBarDue, dayKey, optInRequest, optInVisible, type OptInSource, type PromptChoice } from "./marketing";
import { accountStrings } from "./strings";

// Lời mời "1 câu phỏng vấn mỗi tuần" (13/12/2026: 175 thành viên, chỉ ~6 đồng ý nhận email). Chỉ hỏi người chưa đồng ý, chưa
// tắt và không đang hoãn (server quyết qua me.marketingPrompt); không bao giờ tự đồng ý hộ, không có ô tích sẵn (Nghị định 91/2020).
// Mỗi chỗ đặt một nguồn: level_test (kết quả kiểm tra trình độ), ai_grade (sau câu chấm bằng AI), otto (chân khung Otto),
// daily (dải mỏng trên đầu trang, lần ghé đầu tiên trong ngày). Trả lời ở một chỗ thì mọi chỗ khác trong lần xem này cùng ẩn.

let answered = false;
const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
function markAnswered() {
  answered = true;
  listeners.forEach((notify) => notify());
}

function useOptInVisible() {
  const { user, realUser } = useCurrentUser();
  const isAnswered = useSyncExternalStore(subscribe, () => answered, () => false);
  return optInVisible(user, realUser, isAnswered);
}

// Gửi câu trả lời. "Để sau": ẩn ngay, server nhớ 7 ngày (lỗi mạng thì lần sau hỏi lại, không cần báo).
function useAnswer(locale: Locale, source: OptInSource) {
  const text = accountStrings(locale).marketing.weekly;
  const [isBusy, setBusy] = useState(false);
  async function answer(choice: PromptChoice) {
    const request = optInRequest(choice, source);
    if (choice === "decline") {
      markAnswered();
      api(request.path, { method: request.method }).catch(() => undefined);
      return;
    }
    setBusy(true);
    try {
      await api(request.path, { method: request.method, body: request.body });
      markAnswered();
      toast.success(text.accepted);
    } catch {
      toast.error(text.failed);
    } finally {
      setBusy(false);
    }
  }
  return { isBusy, answer };
}

// Thẻ trong nội dung trang (kết quả kiểm tra trình độ, sau câu trả lời được AI chấm).
export function OptInCard({ locale, source, className }: { locale: Locale; source: OptInSource; className?: string }) {
  const isVisible = useOptInVisible();
  const { isBusy, answer } = useAnswer(locale, source);
  if (!isVisible) return null;
  const text = accountStrings(locale).marketing.weekly;
  const titleId = `optin-${source}`;
  return (
    <section aria-labelledby={titleId} className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 border border-border bg-card px-4 py-3 sm:px-5", className)}>
      <Mail className="size-4 shrink-0 text-primary max-sm:hidden" aria-hidden />
      <p className="min-w-0 flex-1 basis-64 text-desc text-muted-foreground">
        <span id={titleId} className="font-semibold text-foreground">
          {text.title}.
        </span>{" "}
        {text.body}
      </p>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" disabled={isBusy} onClick={() => void answer("accept")}>
          {text.accept}
        </Button>
        <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => void answer("decline")}>
          {text.later}
        </Button>
      </div>
    </section>
  );
}

// Một dòng ở chân khung Otto: câu ngắn (câu đầy đủ ở title) và nút "Đồng ý", "Để sau" là nút X nhỏ.
export function OptInLine({ locale }: { locale: Locale }) {
  const isVisible = useOptInVisible();
  const { isBusy, answer } = useAnswer(locale, "otto");
  if (!isVisible) return null;
  const text = accountStrings(locale).marketing.weekly;
  return (
    <div role="region" aria-label={text.region} className="mt-2 flex items-center gap-2 border-t border-border pt-2">
      <p title={text.body} className="min-w-0 flex-1 text-meta text-muted-foreground">
        {text.short}
      </p>
      <Button size="sm" variant="outline" className="h-7 shrink-0 px-2.5" disabled={isBusy} onClick={() => void answer("accept")}>
        {text.accept}
      </Button>
      <button type="button" disabled={isBusy} onClick={() => void answer("decline")} aria-label={text.later} title={text.later} className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 motion-reduce:transition-none">
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

// Ngày dải trên đầu trang hiện gần nhất, đọc một lần lúc tải trang: trong cùng lần ghé, chuyển trang không làm dải biến mất;
// tải lại trang cùng ngày thì không hiện nữa. Không đọc được localStorage: coi như chưa hiện (vẫn tối đa một lần mỗi lần tải).
let lastShownAtLoad: string | null | undefined;
function readLastShown() {
  if (lastShownAtLoad === undefined) {
    try {
      lastShownAtLoad = localStorage.getItem(DAILY_BAR_KEY);
    } catch {
      lastShownAtLoad = null;
    }
  }
  return lastShownAtLoad;
}
const noop = () => () => undefined;
const today = typeof window === "undefined" ? null : dayKey(new Date());

// Dải mỏng trên đầu trang, đứng đúng chỗ của banner site và chỉ khi không có banner (site-banner.tsx): không bao giờ hai dải chồng nhau.
export function DailyOptInBar({ locale }: { locale: Locale }) {
  const isVisible = useOptInVisible();
  const pathname = usePathname();
  const lastShown = useSyncExternalStore(noop, readLastShown, () => undefined);
  const day = useSyncExternalStore(noop, () => today, () => null);
  const { isBusy, answer } = useAnswer(locale, "daily");
  const isHome = pathname.replace(/\/$/, "") === localePath(locale, "/").replace(/\/$/, "");
  const isDue = isVisible && lastShown !== undefined && day !== null && dailyBarDue(lastShown, day, false, isHome);
  useEffect(() => {
    if (!isDue || !day) return;
    try {
      localStorage.setItem(DAILY_BAR_KEY, day);
    } catch {
      // Bỏ qua: chế độ riêng tư, dải vẫn chỉ hiện trong lần tải này.
    }
  }, [isDue, day]);
  if (!isDue) return null;
  const text = accountStrings(locale).marketing.weekly;
  return (
    <div role="region" aria-label={text.region} className="@container border-b border-border bg-card text-foreground">
      <div className="flex items-start gap-2 py-2 pr-2 pl-4 @xl:min-h-[55px] @xl:items-center @xl:gap-4 @xl:pr-3 @xl:pl-6">
        <Mail className="mt-1 size-4 shrink-0 text-primary @xl:mt-0" aria-hidden />
        <div className="min-w-0 flex-1 @xl:flex @xl:items-center @xl:gap-4">
          <p className="text-ui leading-6 text-pretty @xl:min-w-0 @xl:flex-1">{text.body}</p>
          <div className="mt-1.5 flex gap-2 @xl:mt-0 @xl:shrink-0">
            <Button size="sm" className="h-7 px-2.5" disabled={isBusy} onClick={() => void answer("accept")}>
              {text.accept}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 px-2.5" disabled={isBusy} onClick={() => void answer("decline")}>
              {text.later}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
