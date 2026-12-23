"use client";

import { ArrowRight, Check, RefreshCw, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { loadAnswers, type ProAnswerResult } from "@/features/interview/deck";
import { TopicArt } from "@/features/interview/topic-art";
import { splitShortAnswer } from "@/features/interview/short-answer";
import { ProtectedAnswer } from "@/features/pro/protected-answer";
import { gradeCard } from "@/features/progress/store";
import { localePath, type Locale } from "@/lib/i18n";
import { prefersReducedMotion } from "@/lib/motion";
import { taskCopy, todayCardStrings } from "../today-strings";
import { areaLook, areaOfTopic, sourceLook, type TopicArea } from "./areas";
import { keepFlags, type DeckItem } from "./deck";
import { useCardAnswer } from "./use-card-answer";

const SHOWN = 3;
const LEAVE_MS = 340;

// Chồng thẻ: thẻ trên cùng là câu thật của hôm nay. Lật ra 3 ý, chấm Nhớ / Chưa nhớ bằng đúng gradeCard của trang Ôn lại (cùng lịch, cùng
// đồng bộ), thẻ bay đi và thẻ dưới lên. Thứ tự lấy thẳng từ kho tiến độ nên không có phiên riêng để lệch.
export function ReviewDeck({ locale, areas, items }: { locale: Locale; areas: TopicArea[]; items: DeckItem[] }) {
  const text = todayCardStrings(locale).deck;
  const [sentBack, setSentBack] = useState<string[]>([]);
  const [flipped, setFlipped] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<{ item: DeckItem; way: "known" | "forgot" } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const isSeen = useRef(false);
  const ordered = [...items].sort((a, b) => sentBack.indexOf(a.key) - sentBack.indexOf(b.key));
  const top = ordered[0];

  // Mặt vừa lật tới chỉ nhận focus được sau khi nó hiện ra (90 ms, member.css), máy chậm thì lâu hơn: thử từng khung hình, tối đa một giây.
  function focusTop(name: "front" | "back", tries = 60) {
    requestAnimationFrame(() => {
      const target = root.current?.querySelector<HTMLElement>(`[data-pos="0"] [data-focus="${name}"]`);
      target?.focus({ preventScroll: true });
      if (tries > 0 && root.current && document.activeElement !== target) focusTop(name, tries - 1);
    });
  }
  function flip() {
    if (top?.type !== "question") return;
    setFlipped(top.key);
    focusTop("back");
  }
  function grade(remembered: boolean) {
    if (top?.type !== "question" || flipped !== top.key) return;
    if (!prefersReducedMotion()) setLeaving({ item: top, way: remembered ? "known" : "forgot" });
    setFlipped(null);
    gradeCard(top.card.id, remembered);
    focusTop("front");
  }

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(null), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => (isSeen.current = entry.intersectionRatio > 0.6), { threshold: [0, 0.6, 1] });
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  // Phím tắt chỉ chạy khi chồng thẻ đang trong tầm nhìn và không có gì khác giữ focus.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.repeat || !isSeen.current) return;
    const isFree = document.activeElement === document.body || document.activeElement === null;
    const isInside = root.current?.contains(document.activeElement) ?? false;
    if (event.key === " " && isFree && top?.type === "question" && flipped !== top.key) {
      event.preventDefault();
      flip();
    } else if ((event.key === "1" || event.key === "2") && (isFree || isInside)) grade(event.key === "2");
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const shown = ordered.filter((item) => item.key !== leaving?.item.key).slice(0, SHOWN);
  const cards = leaving ? [...shown, leaving.item] : shown;
  return (
    <div ref={root} role="group" aria-label={text.stack} className="mh-deck">
      {/* Thứ tự DOM cố định theo khoá để thẻ đang bay không bị dựng lại; trên dưới do data-pos quyết. */}
      {[...cards]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((item) => {
          const isLeaving = item.key === leaving?.item.key;
          const shared = { locale, areas, position: isLeaving ? -1 : shown.indexOf(item), way: isLeaving ? leaving?.way : undefined };
          return item.type === "question" ? (
            <QuestionFace key={item.key} {...shared} item={item} isFlipped={isLeaving || flipped === item.key} onFlip={flip} onGrade={grade} />
          ) : (
            <LinkFace key={item.key} {...shared} item={item} onSwap={items.length > 1 ? () => setSentBack((keys) => [...keys.filter((key) => key !== item.key), item.key]) : undefined} />
          );
        })}
    </div>
  );
}

type FaceProps = { locale: Locale; areas: TopicArea[]; position: number; way?: "known" | "forgot" };

function QuestionFace({ locale, areas, position, way, item, isFlipped, onFlip, onGrade }: FaceProps & { item: Extract<DeckItem, { type: "question" }>; isFlipped: boolean; onFlip: () => void; onGrade: (remembered: boolean) => void }) {
  const strings = todayCardStrings(locale);
  const text = strings.deck;
  const { card } = item;
  const area = areaOfTopic(areas, card.topic);
  const look = areaLook(area?.id);
  const topic = area?.topics.find((entry) => entry.id === card.topic)?.title ?? area?.title;
  const answer = useCardAnswer(locale, card, isFlipped);
  const isTop = position === 0;
  // Câu miễn phí: tải trước khi con trỏ hay focus tới thẻ. Câu chuyên sâu tính vào hạn mức ngày nên chỉ tải khi lật thật.
  const warm = () => {
    if (isTop && card.access === "free") void loadAnswers(locale, card.topic);
  };
  return (
    <article className="mh-card" data-nb-book={look.cover} data-pos={position} data-way={way} data-flipped={isFlipped || undefined} inert={!isTop} onPointerEnter={warm} onFocus={warm}>
      <div className="mh-flip">
        <div className="mh-face mh-front" inert={isFlipped}>
          <TopicArt art={look.art} className="mh-art" />
          <p className="mh-where">
            <span className="mh-topic">{topic}</span>
            <span>{strings.levels[card.level]}</span>
          </p>
          <h2 className="mh-question">{keepFlags(card.title)}</h2>
          <p className="mh-reason">{item.reason === "plan" && item.day ? strings.planQuestion(item.day) : text.reason[item.reason]}</p>
          <button type="button" data-focus="front" className="mh-action" onClick={onFlip}>
            {text.flip}
            <kbd className="mh-kbd">Space</kbd>
          </button>
        </div>
        <div className="mh-face mh-back" inert={!isFlipped}>
          <p className="mh-back-title">{keepFlags(card.title)}</p>
          <div className="mh-answer" aria-live="polite">
            {isFlipped && <AnswerPoints locale={locale} answer={answer} isPro={card.access === "pro"} />}
          </div>
          <div className="mh-grade">
            <Button type="button" variant="outline" size="lg" data-focus="back" className="mh-forgot press" onClick={() => onGrade(false)}>
              <RotateCcw />
              {text.forgot}
              <kbd className="mh-kbd">1</kbd>
            </Button>
            <Button type="button" size="lg" className="mh-known press" onClick={() => onGrade(true)}>
              <Check />
              {text.known}
              <kbd className="mh-kbd">2</kbd>
            </Button>
            <Link href={card.href} prefetch={false} className="mh-full">
              {text.full}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

function AnswerPoints({ locale, answer, isPro }: { locale: Locale; answer: ProAnswerResult | undefined; isPro: boolean }) {
  const text = todayCardStrings(locale).deck;
  if (answer === undefined)
    return (
      <div role="status" aria-label={text.loading} className="grid gap-5 pt-2">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  if (answer === null || typeof answer === "string") return <p className="text-lead text-foreground">{answer === "limit" ? text.limit : text.failed}</p>;
  const short = splitShortAnswer(answer.short);
  const body = short ? (
    <ol className="mh-points" aria-label={text.points}>
      {short.points.map((point, index) => (
        <li key={index}>
          <span className="mh-number" aria-hidden="true">
            {index + 1}
          </span>
          <span className="key-point min-w-0 wrap-anywhere" dangerouslySetInnerHTML={{ __html: point }} />
        </li>
      ))}
    </ol>
  ) : (
    <div className="prose answer-prose max-w-none" dangerouslySetInnerHTML={{ __html: answer.short }} />
  );
  return isPro ? <ProtectedAnswer locale={locale}>{body}</ProtectedAnswer> : body;
}

function LinkFace({ locale, position, way, item, onSwap }: FaceProps & { item: Extract<DeckItem, { type: "link" }>; onSwap?: () => void }) {
  const text = todayCardStrings(locale).deck;
  const { task } = item;
  const copy = taskCopy(locale, task);
  const href = task.kind === "review" ? localePath(locale, "/interview/review/") : task.kind === "roadmap" ? localePath(locale, "/roadmap/") : task.href;
  const look = task.kind === "continue" || task.kind === "start" ? sourceLook(task.source) : task.kind === "roadmap" ? sourceLook("post") : areaLook();
  return (
    <article className="mh-card" data-nb-book={look.cover} data-pos={position} data-way={way} inert={position !== 0}>
      <div className="mh-face mh-front">
        <TopicArt art={look.art} className="mh-art" />
        <h2 className="mh-question">{copy.title}</h2>
        <p className="mh-reason">{copy.note}</p>
        <div className="mh-actions">
          <Link href={href} prefetch={false} data-focus="front" className="mh-action">
            {copy.action}
            <ArrowRight className="size-5" aria-hidden="true" />
          </Link>
          {onSwap && (
            <button type="button" className="mh-swap" onClick={onSwap}>
              <RefreshCw className="size-4" aria-hidden="true" />
              {text.swap}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
