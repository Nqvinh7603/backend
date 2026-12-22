"use client";

import Link from "next/link";
import { useMemo } from "react";
import { isQuestionCardId, QUESTION_ID_PREFIX } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { SystemLocator } from "@/features/system-map/locator";
import { partsOfTopics } from "@/features/system-map/topology";
import { localePath, type Locale } from "@/lib/i18n";
import { countLearned, slugCode } from "./coverage";
import { SectionHead } from "./home-sections";
import { todayCardStrings } from "./today-strings";

export type TopicArea = { id: string; title: string; href: string; topics: { id: string; title: string }[]; total: number; packed: string };

// Tám nhóm chủ đề, mỗi nhóm một ô: chỗ của nhóm trên hệ thống, số câu đã học trên tổng và một thanh. Chiều cao cố định nên số về
// muộn không đẩy gì.
export function MemberTopics({ locale, areas }: { locale: Locale; areas: TopicArea[] }) {
  const text = todayCardStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const learned = useMemo(() => new Set(Object.keys(store.cards ?? {}).filter(isQuestionCardId).map((id) => slugCode(id.slice(QUESTION_ID_PREFIX.length)))), [store.cards]);
  return (
    <section className="mt-12" aria-labelledby="member-topics">
      <SectionHead id="member-topics" title={text.areas} link={{ href: localePath(locale, "/interview/"), label: text.areasAll }} />
      <ul className="mt-4 grid grid-cols-1 border-t border-l border-border bg-card sm:grid-cols-2 min-[75rem]:grid-cols-4">
        {areas.map((area) => {
          const count = isHydrated ? countLearned(area.packed, learned) : 0;
          return (
            <li key={area.id} className="min-w-0 border-r border-b border-border">
              <Link href={area.href} prefetch={false} className="group flex h-full flex-col gap-3 p-4 transition-colors hover:bg-item-hover sm:p-5">
                <span className="flex items-start justify-between gap-4">
                  <span className="min-w-0 text-item text-foreground group-hover:text-primary">{area.title}</span>
                  <SystemLocator parts={partsOfTopics(area.topics.map((topic) => topic.id))} />
                </span>
                <span className="mt-auto flex items-center gap-3">
                  <span className="h-1 min-w-0 flex-1 overflow-hidden bg-border" aria-hidden="true">
                    <span className="block h-full origin-left bg-primary transition-transform duration-300" style={{ transform: `scaleX(${area.total ? count / area.total : 0})` }} />
                  </span>
                  <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{text.learnedOf(count, area.total)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
