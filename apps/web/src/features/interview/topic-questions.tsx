"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { Segmented } from "./card-parts";
import { isLearned, type QuestionLevel } from "./deck";

export type TopicQuestion = { id: string; slug: string; title: string; level: QuestionLevel; tags: string[]; href: string; topic: string; subtopic: string };
// Một khối = một chủ đề: các bộ câu (chủ đề con) theo thứ tự trong _index.md. Ở trang nhóm "Tất cả" mỗi chủ đề một khối
// có tiêu đề + link mở chủ đề; ở trang chủ đề chỉ một khối, không tiêu đề.
export type TopicBlock = { topic: string; heading?: { title: string; href: string }; subtopics: { id: string; title: string; description: string }[] };
const FILTERS = ["all", "junior", "mid", "senior", "new"] as const;
type Filter = (typeof FILTERS)[number];
type Labels = { filter: string; all: string; fresh: string; empty: string; learned: string; openTopic: string; levels: Record<QuestionLevel, string> };
type Props = { items: TopicQuestion[]; blocks: TopicBlock[]; labels: Labels };

// Danh sách câu của một chủ đề hay một nhóm: thanh lọc (cấp độ / chưa học) + tiến độ, rồi câu gom theo bộ câu.
// Mỗi bộ: số thứ tự, tên, mô tả một dòng, "đã học n/m", dưới là dòng kẻ từng câu (số thứ tự liên tục cả trang).
// Vùng nội dung từ 72rem (container query: màn 1440 sidebar thu gọn, từ 1600 cả khi mở) các bộ xếp hai cột theo cột báo,
// để màn rộng không còn hai dải trắng hai bên. Bộ lọc trong URL (?level=…): mở câu rồi Back về đúng danh sách đã lọc.
export function TopicQuestions(props: Props) {
  const [params, setParams] = useUrlParams();
  const filter = readEnum<Filter>(params, "level", FILTERS, "all");
  return <TopicQuestionsView {...props} filter={filter} onFilter={(value) => setParams({ level: value }, "push", { level: "all" })} />;
}

export function TopicQuestionsView({ items, blocks, labels, filter = "all", onFilter }: Props & { filter?: Filter; onFilter?: (value: Filter) => void }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const setFilter = onFilter ?? (() => {});
  const isDone = (item: TopicQuestion) => isHydrated && isLearned(store.cards, item.id);
  const learnedCount = items.filter(isDone).length;
  const levels = (["junior", "mid", "senior"] as const).filter((level) => items.some((item) => item.level === level));
  const rows = items.map((item, index) => ({ item, number: index + 1, isDone: isDone(item) }));
  const matches = (row: (typeof rows)[number]) => filter === "all" || (filter === "new" ? !row.isDone : row.item.level === filter);

  const rendered = blocks
    .map((block) => {
      const inTopic = rows.filter((row) => row.item.topic === block.topic);
      // Câu ghi subtopic không khai báo trong _index.md (test nội dung chặn, đây chỉ là lưới an toàn) vào một bộ "khác" cuối khối.
      const known = new Set(block.subtopics.map((sub) => sub.id));
      const stray = inTopic.filter((row) => !known.has(row.item.subtopic));
      const sections = [...block.subtopics.map((sub) => ({ ...sub, all: inTopic.filter((row) => row.item.subtopic === sub.id) })), ...(stray.length ? [{ id: "_other", title: "…", description: "", all: stray }] : [])]
        .map((section) => ({ ...section, visible: section.all.filter(matches) }))
        .filter((section) => section.visible.length > 0);
      return { block, sections };
    })
    .filter((entry) => entry.sections.length > 0);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Segmented
          label={labels.filter}
          value={filter}
          onChange={setFilter}
          options={[{ value: "all", label: labels.all }, ...levels.map((level) => ({ value: level, label: labels.levels[level] })), { value: "new", label: labels.fresh }]}
        />
        <div className="flex min-w-48 flex-1 items-center gap-3 sm:max-w-64" aria-label={`${labels.learned} ${learnedCount}/${items.length}`}>
          <div className="h-1 flex-1 bg-border" aria-hidden="true">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${items.length ? (learnedCount / items.length) * 100 : 0}%` }} />
          </div>
          <span className="text-meta text-muted-foreground tabular-nums">
            {labels.learned} {learnedCount}/{items.length}
          </span>
        </div>
      </div>

      {rendered.map(({ block, sections }) => (
        <section key={block.topic} aria-label={block.heading?.title} className="@container mt-8 first-of-type:mt-6">
          {block.heading && (
            <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-foreground pb-2">
              <h2 className="text-subhead font-bold text-foreground">{block.heading.title}</h2>
              <Link href={block.heading.href} className="inline-flex shrink-0 items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {labels.openTopic}
                <ArrowRight className="size-4" />
              </Link>
            </div>
          )}
          <div className="gap-x-10 @[72rem]:columns-2">
            {sections.map((section) => {
              const order = block.subtopics.findIndex((sub) => sub.id === section.id) + 1;
              const done = section.all.filter((row) => row.isDone).length;
              return (
                <section key={section.id} id={section.id === "_other" ? undefined : section.id} aria-labelledby={`sub-${block.topic}-${section.id}`} className="mb-8 break-inside-avoid scroll-mt-24">
                  <div className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-x-3 sm:px-2">
                    <span className="text-ui font-semibold text-primary tabular-nums">{order > 0 ? String(order).padStart(2, "0") : ""}</span>
                    <h3 id={`sub-${block.topic}-${section.id}`} className="text-item font-semibold text-foreground">
                      {section.title}
                    </h3>
                    <span className="text-meta text-muted-foreground tabular-nums" aria-label={`${labels.learned} ${done}/${section.all.length}`}>
                      {done}/{section.all.length}
                    </span>
                    {section.description && <p className="col-start-2 col-end-4 mt-1 text-meta text-muted-foreground">{section.description}</p>}
                  </div>
                  <ol className="mt-3 border-t border-border">
                    {section.visible.map(({ item, number, isDone: done }) => (
                      <QuestionRow key={item.slug} item={item} number={number} isDone={done} labels={labels} />
                    ))}
                  </ol>
                </section>
              );
            })}
          </div>
        </section>
      ))}
      {rendered.length === 0 && <p className="mt-6 border-t border-border py-6 text-ui text-muted-foreground">{labels.empty}</p>}
    </div>
  );
}

function QuestionRow({ item, number, isDone, labels }: { item: TopicQuestion; number: number; isDone: boolean; labels: Labels }) {
  return (
    <li className="border-b border-border">
      <Link href={item.href} prefetch={false} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 py-3.5 transition-colors hover:bg-item-hover sm:px-2">
        <span className="pt-0.5 text-ui text-muted-foreground tabular-nums">{number}.</span>
        <span className="min-w-0">
          <span className="block text-item text-pretty text-foreground group-hover:text-primary">{item.title}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className={cn("inline-flex h-6 items-center border px-2 text-meta font-medium", item.level === "senior" ? "border-primary/40 text-primary" : "border-border text-foreground")}>{labels.levels[item.level]}</span>
            {item.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="text-meta text-muted-foreground">
                #{tag}
              </span>
            ))}
          </span>
        </span>
        <span className="flex items-center gap-2 pt-1">
          {isDone && <Check className="size-4 text-success" aria-label={labels.learned} />}
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
        </span>
      </Link>
    </li>
  );
}
