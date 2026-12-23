"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { questionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { slugify } from "@/lib/slug";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { isLearned, type QuestionLevel } from "./deck";
import { artOfGroup, coverOfGroup } from "./group-cover";
import { levelSplit } from "./group-visual";
import { TopicTile } from "./topic-tile";
import "./hub.css";

// Một thẻ là một nhóm (groups.ts); keywords: tên các chủ đề con (và bộ câu), để gõ "Kafka" vẫn ra nhóm Hệ thống phân tán,
// dù tên chủ đề con không còn in trên thẻ (06/12/2026, phương án A: bìa màu chặng + mô tả 2 dòng + một thanh cấp độ).
export type GridTopic = { id: string; title: string; description: string; keywords?: string; href: string; questionCount: number; levels: Record<QuestionLevel, number>; slugs: string[] };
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
// Ô nền nhạt màu bìa (23/12/2026): mỗi nhóm một màu và một hình, tên, mô tả hai dòng, số câu thật lớn, thanh cấp độ; dòng "đã học" giữ chỗ sẵn.
type GridProps = { locale: Locale; topics: GridTopic[]; labels: Labels; title: string };

// Ô tìm ghi ?q= sau khi ngừng gõ (lib/use-search-field.ts): link chia sẻ được, Back về lúc chưa tìm.
export function TopicGrid(props: GridProps) {
  const [params, setParams] = useUrlParams();
  const query = params.get("q") ?? "";
  const search = useSearchField(query, (q, mode) => setParams({ q }, mode));
  return <TopicGridView {...props} query={query} search={search.inputProps} />;
}

// Khung tĩnh (Suspense của useSearchParams) và màn thật dùng chung phần này.
export function TopicGridView({ locale, topics, labels, title, query = "", search }: GridProps & { query?: string; search?: ReturnType<typeof useSearchField>["inputProps"] }) {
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
          <h2 className="text-title-sm font-semibold text-foreground">{title}</h2>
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

        <ul className="hub-tiles">
          {visibleTopics.map((topic) => {
            const learned = isHydrated ? topic.slugs.filter((slug) => isLearned(store.cards, questionCardId(slug))).length : 0;
            const split = levelSplit(topic.levels);
            return (
              <li key={topic.id} className="min-w-0">
                <TopicTile href={topic.href} cover={coverOfGroup(topic.id)} art={artOfGroup(topic.id)} title={topic.title} className="hub-tile">
                  <span className="hub-desc">{topic.description}</span>
                  <span className="tt-count">
                    <span className="tt-number">{topic.questionCount}</span>
                    <span className="tt-unit">{labels.questions}</span>
                  </span>
                  <span className="hub-learned">{learned > 0 && `${labels.learned} ${learned}/${topic.questionCount}`}</span>
                  <span className="hub-levels" aria-hidden="true">
                    {split.map((item) => (
                      <span key={item.level} style={{ width: `${item.percent}%` }} />
                    ))}
                  </span>
                  <span className="hub-level-names">
                    {split.map((item) => (
                      <span key={item.level}>
                        {labels.levels[item.level]} {item.count}
                      </span>
                    ))}
                  </span>
                </TopicTile>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
