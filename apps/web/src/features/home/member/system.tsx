"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import type { QuestionCard } from "@/features/interview/deck";
import { isQuestionCardId, QUESTION_ID_PREFIX } from "@/features/progress/question-ids";
import type { Store } from "@/features/progress/schema";
import { localePath, type Locale } from "@/lib/i18n";
import { countLearned, slugCode } from "../coverage";
import { todayCardStrings } from "../today-strings";
import { areaLook, type TopicArea } from "./areas";
import { keepFlags, nextInTopics, type Reader } from "./deck";
import { startFlow } from "./flow";
import { PartDrawing } from "./part-art";

// Mực màu dâng đúng tỉ lệ đã học; phần vừa bắt đầu vẫn thấy một vạch mỏng.
export const levelOf = (count: number, total: number) => (count > 0 ? Math.max(0.05, Math.min(1, count / total)) : 0);

type Props = { locale: Locale; areas: TopicArea[]; store: Store; isReady: boolean; cards: readonly QuestionCard[] | null; reader: Reader; suggested?: string };

// "Hệ thống của bạn": tám nhóm chủ đề là tám phần nối vào một trục. Phần chưa học là nét đứt trên nền nhạt; học câu đầu tiên thì thành mảng
// màu đặc và đầy dần từ dưới lên; gói tin chỉ chạy giữa các phần đã bắt đầu. Khung và cỡ cố định trong CSS nên số về muộn không đẩy gì.
export function MemberSystem({ locale, areas, store, isReady, cards, reader, suggested }: Props) {
  const strings = todayCardStrings(locale);
  const text = strings.system;
  const map = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const learned = useMemo(() => new Set(Object.keys(store.cards ?? {}).filter(isQuestionCardId).map((id) => slugCode(id.slice(QUESTION_ID_PREFIX.length)))), [store.cards]);
  const parts = areas.map((area) => ({
    area,
    count: isReady ? countLearned(area.packed, learned) : 0,
    next: cards && isReady ? nextInTopics(cards, area.topics.map((topic) => topic.id), store, reader) : undefined,
  }));
  const sum = parts.reduce((all, part) => all + part.count, 0);
  const total = areas.reduce((all, area) => all + area.total, 0);
  const started = parts.filter((part) => part.count > 0).map((part) => part.area.id).join();

  useEffect(() => startFlow(canvas.current!, map.current!), [started]);

  return (
    <section aria-labelledby="member-system">
      <div className="mh-system-head">
        <div>
          <h2 id="member-system" className="text-title-sm text-foreground sm:text-title">
            {text.title}
          </h2>
          <p className="mt-1 text-lead text-muted-foreground tabular-nums">{isReady && sum === 0 ? text.empty : text.total(sum, total)}</p>
        </div>
        <Link href={localePath(locale, "/interview/")} className="group inline-flex min-h-11 items-center gap-1.5 text-ui font-semibold text-primary">
          {strings.areasAll}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
      <div ref={map} className="mh-map">
        <span className="mh-bus" aria-hidden="true" />
        <canvas ref={canvas} className="mh-flow" aria-hidden="true" />
        <ul className="contents">
          {parts.map(({ area, count, next }) => {
            const look = areaLook(area.id);
            return (
              <li key={area.id} className="mh-part" data-area={area.id} data-nb-book={look.cover} data-started={count > 0 || undefined}>
                <div className="mh-box">
                  <span className="mh-level" style={{ transform: `translateY(${(1 - levelOf(count, area.total)) * 100}%)` }} aria-hidden="true" />
                  <PartDrawing art={look.art} className="mh-part-art" />
                  <Link href={area.href} prefetch={false} className="mh-part-link" aria-label={text.part(area.title, count, area.total)}>
                    <span className="mh-part-title">{area.title}</span>
                    <span className="mh-part-count">
                      <span key={count} className="mh-part-number">
                        {count}
                      </span>
                      <span className="mh-part-total">{text.unit(area.total)}</span>
                    </span>
                  </Link>
                  {isReady && sum === 0 && suggested === area.id && (
                    <span className="mh-start" aria-hidden="true">
                      {text.start}
                      <ArrowRight className="size-4" />
                    </span>
                  )}
                  {next && (
                    <Link href={next.href} prefetch={false} className="mh-next">
                      <span className="mh-next-label">{text.next}</span>
                      <span className="mh-next-title">{keepFlags(next.title)}</span>
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
