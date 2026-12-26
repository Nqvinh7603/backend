"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { BLEED_ARTS, CardArt, OpenArt } from "./card-art";
import { CardDeck } from "./card-deck";
import type { Direction, Throw } from "./fling";
import { LogPrint } from "./log-print";
import { yearStrings } from "./strings";
import { ITEMS, maskOf, TOTAL } from "./year";
import { YearResult } from "./year-result";

// Nút đổi việc tại chỗ (Bắt đầu → Có / Không, câu cuối → Xem luôn → Xem danh hiệu): chạm đúp không được rơi vào nút mới.
const GUARD_MS = 350;
const TYPING = "input, textarea, select, [contenteditable=true], [role=listbox], [role=menu], [role=dialog]";

export function YearGame({ locale }: { locale: Locale }) {
  const [round, setRound] = useState(0);
  return <Round key={round} locale={locale} isReplay={round > 0} onRestart={() => setRound((value) => value + 1)} />;
}

// Một lượt: màn mở là thẻ đầu của chồng, rồi 12 thẻ câu hỏi, rồi tờ log in ra, rồi kết quả. Không lưu gì: tải lại trang là chơi lại.
function Round({ locale, isReplay, onRestart }: { locale: Locale; isReplay: boolean; onRestart: () => void }) {
  const t = yearStrings(locale);
  // thrown[0] là thẻ mở, thrown[1..12] là câu trả lời.
  const [thrown, setThrown] = useState<Throw[]>([]);
  const [gone, setGone] = useState(0);
  const [lean, setLean] = useState<Direction | null>(null);
  const [isSkipped, setSkipped] = useState(false);
  const [isPrinted, setPrinted] = useState(false);
  const [isRevealed, setRevealed] = useState(false);
  const swappedAt = useRef(0);
  const railRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  const answers = thrown.slice(1).map((item) => item.direction === "yes");
  const phase = thrown.length === 0 ? "open" : answers.length < TOTAL ? "play" : "print";
  const asking = phase === "play" ? ITEMS[answers.length] : null;

  const swap = (action: () => void) => {
    if (performance.now() - swappedAt.current < GUARD_MS) return;
    action();
  };
  const toss = (value: Throw) =>
    swap(() => {
      if (thrown.length === 0 || thrown.length === TOTAL) swappedAt.current = performance.now();
      setThrown((items) => (items.length > TOTAL ? items : [...items, value]));
    });
  const answer = (direction: Direction) => toss({ direction, vx: 0, vy: 0 });

  // Nút vừa bấm biến mất khi đổi màn: đưa tiêu điểm sang nút thay nó.
  useEffect(() => {
    if (phase !== "open" || isReplay) actionsRef.current?.querySelector<HTMLElement>("[data-main]")?.focus({ preventScroll: true });
  }, [phase, isPrinted, isReplay]);

  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest(TYPING)) return;
      const direction = event.key === "ArrowRight" ? "yes" : event.key === "ArrowLeft" ? "no" : null;
      if (!direction) return;
      event.preventDefault();
      answer(direction);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (isRevealed) return <YearResult locale={locale} mask={maskOf(answers)} onRestart={onRestart} />;

  const cards = [
    {
      id: "open",
      content: (
        <>
          <h1 className="p-6 text-title text-balance text-foreground sm:p-8 sm:text-display">{t.open}</h1>
          <div className="min-h-0 flex-1 px-6 sm:px-8">
            <OpenArt />
          </div>
        </>
      ),
    },
    ...ITEMS.map((item) => ({
      id: item.id,
      content: (
        <>
          <div className="p-6 sm:p-8">
            <p className="text-lead text-muted-foreground">{t.ask}</p>
            <p className="mt-1 text-title-sm text-balance text-foreground sm:text-title">{t.items[item.id].question}</p>
            <p className="mt-3 text-lead text-pretty text-muted-foreground">{t.items[item.id].detail}</p>
          </div>
          <div className={cn("px-4 sm:px-8", BLEED_ARTS.has(item.id) ? "mt-auto transition-opacity group-data-under/card:opacity-0" : "my-auto pb-6 sm:pb-8")}>
            <CardArt id={item.id} locale={locale} />
          </div>
        </>
      ),
    })),
  ];

  // data-focus-reader: ẩn thanh tab đáy của app ở điện thoại, hai nút trả lời nằm trong tầm ngón cái.
  return (
    <div data-focus-reader="" className="mx-auto flex h-[calc(100dvh-3.5rem-1.5rem)] max-h-[44rem] min-h-[33rem] max-w-[27rem] flex-col sm:h-[calc(100dvh-9rem)]">
      {phase !== "open" && <h1 className="sr-only">{t.metaTitle}</h1>}
      <p role="status" className="sr-only">
        {asking && `${t.progress(answers.length + 1, TOTAL)}. ${t.ask} ${t.items[asking.id].question} ${t.items[asking.id].detail}`}
      </p>
      <div className="relative min-h-0 flex-1">
        {phase === "print" && <LogPrint locale={locale} mask={maskOf(answers)} dotsRef={railRef} isSkipped={isSkipped} onDone={() => setPrinted(true)} />}
        <CardDeck cards={cards} thrown={thrown} gone={gone} onThrow={toss} onGone={(count) => setGone((value) => Math.max(value, count))} onLean={setLean} />
      </div>

      <Rail ref={railRef} answers={answers} isAsking={phase === "play"} isPrinting={phase === "print"} />

      <div ref={actionsRef} className="mt-3 grid h-13 shrink-0 grid-cols-2 gap-3">
        {phase === "open" && (
          <Button type="button" size="lg" data-main="" className="col-span-2 h-full" onClick={() => answer("yes")}>
            {t.start}
          </Button>
        )}
        {phase === "play" && (
          <>
            <Button type="button" variant="outline" size="lg" aria-keyshortcuts="ArrowLeft" className={cn("h-full", lean === "no" && "border-primary bg-primary-light text-primary")} onClick={() => answer("no")}>
              <Key>←</Key>
              {t.no}
            </Button>
            <Button type="button" variant="outline" size="lg" data-main="" aria-keyshortcuts="ArrowRight" className={cn("h-full", lean === "yes" && "border-primary bg-primary-light text-primary")} onClick={() => answer("yes")}>
              {t.yes}
              <Key>→</Key>
            </Button>
          </>
        )}
        {phase === "print" && (
          <Button
            key={isPrinted ? "reveal" : "skip"}
            type="button"
            size="lg"
            data-main=""
            variant={isPrinted ? "default" : "outline"}
            className="col-span-2 h-full"
            onClick={() =>
              swap(() => {
                swappedAt.current = performance.now();
                if (isPrinted) setRevealed(true);
                else setSkipped(true);
              })
            }
          >
            {isPrinted ? t.reveal : t.skip}
          </Button>
        )}
      </div>
    </div>
  );
}

function Key({ children }: { children: string }) {
  return (
    <kbd aria-hidden className="hidden rounded-md border border-border px-1.5 font-sans text-meta font-normal text-muted-foreground pointer-fine:inline">
      {children}
    </kbd>
  );
}

// Thanh đếm câu: mười hai chấm, "Có" thì đặc, "Không" thì còn một vạch. Tới cảnh in, thanh này là khe máy in và nhả từng chấm vào tờ log.
function Rail({ ref, answers, isAsking, isPrinting }: { ref: React.Ref<HTMLDivElement>; answers: readonly boolean[]; isAsking: boolean; isPrinting: boolean }) {
  return (
    <div ref={ref} aria-hidden className={cn("relative z-10 mt-6 flex h-9 shrink-0 items-center justify-between rounded-xl border px-5 transition-colors", isPrinting ? "border-border-strong bg-muted-solid" : "border-transparent")}>
      {ITEMS.map((item, index) => {
        const isYes = answers[index];
        return (
          <span key={item.id} className="relative flex size-2.5 items-center justify-center">
            <span className={cn("rounded-full transition-[transform,opacity]", isYes === undefined ? "size-1.5 bg-border-strong" : "h-0.5 w-2 bg-border-strong", isAsking && index === answers.length && "size-2.5 border-2 border-primary bg-card")} />
            {isYes && <span data-dot={index} className="absolute inset-0 rounded-full bg-primary" />}
          </span>
        );
      })}
    </div>
  );
}
