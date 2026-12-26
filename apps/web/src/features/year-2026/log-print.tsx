"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import type { Locale } from "@/lib/i18n";
import { prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Paper } from "./paper";
import { flight, paperLeft, printLength, printStarts, sweep } from "./print-timeline";
import { yearStrings } from "./strings";
import { commitDate, commitsOf, formatCount, type YearCommit } from "./year";

export const LOG_COMMAND = "git log --reverse --since=2026-01-01";
const TAG_COMMAND = "git tag -a v2026 -m";
// Một khung hình dài hơn mức này là máy đang bận hoặc tab vừa ẩn: không nhảy cóc.
const MAX_FRAME_MS = 50;

type Props = { locale: Locale; mask: number; dotsRef: RefObject<HTMLElement | null>; isSkipped: boolean; onDone: () => void };

// Cảnh in: tờ giấy neo đáy khung và trồi lên từng nấc từ khe máy in (chính là thanh đếm câu), chấm của mỗi câu "Có" bay từ thanh đó vào
// nhánh commit, chữ được quét ra. Một đồng hồ requestAnimationFrame duy nhất, chỉ ghi transform và opacity, dừng khi tab ẩn.
export function LogPrint({ locale, mask, dotsRef, isSkipped, onDone }: Props) {
  const t = yearStrings(locale);
  const commits = commitsOf(mask);
  const paperRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const doneRef = useRef(onDone);

  useEffect(() => {
    doneRef.current = onDone;
  });

  useLayoutEffect(() => {
    const paper = paperRef.current;
    const head = headRef.current;
    const rail = dotsRef.current;
    if (!paper || !head || !rail) return;
    const rows = [...paper.querySelectorAll<HTMLElement>("[data-row]")];
    const heights = rows.map((row) => row.offsetHeight);
    // Lề trên và dưới của tờ giấy đi cùng dòng đầu tiên.
    heights[0] += paper.offsetHeight - heights.reduce((sum, height) => sum + height, 0);
    const starts = printStarts(rows.length);
    const total = printLength(starts);
    const covers = rows.map((row) => row.querySelector<HTMLElement>("[data-cover]"));
    const nodes = rows.map((row) => row.querySelector<HTMLElement>("[data-node]"));
    const dots = rows.map((row) => (row.dataset.row ? rail.querySelector<HTMLElement>(`[data-dot="${row.dataset.row}"]`) : null));
    const centre = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    // Đo một lần, lúc giấy đang ở vị trí cuối: đường bay của từng chấm = vị trí nút trong giấy trừ vị trí chấm trên thanh.
    const routes = rows.map((_, row) => {
      const node = nodes[row];
      const dot = dots[row];
      if (!node || !dot) return null;
      const from = centre(dot.getBoundingClientRect());
      const to = centre(node.getBoundingClientRect());
      return { x: to.x - from.x, y: to.y - from.y };
    });
    const width = paper.offsetWidth;

    const draw = (time: number) => {
      const left = paperLeft(time, starts, heights);
      paper.style.transform = `translate3d(0, ${left.toFixed(2)}px, 0)`;
      let headAt = 0;
      rows.forEach((_, row) => {
        const wiped = sweep(time, starts[row]);
        if (time >= starts[row]) headAt = wiped;
        covers[row]?.style.setProperty("transform", `scaleX(${(1 - wiped).toFixed(4)})`);
        const route = routes[row];
        const flown = flight(time, starts[row]);
        nodes[row]?.style.setProperty("opacity", flown >= 1 ? "1" : "0");
        if (!route || !dots[row]) return;
        dots[row].style.transform = `translate3d(${(route.x * flown).toFixed(1)}px, ${((route.y + left) * flown).toFixed(1)}px, 0)`;
        dots[row].style.opacity = flown >= 1 ? "0" : "1";
      });
      head.style.transform = `translate3d(${(headAt * (width - 28)).toFixed(1)}px, 0, 0)`;
      head.style.opacity = time >= total ? "0" : "1";
    };

    if (isSkipped || prefersReducedMotion()) {
      draw(total);
      doneRef.current();
      return;
    }
    let elapsed = 0;
    let last: number | null = null;
    let frame = 0;
    const tick = (now: number) => {
      elapsed += last === null ? 0 : Math.min(MAX_FRAME_MS, now - last);
      last = now;
      draw(Math.min(elapsed, total));
      if (elapsed >= total) doneRef.current();
      else frame = requestAnimationFrame(tick);
    };
    draw(0);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      // Trả các chấm về chỗ cũ, để lần đo sau (bấm "Xem luôn") đo đúng gốc.
      dots.forEach((dot) => dot?.removeAttribute("style"));
      paper.style.transform = "";
    };
  }, [dotsRef, isSkipped, mask]);

  return (
    <div className="absolute inset-x-0 top-0 -bottom-6">
      <div className="absolute inset-0 overflow-clip">
        <div ref={paperRef} className="absolute inset-x-0 bottom-0">
          <Paper className="rounded-b-none border-b-0 pt-4 pb-2 font-mono">
            <Line>
              <span className="text-muted-foreground">$ </span>
              {LOG_COMMAND}
            </Line>
            {commits.length === 0 ? (
              <Line className="text-destructive">{t.empty}</Line>
            ) : (
              <>
                <ol aria-label={t.sheetLabel}>
                  {commits.map((commit, order) => (
                    <CommitRow key={commit.id} locale={locale} commit={commit} message={t.items[commit.id].commit} isFirst={order === 0} />
                  ))}
                </ol>
                <Line className="pt-2">
                  <span className="text-muted-foreground">$ </span>
                  {TAG_COMMAND}
                  <span aria-hidden className="ml-2 inline-block h-3.5 w-2 rounded-none bg-foreground align-middle" />
                </Line>
              </>
            )}
          </Paper>
        </div>
      </div>
      <span ref={headRef} aria-hidden className="absolute bottom-0 left-0 z-10 h-1.5 w-7 rounded-full bg-foreground" />
    </div>
  );
}

function Line({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div data-row="" className={cn("px-3 pb-3 text-meta sm:px-4", className)}>
      <div className="relative wrap-anywhere">
        {children}
        <Cover />
      </div>
    </div>
  );
}

function CommitRow({ locale, commit, message, isFirst }: { locale: Locale; commit: YearCommit; message: string; isFirst: boolean }) {
  return (
    <li data-row={commit.index} className="relative flex gap-3 px-3 pb-3 sm:px-4">
      <span aria-hidden className={cn("absolute bottom-0 left-[calc(0.75rem+4px)] w-0.5 bg-border-strong sm:left-[calc(1rem+4px)]", isFirst ? "top-2" : "top-0")} />
      <span data-node="" aria-hidden className="relative mt-[3px] size-2.5 shrink-0 rounded-full bg-primary" />
      <div className="relative min-w-0 flex-1">
        <p className="flex flex-wrap gap-x-2 text-meta text-muted-foreground sm:gap-x-3">
          <span>{commit.hash}</span>
          <span>{commitDate(locale, commit)}</span>
          <span className="ml-auto whitespace-nowrap">
            <Stat locale={locale} commit={commit} />
          </span>
        </p>
        <p className="mt-1 text-ui text-foreground wrap-anywhere">{message}</p>
        <Cover />
      </div>
    </li>
  );
}

function Stat({ locale, commit }: { locale: Locale; commit: YearCommit }) {
  return (
    <>
      <span className="text-diff-add-fg">+{formatCount(locale, commit.added)}</span> <span className="text-diff-del-fg">−{formatCount(locale, commit.removed)}</span>
    </>
  );
}

// Miếng che cùng màu giấy, thu về bên phải: chữ hiện ra như đầu in vừa đi qua.
function Cover() {
  return <span data-cover="" aria-hidden className="absolute -inset-y-0.5 inset-x-0 origin-right rounded-none bg-card" />;
}
