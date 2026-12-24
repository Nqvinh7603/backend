"use client";

import { Bug, EyeOff, Lightbulb, MessageSquareWarning, MoreHorizontal, Swords, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useCurrentUser, useFeatures } from "@/features/auth/current-user";
import { challengeTitle, type ChallengeToday } from "@/features/challenge/challenge";
import { useMenu } from "@/features/shell/menu-provider";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AskOttoChat, OTTO_ICON_BUTTON } from "./ask-otto-chat";
import { useTodayChallenge } from "./use-today-challenge";
import { focusAiCard, useAiCardReady } from "@/features/ai-interview/card-signal";
import { companionActions, dayPart, hasNewChallenge, isHiddenRoute, markAiNudged, markChallengeSeen, markNudged, NUDGE_IDLE_MS, nudgeLine, openTarget, pickDaily, pickNudge, shouldAnimateEntrance, type DayPart, type NudgeKind } from "./companion";
import { FeedbackDialog } from "./feedback-dialog";
import { installErrorRing } from "./feedback";
import { Mascot } from "./mascot";
import { useToday } from "@/lib/use-occasion";
import { useOttoLife } from "./otto-life";
import { openFeedback, setCompanionHidden, useCompanionState } from "./store";
import { companionStrings } from "./strings";

// Otto ở góc phải dưới (12/12/2026, thay nút Discord nổi đã gỡ ở PR #307 vì ồn). Nút báo lỗi nhỏ phía trên chỉ hiện khi trỏ hay
// focus vào Otto (24/12/2026: đứng sẵn thì nó đè lên giá và tên bài ở mép phải); màn cảm ứng không có nút này, "Góp ý & báo lỗi" nằm
// trong menu của Otto và ở chân trang.
// Đứng trên thanh tab đáy ở điện thoại, chừa vùng an toàn; ẩn khi in, ở trang ẩn (companion.ts), khi người xem bấm "Ẩn Otto",
// và ở màn làm bài / trình đọc / kanban (CSS .companion). Bấm Otto (13/12/2026): có "Hỏi Otto" thì mở thẳng khung chat
// (máy tính: popover 440×680; điện thoại: tấm che toàn màn hình), lối tắt cũ + "Góp ý & báo lỗi" + "Ẩn Otto" nằm trong menu
// "⋯" ở đầu khung; chưa có "Hỏi Otto" thì vẫn là bảng nhỏ cũ (lời chào, mẹo / thử thách, lối tắt). Popover modal: giữ focus,
// Esc đóng. Hộp góp ý luôn được gắn (mở được từ chân trang cả ở trang ẩn Otto).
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
  // Khung chat máy tính: 440×680, nút mở rộng thành 760px.
  const [isExpanded, setExpanded] = useState(false);
  const isSmall = useIsSmall();
  const features = useFeatures();
  const target = openTarget(features?.askOtto === true, isSmall);
  const isSheet = isOpen && target === "sheet";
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

  // Otto "sống": thở / nháy mắt / nhìn theo con trỏ (otto-life.ts + CSS .otto-*), vui khi rê chuột hay focus.
  const ottoRef = useRef<SVGSVGElement>(null);
  useOttoLife(ottoRef);
  const [isHovered, setHovered] = useState(false);
  // Dịp lễ hôm nay: Otto đội mũ Noel, cài hoa mai… (biết sau khi trang chạy; nằm trong hình tròn cố định nên không đẩy gì).
  const { occasion } = useToday();

  // Chấm báo: thử thách hôm nay chưa xem (mở Otto là đã xem, localStorage).
  const challenge = useTodayChallenge();
  const [isNewChallenge, setNewChallenge] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage chỉ có ở trình duyệt.
    setNewChallenge(hasNewChallenge(challenge?.day, localStore()));
  }, [challenge?.day]);
  useEffect(() => {
    if (!isOpen || !challenge) return;
    markChallengeSeen(challenge.day, localStore());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đánh dấu đã xem khi bảng mở.
    setNewChallenge(false);
  }, [isOpen, challenge]);

  // Lời nhắc: đứng yên NUDGE_IDLE_MS trên trang thì Otto nói một câu, một lần mỗi phiên (sessionStorage), tự ẩn sau 12 s.
  // Trang câu hỏi có khung "Thử AI chấm câu này" đang chờ: câu nhắc là gợi ý thử AI chấm, bấm thì cuộn tới khung (Otto vốn ẩn
  // trong trình đọc câu hỏi, chỉ hiện lúc nói câu này: globals.css [data-ai-nudge]).
  const aiCardReady = useAiCardReady();
  const [nudge, setNudge] = useState<{ text: string; kind: NudgeKind } | null>(null);
  const challengeLine = challenge ? t.nudgeChallenge(challengeTitle(challenge, locale)) : undefined;
  const nudgeState = useRef({ isOpen, challengeLine, aiCardReady });
  useEffect(() => {
    nudgeState.current = { isOpen, challengeLine, aiCardReady };
  }, [isOpen, challengeLine, aiCardReady]);
  useEffect(() => {
    const session = sessionStore();
    if (!pickNudge(session, aiCardReady)) return;
    let idle = 0;
    let hide = 0;
    const arm = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        const kind = pickNudge(session, nudgeState.current.aiCardReady);
        if (document.hidden || nudgeState.current.isOpen || !kind) return arm();
        if (kind === "ai") markAiNudged(session);
        else markNudged(session);
        setNudge({ kind, text: kind === "ai" ? t.nudgeAiCard : nudgeLine(t.nudges, nudgeState.current.challengeLine, Math.random()) });
        hide = window.setTimeout(() => setNudge(null), 12_000);
        events.forEach((name) => window.removeEventListener(name, arm));
      }, NUDGE_IDLE_MS);
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, arm, { passive: true }));
    arm();
    return () => {
      window.clearTimeout(idle);
      window.clearTimeout(hide);
      events.forEach((name) => window.removeEventListener(name, arm));
    };
  }, [t.nudges, t.nudgeAiCard, aiCardReady]);

  // Otto hiện trong trình đọc câu hỏi chỉ từ lúc nói gợi ý AI cho tới khi bóng nói và bảng của Otto đều đóng.
  const [isAiVisible, setAiVisible] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- theo bóng nói / bảng, không phải dữ liệu render.
    if (nudge?.kind === "ai") setAiVisible(true);
    else if (!nudge && !isOpen) setAiVisible(false);
  }, [nudge, isOpen]);

  const close = () => setOpen(false);
  const menu = <OttoMenu locale={locale} onClose={close} />;

  return (
    <Popover open={isOpen && !isSheet} onOpenChange={setOpen} modal>
      <div data-ai-nudge={isAiVisible ? "" : undefined} className={cn("companion fixed right-4 z-30 print:hidden lg:right-6", isEntering && "companion-enter")}>
        <div className="relative">
          {nudge && !isOpen && (
            <div role="status" className="otto-bubble absolute right-[calc(100%+0.75rem)] bottom-1 flex w-max max-w-56 items-start gap-1 border border-border bg-popover py-2 pr-1 pl-3 text-desc text-popover-foreground shadow-popover">
              <button
                type="button"
                onClick={() => {
                  setNudge(null);
                  if (nudge.kind === "ai") focusAiCard();
                  else setOpen(true);
                }}
                className="min-w-0 cursor-pointer text-left wrap-anywhere hover:underline"
              >
                {nudge.text}
              </button>
              <button type="button" onClick={() => setNudge(null)} aria-label={t.dismiss} title={t.dismiss} className="flex size-6 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:bg-item-hover hover:text-foreground">
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          <PopoverAnchor asChild>
            <button
              type="button"
              onClick={() => {
                setNudge(null);
                setOpen(!isOpen);
              }}
              onPointerEnter={() => setHovered(true)}
              onPointerLeave={() => setHovered(false)}
              onFocus={() => setHovered(true)}
              onBlur={() => setHovered(false)}
              aria-label={isNewChallenge ? `${t.open} · ${t.newChallenge}` : t.open}
              aria-expanded={isOpen}
              aria-haspopup="dialog"
              className="otto-button relative block size-12 cursor-pointer rounded-full shadow-popover focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none lg:size-14"
            >
              <Mascot ref={ottoRef} live mood={isOpen || isHovered ? "happy" : "idle"} outfit={occasion?.outfit} className="size-full" />
              {isNewChallenge && !isOpen && <span aria-hidden="true" className="otto-dot absolute top-0 right-0 size-3 rounded-full bg-amber-500 ring-2 ring-background" />}
            </button>
          </PopoverAnchor>
          <div className="companion-bug absolute bottom-full left-1/2 -translate-x-1/2 pb-2">
            <button
              type="button"
              onClick={() => openFeedback("BUG")}
              aria-label={t.reportBug}
              title={t.reportBug}
              className="otto-wiggle flex size-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-popover transition-colors hover:bg-item-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <Bug className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        aria-label={target === "chat" ? t.ask.title : t.panelLabel}
        className={cn(
          "otto-panel p-0",
          target === "chat"
            ? cn("flex flex-col overflow-hidden rounded-[16px]", isExpanded ? "h-[min(48rem,calc(100dvh-7rem))] w-[min(47.5rem,calc(100vw-2rem))]" : "h-[min(42.5rem,calc(100dvh-7rem))] w-[min(27.5rem,calc(100vw-2rem))]")
            : "w-80",
        )}
      >
        {isOpen &&
          (target === "chat" ? (
            <AskOttoChat locale={locale} isExpanded={isExpanded} onToggleExpand={() => setExpanded(!isExpanded)} onClose={close} menu={menu} className="h-full" />
          ) : (
            <Panel locale={locale} moment={moment} challenge={challenge} onClose={close} />
          ))}
      </PopoverContent>
      <Sheet open={isSheet} onOpenChange={setOpen}>
        <SheetContent side="bottom" showCloseButton={false} aria-describedby={undefined} className="h-[100dvh] gap-0 p-0 data-[side=bottom]:h-[100dvh]">
          <SheetTitle className="sr-only">{t.ask.title}</SheetTitle>
          {isSheet && <AskOttoChat locale={locale} onClose={close} menu={menu} className="h-full" />}
        </SheetContent>
      </Sheet>
    </Popover>
  );
}

function useShortcuts(locale: Locale) {
  const { user } = useCurrentUser();
  const features = useFeatures();
  const { items } = useMenu();
  const menuKeys = useMemo(() => (items ? new Set(items.map((item) => item.key)) : null), [items]);
  return companionActions(locale, { menuKeys, features: features as Record<string, boolean> | undefined }, Boolean(user));
}

// Menu "⋯" ở đầu khung chat: lối tắt theo tính năng đã ra mắt, "Góp ý & báo lỗi", "Ẩn Otto".
function OttoMenu({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const t = companionStrings(locale);
  const actions = useShortcuts(locale);
  const item = "h-9 cursor-pointer gap-3 rounded-[6px] px-2.5 text-ui";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label={t.ask.more} title={t.ask.more} className={cn(OTTO_ICON_BUTTON, "data-[state=open]:bg-item-hover data-[state=open]:text-foreground")}>
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-60 rounded-[12px] border border-border p-1.5">
        <DropdownMenuLabel className="px-2.5 py-1.5 text-label font-normal text-muted-foreground">{t.ask.shortcuts}</DropdownMenuLabel>
        {actions.map((action) => (
          <DropdownMenuItem key={action.key} asChild className={item}>
            <Link href={action.href} onClick={onClose}>
              <span className="flex-1">{t.actions[action.key]}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className="my-1.5" />
        <DropdownMenuItem
          className={item}
          onSelect={() => {
            onClose();
            openFeedback("BUG");
          }}
        >
          <MessageSquareWarning className="size-4 text-muted-foreground" aria-hidden="true" />
          {t.feedback}
        </DropdownMenuItem>
        <DropdownMenuItem
          className={item}
          onSelect={() => {
            onClose();
            setCompanionHidden(true);
          }}
        >
          <EyeOff className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1">{t.hide}</span>
        </DropdownMenuItem>
        <p className="px-2.5 pt-0.5 pb-1.5 text-meta text-muted-foreground">{t.hideHint}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Bảng nhỏ cũ, cho người xem chưa có "Hỏi Otto": lời chào, thử thách hôm nay hoặc mẹo, lối tắt, góp ý, ẩn Otto.
function Panel({ locale, moment, challenge, onClose }: { locale: Locale; moment: Moment | null; challenge: ChallengeToday | null; onClose: () => void }) {
  const t = companionStrings(locale);
  const actions = useShortcuts(locale);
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

const SMALL = "(max-width: 639px)";

function subscribeSmall(listener: () => void) {
  const query = window.matchMedia(SMALL);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function useIsSmall() {
  return useSyncExternalStore(subscribeSmall, () => window.matchMedia(SMALL).matches, () => false);
}

// Lưu trữ của trình duyệt có thể bị chặn (chế độ riêng tư): undefined, các hàm ở companion.ts tự bỏ qua.
function localStore() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function sessionStore() {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}
