"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { questionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { slugify } from "@/lib/slug";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { useSearchField } from "@/lib/use-search-field";
import { isLearned, type QuestionLevel } from "./deck";
import { levelSplit, wideCards } from "./group-visual";

// Một thẻ là một nhóm (groups.ts); keywords: tên các chủ đề con (và bộ câu), để gõ "Kafka" vẫn ra nhóm Hệ thống phân tán,
// dù tên chủ đề con không còn in trên thẻ (06/12/2026, phương án A: bìa màu chặng + mô tả 2 dòng + một thanh cấp độ).
export type GridTopic = { id: string; title: string; description: string; keywords?: string; href: string; questionCount: number; levels: Record<QuestionLevel, number>; slugs: string[]; color?: string; topicLabel?: string };
type Labels = { search: string; clear: string; results: string; questions: string; noTopic: string; matching: string; learned: string; levels: Record<QuestionLevel, string> };
type IndexEntry = { title: string; href: string };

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
// Thẻ gọn (14/12/2026): ô icon màu chặng (GroupChip, vẽ trên server), tên + số câu, mô tả 2 dòng, thanh cấp độ màu chặng,
// dòng "đã học" giữ chỗ sẵn.
type GridProps = { locale: Locale; topics: GridTopic[]; covers: Record<string, ReactNode>; labels: Labels; title: string };

// Ô tìm ghi ?q= sau khi ngừng gõ (lib/use-search-field.ts): link chia sẻ được, Back về lúc chưa tìm.
export function TopicGrid(props: GridProps) {
  const [params, setParams] = useUrlParams();
  const query = params.get("q") ?? "";
  const search = useSearchField(query, (q, mode) => setParams({ q }, mode));
  return <TopicGridView {...props} query={query} search={search.inputProps} />;
}

// Khung tĩnh (Suspense của useSearchParams) và màn thật dùng chung phần này.
export function TopicGridView({ locale, topics, covers, labels, title, query = "", search }: GridProps & { query?: string; search?: ReturnType<typeof useSearchField>["inputProps"] }) {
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
  // Không để thẻ lẻ một mình ở hàng cuối (2 cột từ sm, 3 cột từ lg): vài thẻ chiếm 2 cột (group-visual.ts wideCards).
  const wideOnTwo = new Set(wideCards(visibleTopics.length, 2));
  const wideOnThree = new Set(wideCards(visibleTopics.length, 3));

  return (
    <>
      <section id="topics" className="mt-8 scroll-mt-20">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-subhead font-bold text-foreground">{title}</h2>
          <SearchInput {...(search ?? { value: "", onValueChange: () => {}, onClear: () => {}, readOnly: true })} placeholder={labels.search} aria-label={labels.search} clearLabel={labels.clear} className="sm:w-80" inputClassName="h-11 bg-card pl-10" />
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

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTopics.map((topic, position) => {
            const learned = isHydrated ? topic.slugs.filter((slug) => isLearned(store.cards, questionCardId(slug))).length : 0;
            return (
              <li key={topic.id} className={cn("min-w-0", wideOnTwo.has(position) && "sm:col-span-2", wideOnThree.has(position) ? "lg:col-span-2" : "lg:col-span-1")}>
                <Link href={topic.href} style={{ "--tone": topic.color ?? "var(--primary)" } as CSSProperties} className="tone kind-card lift group flex h-full flex-col border border-border bg-card p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {covers[topic.id]}
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-item text-foreground group-hover:text-(--kind)">{topic.title}</h3>
                      <p className="text-meta text-muted-foreground tabular-nums">
                        {topic.questionCount} {labels.questions}
                        {topic.topicLabel ? ` · ${topic.topicLabel}` : ""}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-desc text-muted-foreground">{topic.description}</p>
                  <div className="mt-auto pt-4">
                    <LevelBar levels={topic.levels} labels={labels.levels} />
                    {/* Dòng "đã học" luôn giữ chỗ: tiến độ đọc từ máy sau khi hydrate, thẻ không cao thêm. */}
                    <div className="mt-3 flex h-4 items-center gap-3" aria-label={learned > 0 ? `${labels.learned} ${learned}/${topic.questionCount}` : undefined}>
                      {learned > 0 && (
                        <>
                          <div className="h-1 flex-1 bg-muted" aria-hidden="true">
                            <div className="h-full bg-success" style={{ width: `${(learned / topic.questionCount) * 100}%` }} />
                          </div>
                          <span className="text-meta text-muted-foreground tabular-nums">
                            {labels.learned} {learned}/{topic.questionCount}
                          </span>
                        </>
                      )}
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

// Ba bậc của màu nhấn thẻ (--kind): nhạt → đậm theo Junior → Senior.
const LEVEL_TONES: Record<QuestionLevel, string> = { junior: "bg-[color-mix(in_srgb,var(--kind)_35%,transparent)]", mid: "bg-[color-mix(in_srgb,var(--kind)_65%,transparent)]", senior: "bg-(--kind)" };

// Một thanh cấp độ: ba đoạn theo tỉ lệ câu Junior / Mid / Senior (đậm dần), số câu từng cấp ngay dưới.
function LevelBar({ levels, labels }: { levels: Record<QuestionLevel, number>; labels: Record<QuestionLevel, string> }) {
  const split = levelSplit(levels);
  return (
    <div>
      <div className="flex h-1.5 w-full gap-px" aria-hidden="true">
        {split.map((item) => (
          <span key={item.level} className={LEVEL_TONES[item.level]} style={{ width: `${item.percent}%` }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-meta text-muted-foreground tabular-nums">
        {split.map((item) => (
          <span key={item.level}>
            {labels[item.level]} {item.count}
          </span>
        ))}
      </div>
    </div>
  );
}
