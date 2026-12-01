"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { questionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { slugify } from "@/lib/slug";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { isLearned, type QuestionLevel } from "./deck";

// Một thẻ là một nhóm (groups.ts); keywords: tên các chủ đề con, để gõ "Kafka" vẫn ra nhóm Hệ thống phân tán.
// parts: tên các chủ đề con, hiện ngay trên thẻ để người mới nhận ra bên trong có gì mà không phải bấm vào.
export type GridTopic = { id: string; title: string; description: string; parts: string[]; keywords?: string; href: string; questionCount: number; levels: Record<QuestionLevel, number>; slugs: string[] };
type Labels = { search: string; clear: string; results: string; questions: string; details: string; noTopic: string; matching: string; learned: string; levels: Record<QuestionLevel, string> };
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

// Trang Phỏng vấn: ô tìm (lọc nhóm, gõ từ hai ký tự thì tìm cả câu hỏi) và lưới bảy thẻ nhóm.
// Thẻ: icon, số câu, tên, các chủ đề con, số câu theo cấp độ, thanh "đã học" (khi đã học ít nhất một câu), Xem chi tiết.
type GridProps = { locale: Locale; topics: GridTopic[]; icons: Record<string, ReactNode>; labels: Labels; title: string };

// Ô tìm ghi ?q= sau khi ngừng gõ (lib/use-search-field.ts): link chia sẻ được, Back về lúc chưa tìm.
export function TopicGrid(props: GridProps) {
  const [params, setParams] = useUrlParams();
  const query = params.get("q") ?? "";
  const search = useSearchField(query, (q, mode) => setParams({ q }, mode));
  return <TopicGridView {...props} query={query} search={search.inputProps} />;
}

// Khung tĩnh (Suspense của useSearchParams) và màn thật dùng chung phần này.
export function TopicGridView({ locale, topics, icons, labels, title, query = "", search }: GridProps & { query?: string; search?: ReturnType<typeof useSearchField>["inputProps"] }) {
  const store = useProgress();
  const isHydrated = useHydrated();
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

  const visibleTopics = useMemo(() => (needle ? topics.filter((topic) => slugify(`${topic.title} ${topic.description} ${topic.keywords ?? ""}`).includes(needle)) : topics), [topics, needle]);
  const questionHits = useMemo(() => (wantsQuestions && index ? index.filter((entry) => slugify(entry.title).includes(needle)).slice(0, 8) : []), [wantsQuestions, index, needle]);
  const isSearchingQuestions = wantsQuestions && !index;

  return (
    <>
      <section id="topics" className="mt-10 scroll-mt-20">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-subhead font-bold text-foreground">{title}</h2>
          <SearchInput {...(search ?? { value: "", onValueChange: () => {}, onClear: () => {}, readOnly: true })} placeholder={labels.search} aria-label={labels.search} clearLabel={labels.clear} className="sm:w-80" inputClassName="bg-card pl-10" />
        </div>
        {/* Số kết quả cho trình đọc màn hình; mắt thường thấy lưới đổi ngay bên dưới. */}
        <p className="sr-only" aria-live="polite">
          {needle ? labels.results.replace("{topics}", String(visibleTopics.length)).replace("{questions}", String(questionHits.length)) : ""}
        </p>
      </section>

      <div className="mt-5">
        {questionHits.length > 0 && (
          <section aria-label={labels.matching} className="mb-8">
            <h2 className="text-label text-muted-foreground">{labels.matching}</h2>
            <ul className="mt-2 border-y border-border">
              {questionHits.map((hit) => (
                <li key={hit.href} className="border-b border-border last:border-b-0">
                  <Link href={hit.href} prefetch={false} className="group flex items-center justify-between gap-4 px-1 py-3 text-ui font-medium text-foreground hover:bg-item-hover sm:px-3">
                    <span className="min-w-0 group-hover:text-primary">{hit.title}</span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {isSearchingQuestions && visibleTopics.length === 0 && (
          <div className="mb-8 flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        )}
        {!isSearchingQuestions && visibleTopics.length === 0 && questionHits.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <p className="text-ui text-muted-foreground">{labels.noTopic}</p>
            {search && (
              <Button variant="outline" onClick={search.onClear}>
                {labels.clear}
              </Button>
            )}
          </div>
        )}

        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTopics.map((topic) => {
            const learned = isHydrated ? topic.slugs.filter((slug) => isLearned(store.cards, questionCardId(slug))).length : 0;
            return (
              <li key={topic.id} className="min-w-0">
                <Link href={topic.href} className="group flex h-full flex-col border border-border bg-card p-5 transition-colors hover:border-primary/50">
                  <div className="flex items-start justify-between gap-4">
                    {icons[topic.id]}
                    <span className="text-right">
                      <span className="block text-stat text-primary tabular-nums">{topic.questionCount}</span>
                      <span className="block text-caption text-muted-foreground">{labels.questions}</span>
                    </span>
                  </div>
                  <h3 className="mt-4 text-item text-foreground group-hover:text-primary">{topic.title}</h3>
                  <p className="sr-only">{topic.description}</p>
                  <ul className="mt-2.5 flex flex-wrap gap-x-1.5 gap-y-1 text-desc text-muted-foreground">
                    {topic.parts.map((part, index) => (
                      <li key={part}>
                        {part}
                        {index < topic.parts.length - 1 && <span aria-hidden="true"> ·</span>}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {LEVELS.filter((level) => topic.levels[level] > 0).map((level) => (
                      <span key={level} title={`${labels.levels[level]}: ${topic.levels[level]} ${labels.questions}`} className="inline-flex h-6 items-center gap-1.5 border border-border px-2 text-tag text-foreground">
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
                      <span className="text-meta text-muted-foreground tabular-nums">
                        {learned}/{topic.questionCount}
                      </span>
                    </div>
                  )}
                  <div className={cn("mt-auto pt-4")}>
                    <div className="flex items-center justify-between border-t border-border pt-3 text-ui font-semibold text-primary">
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
