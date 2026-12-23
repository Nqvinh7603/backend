"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import type { QuestionCard } from "@/features/interview/deck";
import { TopicArt } from "@/features/interview/topic-art";
import { isQuestionCardId, QUESTION_ID_PREFIX } from "@/features/progress/question-ids";
import type { Store } from "@/features/progress/schema";
import { localePath, type Locale } from "@/lib/i18n";
import { countLearned, slugCode } from "../coverage";
import { todayCardStrings } from "../today-strings";
import { areaLook, type TopicArea } from "./areas";
import { keepFlags, nextInTopics, type Reader } from "./deck";

// Vạch tiến độ trong ô, đúng tỉ lệ đã học; phần vừa bắt đầu vẫn thấy một đoạn ngắn.
export const levelOf = (count: number, total: number) => (count > 0 ? Math.max(0.05, Math.min(1, count / total)) : 0);

type Props = { locale: Locale; areas: TopicArea[]; store: Store; isReady: boolean; cards: readonly QuestionCard[] | null; reader: Reader; suggested?: string };

// "Hệ thống của bạn": tám nhóm chủ đề là lưới đều, mỗi ô nền nhạt theo màu công nghệ của nó; phần đã học có thêm vạch tiến độ.
// Khung và cỡ cố định trong CSS nên số về muộn không đẩy gì.
export function MemberSystem({ locale, areas, store, isReady, cards, reader, suggested }: Props) {
  const strings = todayCardStrings(locale);
  const text = strings.system;
  const learned = useMemo(() => new Set(Object.keys(store.cards ?? {}).filter(isQuestionCardId).map((id) => slugCode(id.slice(QUESTION_ID_PREFIX.length)))), [store.cards]);
  const parts = areas.map((area) => ({
    area,
    count: isReady ? countLearned(area.packed, learned) : 0,
    next: cards && isReady ? nextInTopics(cards, area.topics.map((topic) => topic.id), store, reader) : undefined,
  }));
  const sum = parts.reduce((all, part) => all + part.count, 0);
  const total = areas.reduce((all, area) => all + area.total, 0);

  return (
    <section aria-labelledby="member-system">
      <div className="mh-system-head">
        <div>
          <h2 id="member-system" className="text-heading text-foreground">
            {text.title}
          </h2>
          <p className="text-lead text-muted-foreground tabular-nums">{isReady && sum === 0 ? text.empty : text.total(sum, total)}</p>
        </div>
        <Link href={localePath(locale, "/interview/")} className="group inline-flex min-h-11 items-center gap-1.5 text-ui font-semibold text-primary">
          {strings.areasAll}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
      <div className="mh-map">
        <ul className="contents">
          {parts.map(({ area, count, next }) => {
            const look = areaLook(area.id);
            return (
              <li key={area.id} className="mh-part" data-area={area.id} data-nb-book={look.cover} data-started={count > 0 || undefined}>
                <div className="mh-box">
                  <TopicArt art={look.art} className="mh-part-art" />
                  <Link href={area.href} prefetch={false} className="mh-part-link" aria-label={text.part(area.title, count, area.total)}>
                    <span className="mh-part-title">{area.title}</span>
                    <span className="mh-part-count">
                      <span key={count} className="mh-part-number">
                        {count}
                      </span>
                      <span className="mh-part-total">{text.unit(area.total)}</span>
                    </span>
                    <span className="mh-level" aria-hidden="true">
                      <span style={{ transform: `scaleX(${levelOf(count, area.total)})` }} />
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
