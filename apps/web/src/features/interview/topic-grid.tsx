"use client";

import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { questionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { isLearned, type QuestionLevel } from "./deck";

export type GridTopic = { id: string; title: string; description: string; href: string; questionCount: number; levels: Record<QuestionLevel, number>; slugs: string[] };
type Labels = { search: string; questions: string; details: string; noTopic: string; matching: string; learned: string; levels: Record<QuestionLevel, string> };
type IndexEntry = { title: string; href: string };

const LEVELS: QuestionLevel[] = ["junior", "mid", "senior"];

// Chỉ mục câu hỏi công khai (tiêu đề + URL), chỉ tải khi người dùng gõ tìm lần đầu.
let questionIndex: Promise<IndexEntry[]> | null = null;
function loadQuestionIndex(locale: Locale) {
  questionIndex ??= fetch(localePath(locale, "/search/questions/"))
    .then((response) => (response.ok ? (response.json() as Promise<IndexEntry[]>) : []))
    .catch(() => {
      questionIndex = null;
      return [];
    });
  return questionIndex;
}

// Trang Phỏng vấn: ô tìm (lọc chủ đề, gõ từ hai ký tự thì tìm cả câu hỏi) và lưới thẻ chủ đề.
// Thẻ: icon, số câu, tên, mô tả hai dòng, số câu theo cấp độ, thanh "đã học" (khi đã học ít nhất một câu), Xem chi tiết.
export function TopicGrid({ locale, topics, icons, labels, hero }: { locale: Locale; topics: GridTopic[]; icons: Record<string, ReactNode>; labels: Labels; hero: ReactNode }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<IndexEntry[] | null>(null);
  const needle = slugify(query);
  const wantsQuestions = needle.length >= 2;

  useEffect(() => {
    if (!wantsQuestions || index) return;
    let isActive = true;
    void loadQuestionIndex(locale).then((entries) => {
      if (isActive) setIndex(entries);
    });
    return () => {
      isActive = false;
    };
  }, [wantsQuestions, index, locale]);

  const visibleTopics = useMemo(() => (needle ? topics.filter((topic) => slugify(`${topic.title} ${topic.description}`).includes(needle)) : topics), [topics, needle]);
  const questionHits = wantsQuestions && index ? index.filter((entry) => slugify(entry.title).includes(needle)).slice(0, 8) : [];

  return (
    <>
      <section className="border-b border-border pt-10 pb-10 text-center sm:pt-12">
        {hero}
        <div className="relative mx-auto mt-6 max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={labels.search} aria-label={labels.search} className="h-12 bg-card pl-10 text-[15px]" />
        </div>
      </section>

      <div className="mt-8">
        {questionHits.length > 0 && (
          <section aria-label={labels.matching} className="mb-8">
            <h2 className="text-[13px] font-semibold text-muted-foreground">{labels.matching}</h2>
            <ul className="mt-2 border-y border-border">
              {questionHits.map((hit) => (
                <li key={hit.href} className="border-b border-border last:border-b-0">
                  <Link href={hit.href} className="group flex items-center justify-between gap-4 px-1 py-3 text-[15px] text-foreground hover:bg-item-hover sm:px-3">
                    <span className="min-w-0 group-hover:text-primary">{hit.title}</span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {visibleTopics.length === 0 && questionHits.length === 0 && <p className="py-10 text-center text-[15px] text-muted-foreground">{labels.noTopic}</p>}

        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTopics.map((topic) => {
            const learned = isHydrated ? topic.slugs.filter((slug) => isLearned(store.cards, questionCardId(slug))).length : 0;
            return (
              <li key={topic.id} className="min-w-0">
                <Link href={topic.href} className="group flex h-full flex-col border border-border bg-card p-5 transition-colors hover:border-primary/50">
                  <div className="flex items-start justify-between gap-4">
                    {icons[topic.id]}
                    <span className="text-right">
                      <span className="block text-[28px] leading-8 font-bold text-primary tabular-nums">{topic.questionCount}</span>
                      <span className="block text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">{labels.questions}</span>
                    </span>
                  </div>
                  <h3 className="mt-4 text-[18px] leading-7 font-bold text-foreground group-hover:text-primary">{topic.title}</h3>
                  <p className="mt-1 line-clamp-2 min-h-11 text-[14px] leading-[22px] text-muted-foreground">{topic.description}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {LEVELS.filter((level) => topic.levels[level] > 0).map((level) => (
                      <span key={level} title={`${labels.levels[level]}: ${topic.levels[level]} ${labels.questions}`} className="inline-flex h-6 items-center gap-1.5 border border-border px-2 text-[12px] font-medium text-foreground/80">
                        {labels.levels[level]}
                        <span className="text-muted-foreground tabular-nums">{topic.levels[level]}</span>
                      </span>
                    ))}
                  </div>
                  {learned > 0 && (
                    <div className="mt-4 flex items-center gap-3" aria-label={`${labels.learned} ${learned}/${topic.questionCount}`}>
                      <div className="h-1 flex-1 bg-border" aria-hidden="true">
                        <div className="h-full bg-primary" style={{ width: `${(learned / topic.questionCount) * 100}%` }} />
                      </div>
                      <span className="text-[12px] text-muted-foreground tabular-nums">
                        {learned}/{topic.questionCount}
                      </span>
                    </div>
                  )}
                  <div className={cn("mt-auto pt-4")}>
                    <div className="flex items-center justify-between border-t border-border pt-3 text-[14px] font-semibold text-primary">
                      {labels.details}
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
