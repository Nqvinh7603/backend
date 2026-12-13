"use client";

import { ArrowRight, ArrowUp, Bug, EyeOff, Lightbulb, MessageSquareWarning, Swords, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useCurrentUser, useFeatures } from "@/features/auth/current-user";
import { challengeTitle } from "@/features/challenge/challenge";
import { useMenu } from "@/features/shell/menu-provider";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AskOttoChat, askOtto } from "./ask-otto-chat";
import { useTodayChallenge } from "./use-today-challenge";
import { MAX_QUESTION } from "./ask-otto";
import { companionActions, dayPart, isHiddenRoute, pickDaily, shouldAnimateEntrance, type DayPart } from "./companion";
import { FeedbackDialog } from "./feedback-dialog";
import { installErrorRing } from "./feedback";
import { Mascot } from "./mascot";
import { openFeedback, setCompanionHidden, useCompanionState } from "./store";
import { companionStrings } from "./strings";

// Otto ở góc phải dưới (12/12/2026, thay nút Discord nổi đã gỡ ở PR #307 vì ồn): một nút tròn nhỏ báo lỗi xếp trên nút Otto.
// Đứng trên thanh tab đáy ở điện thoại, chừa vùng an toàn; ẩn khi in, ở trang ẩn (companion.ts), khi người xem bấm "Ẩn Otto",
// và ở màn làm bài / trình đọc / kanban (CSS .companion). Bấm Otto mở bảng nhỏ: lời chào theo giờ, mẹo hoặc thử thách hôm nay,
// lối tắt theo tính năng đã ra mắt, "Góp ý & báo lỗi", "Ẩn Otto". Bảng là popover modal: giữ focus bên trong, Esc đóng.
// Hộp góp ý luôn được gắn (mở được từ chân trang cả ở trang ẩn Otto).
export function CompanionWidget({ locale, pathname }: { locale: Locale; pathname: string }) {
  useEffect(installErrorRing, []);
  const { hidden } = useCompanionState();
  const isVisible = !hidden && !isHiddenRoute(pathname);
  return (
    <>
      {isVisible && <Companion locale={locale} />}
      <FeedbackDialog locale={locale} />
    </>
  );
}

type Moment = { part: DayPart; tip: string };

function Companion({ locale }: { locale: Locale }) {
  const t = companionStrings(locale);
  const [isOpen, setOpen] = useState(false);
  // "Hỏi Otto": khung chat thay nội dung bảng (máy tính) hoặc mở tấm che toàn màn hình (điện thoại, < 640px).
  const [view, setView] = useState<"home" | "chat">("home");
  // Khung chat máy tính: 420×640, nút mở rộng thành ~720px.
  const [isExpanded, setExpanded] = useState(false);
  const isSmall = useIsSmall();
  const { user } = useCurrentUser();
  const isSheet = view === "chat" && isSmall;
  function openChat(question?: string) {
    setView("chat");
    if (isSmall) setOpen(false);
    if (question && user) void askOtto(question, locale);
  }
  // Hiện nhẹ một lần mỗi phiên; giờ và mẹo trong ngày đọc sau khi gắn (không đọc đồng hồ lúc render ở server).
  const [isEntering, setEntering] = useState(false);
  const [moment, setMoment] = useState<Moment | null>(null);
  useEffect(() => {
    const storage = (() => {
      try {
        return window.sessionStorage;
      } catch {
        return undefined;
      }
    })();
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- giá trị chỉ có ở trình duyệt (sessionStorage, đồng hồ máy).
    setEntering(shouldAnimateEntrance(storage));
    setMoment({ part: dayPart(now.getHours()), tip: pickDaily(t.tips, now) });
  }, [t.tips]);

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setOpen(open);
        if (!open) setView("home");
      }}
      modal
    >
      <div className={cn("companion fixed right-4 z-30 flex flex-col items-center gap-2 print:hidden lg:right-6", isEntering && "companion-enter")}>
        <button
          type="button"
          onClick={() => openFeedback("BUG")}
          aria-label={t.reportBug}
          title={t.reportBug}
          className="flex size-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-popover transition-colors hover:bg-item-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Bug className="size-4" aria-hidden="true" />
        </button>
        <PopoverAnchor asChild>
          <button
            type="button"
            onClick={() => setOpen(!isOpen)}
            aria-label={t.open}
            aria-expanded={isOpen}
            aria-haspopup="dialog"
            className="size-12 cursor-pointer rounded-full shadow-popover transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none lg:size-14"
          >
            <Mascot mood={isOpen ? "happy" : "idle"} className="size-full" />
          </button>
        </PopoverAnchor>
      </div>
      <PopoverContent side="top" align="end" sideOffset={10} aria-label={view === "chat" ? t.ask.title : t.panelLabel} className={cn(
          "p-0",
          view === "chat" && !isSmall
            ? cn("flex flex-col overflow-hidden", isExpanded ? "h-[min(46rem,calc(100dvh-7rem))] w-[min(45rem,calc(100vw-2rem))]" : "h-[min(40rem,calc(100dvh-7rem))] w-[min(26.25rem,calc(100vw-2rem))]")
            : "w-80",
        )}
      >
        {isOpen &&
          (view === "chat" && !isSmall ? (
            <AskOttoChat
              locale={locale}
              isExpanded={isExpanded}
              onToggleExpand={() => setExpanded(!isExpanded)}
              onClose={() => {
                setOpen(false);
                setView("home");
              }}
              className="h-full"
            />
          ) : (
            <Panel locale={locale} moment={moment} onClose={() => setOpen(false)} onAsk={openChat} />
          ))}
      </PopoverContent>
      <Sheet open={isSheet} onOpenChange={(open) => !open && setView("home")}>
        <SheetContent side="bottom" showCloseButton={false} aria-describedby={undefined} className="h-[100dvh] gap-0 p-0 data-[side=bottom]:h-[100dvh]">
          <SheetTitle className="sr-only">{t.ask.title}</SheetTitle>
          {isSheet && <AskOttoChat locale={locale} onClose={() => setView("home")} className="h-full" />}
        </SheetContent>
      </Sheet>
    </Popover>
  );
}

function Panel({ locale, moment, onClose, onAsk }: { locale: Locale; moment: Moment | null; onClose: () => void; onAsk: (question?: string) => void }) {
  const t = companionStrings(locale);
  const { user } = useCurrentUser();
  const features = useFeatures();
  const { items } = useMenu();
  const menuKeys = useMemo(() => (items ? new Set(items.map((item) => item.key)) : null), [items]);
  const actions = companionActions(locale, { menuKeys, features: features as Record<string, boolean> | undefined }, Boolean(user));
  const challenge = useTodayChallenge();
  const part = moment?.part ?? "evening";

  return (
    <div className="flex flex-col">
      <div className="flex items-start gap-3 border-b border-border p-4">
        <Mascot mood="happy" className="size-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-item text-foreground">
            {t.greeting[part]},
          </p>
          <p className="text-desc text-muted-foreground">{t.nudge[part]}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className="-mt-1 -mr-1 flex size-8 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:bg-item-hover hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>

      {features?.askOtto === true && <AskEntry locale={locale} onAsk={onAsk} />}

      {challenge ? (
        <Link href={localePath(locale, "/thu-thach/")} onClick={onClose} className="group flex items-start gap-3 border-b border-border px-4 py-3 hover:bg-item-hover">
          <Swords className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-label text-muted-foreground">{t.challengeLabel}</span>
            <span className="block text-desc text-foreground group-hover:underline">{challengeTitle(challenge, locale)}</span>
          </span>
        </Link>
      ) : (
        moment && (
          <div className="flex items-start gap-3 border-b border-border px-4 py-3">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-label text-muted-foreground">{t.tipLabel}</span>
              <span className="block text-desc text-foreground">{moment.tip}</span>
            </span>
          </div>
        )
      )}

      <nav aria-label={t.panelLabel} className="flex flex-col py-1">
        {actions.map((action) => (
          <Link key={action.key} href={action.href} onClick={onClose} className="group flex h-10 items-center gap-3 px-4 text-ui text-foreground hover:bg-item-hover">
            <span className="flex-1">{t.actions[action.key]}</span>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        ))}
        <button
          type="button"
          onClick={() => {
            onClose();
            openFeedback("BUG");
          }}
          className="flex h-10 cursor-pointer items-center gap-3 px-4 text-left text-ui text-foreground hover:bg-item-hover"
        >
          <MessageSquareWarning className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1">{t.feedback}</span>
        </button>
      </nav>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2">
        <span className="text-meta text-muted-foreground">{t.hideHint}</span>
        <button
          type="button"
          onClick={() => {
            onClose();
            setCompanionHidden(true);
          }}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 px-2 text-meta font-medium text-muted-foreground hover:bg-item-hover hover:text-foreground"
        >
          <EyeOff className="size-3.5" aria-hidden="true" />
          {t.hide}
        </button>
      </div>
    </div>
  );
}

// Ô "Hỏi Otto" ở đầu bảng: gõ rồi Enter mở khung chat và gửi luôn (khách: mở khung chat với lời mời đăng nhập).
function AskEntry({ locale, onAsk }: { locale: Locale; onAsk: (question?: string) => void }) {
  const t = companionStrings(locale).ask;
  const [draft, setDraft] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onAsk(draft.trim() || undefined);
      }}
      className="flex items-center gap-2 border-b border-border px-4 py-3"
    >
      <label htmlFor="ask-otto-entry" className="sr-only">
        {t.title}
      </label>
      <input
        id="ask-otto-entry"
        value={draft}
        maxLength={MAX_QUESTION}
        placeholder={`${t.title}: ${t.placeholder}`}
        onChange={(event) => setDraft(event.target.value)}
        className="h-9 min-w-0 flex-1 border border-input bg-background px-2.5 text-ui text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      />
      <button type="submit" aria-label={t.send} title={t.send} className="flex size-9 shrink-0 cursor-pointer items-center justify-center bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <ArrowUp className="size-4" aria-hidden="true" />
      </button>
    </form>
  );
}

const SMALL = "(max-width: 639px)";

function subscribeSmall(listener: () => void) {
  const query = window.matchMedia(SMALL);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function useIsSmall() {
  return useSyncExternalStore(subscribeSmall, () => window.matchMedia(SMALL).matches, () => false);
}
