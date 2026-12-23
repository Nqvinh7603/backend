"use client";

import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, ListOrdered } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isLearned } from "./deck";
import { LearnButton } from "./learn-button";
import { QuestionList, type ListItem } from "./question-list";
import { interviewStrings } from "./strings";
import { isTypingTarget } from "./card-parts";

type NavLink = { href: string; title: string };

// Trình đọc câu hỏi "Focus" (chủ dự án chọn phương án A, 27/11/2026): một cột đọc giữa ~720px (thẻ chốt và cột phụ dùng khung 65rem, 22/12/2026),
// danh sách câu cất vào ngăn kéo trái. Khung gồm:
// - thanh trên dính ngay dưới header app: "← chủ đề" · "Câu N / M" + vạch đã học/tổng · "Danh sách câu" (phím /) · câu trước / sau;
// - children: đầu câu (meta, H1, hàng nút), đáp án hoặc bảng khoá Pro, bình luận;
// - thanh dưới dính đáy (an toàn với tai thỏ): "← Câu trước" · "Đánh dấu đã học" (nút chính) · "Câu sau →".
//   Nằm trong luồng trang (sticky, không fixed) nên không đè chữ cuối trang. Trang khoá (learnId trống) không có nút đã học.
// Phím: ← / → sang câu trước / sau, / mở danh sách (giành trước phím / của ô tìm toàn site trên trang này).
// Điện thoại: thanh tab đáy của app ẩn đi khi có trình đọc (globals.css, [data-focus-reader]) để không chồng hai thanh.
export function FocusReader({
  locale,
  topic,
  items,
  current,
  index,
  prev,
  next,
  learnId,
  isWide,
  children,
}: {
  locale: Locale;
  topic: { id: string; title: string; subtopics?: { id: string; title: string }[] };
  items: ListItem[];
  current: string;
  index: number;
  prev?: NavLink;
  next?: NavLink & { isTopic?: boolean };
  learnId?: string;
  // Trang có thẻ chốt hai cột: khung 65rem thay cho một cột đọc 45rem (trang khoá).
  isWide?: boolean;
  children: ReactNode;
}) {
  const text = interviewStrings(locale).reader;
  const router = useRouter();
  const [isListOpen, setListOpen] = useState(false);
  const store = useProgress();
  const isHydrated = useHydrated();
  const learned = isHydrated ? items.filter((item) => isLearned(store.cards, item.id)).length : 0;
  const topicHref = localePath(locale, `/interview/${topic.id}/`);
  const nextLabel = next?.isTopic ? text.nextTopic : text.next;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      // Đang mở hộp thoại (danh sách câu, phóng to sơ đồ, ô tìm, menu chia sẻ): phím thuộc về hộp thoại.
      // Bỏ qua hộp thoại đã đóng hoặc bị ẩn: Next giữ trang câu trước trong <Activity> ẩn, ngăn kéo của nó còn nằm trong DOM.
      if (isDialogOpen()) return;
      if (event.key === "/") {
        event.preventDefault();
        event.stopPropagation();
        setListOpen(true);
      } else if (event.key === "ArrowLeft" && prev) {
        event.preventDefault();
        router.push(prev.href);
      } else if (event.key === "ArrowRight" && next) {
        event.preventDefault();
        router.push(next.href);
      }
    }
    // Pha bắt ở window chạy trước trình nghe của ô tìm toàn site (document): phím / mở danh sách câu thay vì ô tìm.
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [prev, next, router]);

  return (
    <div data-focus-reader="" className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <div className="sticky top-14 z-20 border-b border-border bg-background">
        <div className="grid h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:px-6">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href={topicHref}
              aria-label={interviewStrings(locale).hub.backTo(topic.title)}
              className="inline-flex h-9 min-w-0 items-center gap-1.5 px-2 text-ui font-medium text-muted-foreground transition-colors hover:text-foreground sm:-ml-2"
            >
              <ArrowLeft className="size-4 shrink-0" />
              <span className="truncate max-sm:hidden">{topic.title}</span>
            </Link>
            <span className="text-ui font-medium text-foreground tabular-nums sm:hidden">{text.counter(index + 1, items.length)}</span>
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            <span className="text-ui font-medium text-foreground tabular-nums">{text.counter(index + 1, items.length)}</span>
            <div role="progressbar" aria-label={text.learnedOf(learned, items.length)} aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={learned} title={text.learnedOf(learned, items.length)} className="h-1.5 w-30 overflow-hidden rounded-full bg-border">
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${items.length ? (learned / items.length) * 100 : 0}%` }} />
            </div>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => setListOpen(true)} aria-haspopup="dialog" aria-keyshortcuts="/" title={text.keys} className="text-muted-foreground hover:text-foreground max-sm:size-9 max-sm:px-0">
              <ListOrdered className="size-4" />
              <span className="max-sm:sr-only">{text.openList}</span>
              <kbd className="ml-1 hidden rounded-sm border border-border px-1.5 font-sans text-meta font-medium text-muted-foreground sm:inline">/</kbd>
            </Button>
            <div className="hidden items-center gap-1.5 sm:flex">
              <NavButton link={prev} label={text.prev} rel="prev">
                <ChevronLeft />
              </NavButton>
              <NavButton link={next} label={nextLabel} rel="next">
                <ChevronRight />
              </NavButton>
            </div>
          </div>
        </div>
      </div>

      <Sheet open={isListOpen} onOpenChange={setListOpen}>
        <SheetContent
          side="left"
          className="w-full gap-0 bg-background p-0 data-[side=left]:w-full sm:w-[420px] data-[side=left]:sm:w-[420px] data-[side=left]:sm:max-w-[420px] [&>button]:top-2 [&>button]:right-2"
          // Không tự focus ô tìm (điện thoại sẽ bật bàn phím che danh sách): focus câu đang xem.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("[aria-current=page]")?.focus({ preventScroll: true });
          }}
        >
          <SheetTitle className="sr-only">{text.list}</SheetTitle>
          {isListOpen && <QuestionList locale={locale} items={items} subtopics={topic.subtopics} current={current} topic={{ title: topic.title, href: topicHref }} onSelect={() => setListOpen(false)} />}
        </SheetContent>
      </Sheet>

      <div className="w-full flex-1 px-4 pt-8 pb-12 sm:px-6 sm:pt-10">
        <div className={cn("mx-auto", isWide ? "max-w-[65rem]" : "max-w-180")}>{children}</div>
      </div>

      <nav aria-label={text.pager} className="sticky bottom-0 z-20 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]">
        <div className="px-4 sm:px-6">
          <div className={cn("mx-auto flex h-16 items-center gap-2", isWide ? "max-w-[65rem]" : "max-w-180")}>
            <BottomLink link={prev} label={text.prev} rel="prev" side="prev" />
            <div className="ml-auto flex items-center gap-2">
              {learnId && <LearnButton id={learnId} labels={{ markLearned: text.markLearned, learned: text.learned }} />}
              <BottomLink link={next} label={nextLabel} rel="next" side="next" />
            </div>
          </div>
        </div>
      </nav>
    </div>
  );
}

function isDialogOpen() {
  return [...document.querySelectorAll<HTMLElement>("[role=dialog], [role=menu]")].some((element) => element.dataset.state !== "closed" && element.checkVisibility());
}

function NavButton({ link, label, rel, children }: { link?: NavLink; label: string; rel: "prev" | "next"; children: ReactNode }) {
  if (!link) {
    return (
      <Button variant="outline" size="icon-sm" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon-sm">
      <Link href={link.href} prefetch={false} rel={rel} aria-label={`${label}: ${link.title}`} title={link.title}>
        {children}
      </Link>
    </Button>
  );
}

// Thanh dưới: từ sm là nút chữ ("← Câu trước", "Câu sau →"), điện thoại chỉ icon (nhãn cho trình đọc màn hình).
function BottomLink({ link, label, rel, side }: { link?: NavLink; label: string; rel: "prev" | "next"; side: "prev" | "next" }) {
  const isPrev = side === "prev";
  const icon = isPrev ? <ArrowLeft /> : <ArrowRight />;
  const content = (
    <>
      {isPrev && icon}
      <span className="max-sm:sr-only">{label}</span>
      {!isPrev && icon}
    </>
  );
  const className = cn("max-sm:size-10 max-sm:px-0", isPrev && "sm:-ml-3");
  if (!link) {
    return (
      <Button variant={isPrev ? "ghost" : "outline"} disabled className={className}>
        {content}
      </Button>
    );
  }
  return (
    <Button asChild variant={isPrev ? "ghost" : "outline"} className={className}>
      <Link href={link.href} prefetch={false} rel={rel} title={link.title}>
        {content}
      </Link>
    </Button>
  );
}
