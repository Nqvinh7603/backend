"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { Segmented } from "./card-parts";
import { isLearned, type QuestionLevel } from "./deck";

export type TopicQuestion = { id: string; slug: string; title: string; level: QuestionLevel; tags: string[]; href: string; topic: string; subtopic: string };
// Một khối = một chủ đề: các bộ câu (chủ đề con) theo thứ tự học trong _index.md. href: trang chủ đề (thẻ bộ trỏ tới href?set=<id>).
// Trang nhóm "Tất cả" có nhiều khối, mỗi khối có tiêu đề; trang chủ đề chỉ một khối, không tiêu đề.
export type TopicBlock = { topic: string; href: string; heading?: string; subtopics: { id: string; title: string; description: string }[] };
const FILTERS = ["all", "junior", "mid", "senior", "new"] as const;
const LEVELS: QuestionLevel[] = ["junior", "mid", "senior"];
type Filter = (typeof FILTERS)[number];
type Labels = {
  filter: string;
  all: string;
  fresh: string;
  empty: string;
  learned: string;
  openTopic: string;
  questions: string;
  allSets: string;
  openSet: string;
  prevSet: string;
  nextSet: string;
  setDone: string;
  setOf: string; // "Bộ {index} / {total}": chuỗi (không truyền hàm từ server component xuống)
  levels: Record<QuestionLevel, string>;
};
type Props = { items: TopicQuestion[]; blocks: TopicBlock[]; labels: Labels };
type Row = { item: TopicQuestion; number: number; isDone: boolean };

// Hai tầng (chủ dự án 30/11/2026: bày cả trăm câu hai cột "khó dùng"):
// - Mặc định: lưới thẻ bộ câu, đọc trái → phải theo thứ tự học (01, 02, 03…), mỗi thẻ: số bộ, số câu, tên, mô tả,
//   số câu theo cấp, vạch đã học, "Xem câu hỏi →". Lưới theo bề rộng vùng nội dung: 1 / 2 / 3 cột (container query).
// - ?set=<id> (trang chủ đề): danh sách câu của bộ đó, một cột, lọc cấp độ / chưa học (?level=…), về "Tất cả bộ câu", bộ trước / sau.
export function TopicQuestions(props: Props) {
  const [params, setParams] = useUrlParams();
  const filter = readEnum<Filter>(params, "level", FILTERS, "all");
  return <TopicQuestionsView {...props} setId={params.get("set") ?? undefined} filter={filter} onFilter={(value) => setParams({ level: value }, "push", { level: "all" })} />;
}

export function TopicQuestionsView({ items, blocks, labels, setId, filter = "all", onFilter }: Props & { setId?: string; filter?: Filter; onFilter?: (value: Filter) => void }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const rows: Row[] = items.map((item, index) => ({ item, number: index + 1, isDone: isHydrated && isLearned(store.cards, item.id) }));
  const single = blocks.length === 1 ? blocks[0] : undefined;
  const openIndex = single && setId ? single.subtopics.findIndex((sub) => sub.id === setId) : -1;

  if (single && openIndex >= 0) return <SetView block={single} index={openIndex} rows={rows.filter((row) => row.item.topic === single.topic)} labels={labels} filter={filter} onFilter={onFilter ?? (() => {})} />;

  return (
    <div className="@container mt-6">
      {blocks.map((block) => {
        const inTopic = rows.filter((row) => row.item.topic === block.topic);
        const sets = block.subtopics.map((sub) => ({ sub, rows: inTopic.filter((row) => row.item.subtopic === sub.id) })).filter((set) => set.rows.length > 0);
        if (sets.length === 0) return null;
        return (
          <section key={block.topic} aria-label={block.heading} className="mt-10 first:mt-0">
            {block.heading && (
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="text-subhead font-bold text-foreground">{block.heading}</h2>
                <Link href={block.href} className="inline-flex shrink-0 items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
                  {labels.openTopic}
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            )}
            <ol className="grid gap-5 @[40rem]:grid-cols-2 @[72rem]:grid-cols-3">
              {sets.map(({ sub, rows: setRows }) => (
                <SetCard key={sub.id} href={`${block.href}?set=${sub.id}`} order={block.subtopics.indexOf(sub) + 1} sub={sub} rows={setRows} labels={labels} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function SetCard({ href, order, sub, rows, labels }: { href: string; order: number; sub: TopicBlock["subtopics"][number]; rows: Row[]; labels: Labels }) {
  const done = rows.filter((row) => row.isDone).length;
  const isComplete = done === rows.length;
  return (
    <li className="min-w-0">
      <Link href={href} className="group flex h-full flex-col border border-border bg-card p-5 transition-colors hover:border-primary/50">
        <div className="flex items-start justify-between gap-4">
          <span className="text-stat text-primary tabular-nums">{String(order).padStart(2, "0")}</span>
          <span className="text-right">
            <span className="block text-subhead font-bold text-foreground tabular-nums">{rows.length}</span>
            <span className="block text-caption text-muted-foreground">{labels.questions}</span>
          </span>
        </div>
        <h3 className="mt-3 text-item text-foreground group-hover:text-primary">{sub.title}</h3>
        <p className="mt-1.5 line-clamp-2 min-h-[45.5px] text-desc text-muted-foreground">{sub.description}</p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {LEVELS.map((level) => ({ level, count: rows.filter((row) => row.item.level === level).length }))
            .filter(({ count }) => count > 0)
            .map(({ level, count }) => (
              <span key={level} className="inline-flex h-6 items-center gap-1.5 border border-border px-2 text-tag text-foreground">
                {labels.levels[level]}
                <span className="text-muted-foreground tabular-nums">{count}</span>
              </span>
            ))}
        </div>
        <div className="mt-4 flex items-center gap-3" aria-label={`${labels.learned} ${done}/${rows.length}`}>
          <div className="h-1 flex-1 bg-border" aria-hidden="true">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
          </div>
          <span className="text-meta text-muted-foreground tabular-nums">
            {done}/{rows.length}
          </span>
        </div>
        <div className="mt-auto pt-4">
          <div className={cn("flex items-center justify-between border-t border-border pt-3 text-ui font-semibold", isComplete ? "text-success" : "text-primary")}>
            {isComplete ? labels.setDone : labels.openSet}
            {isComplete ? <Check className="size-4" aria-hidden="true" /> : <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
          </div>
        </div>
      </Link>
    </li>
  );
}

function SetView({ block, index, rows, labels, filter, onFilter }: { block: TopicBlock; index: number; rows: Row[]; labels: Labels; filter: Filter; onFilter: (value: Filter) => void }) {
  const sub = block.subtopics[index];
  const setRows = rows.filter((row) => row.item.subtopic === sub.id);
  const visible = setRows.filter((row) => filter === "all" || (filter === "new" ? !row.isDone : row.item.level === filter));
  const done = setRows.filter((row) => row.isDone).length;
  const levels = LEVELS.filter((level) => setRows.some((row) => row.item.level === level));
  const prev = block.subtopics[index - 1];
  const next = block.subtopics[index + 1];
  const total = block.subtopics.length;

  return (
    <div className="mt-6 max-w-[64rem]">
      <Link href={block.href} scroll={false} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {labels.allSets}
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="text-label text-muted-foreground">{labels.setOf.replace("{index}", String(index + 1)).replace("{total}", String(total))}</p>
          <h2 className="mt-1 text-subhead font-bold text-foreground">{sub.title}</h2>
          <p className="mt-1 text-desc text-muted-foreground">{sub.description}</p>
        </div>
        <div className="flex min-w-48 items-center gap-3" aria-label={`${labels.learned} ${done}/${setRows.length}`}>
          <div className="h-1 w-32 bg-border" aria-hidden="true">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${setRows.length ? (done / setRows.length) * 100 : 0}%` }} />
          </div>
          <span className="text-meta text-muted-foreground tabular-nums">
            {labels.learned} {done}/{setRows.length}
          </span>
        </div>
      </div>
      {levels.length > 1 && (
        <div className="mt-4 flex">
          <Segmented label={labels.filter} value={filter} onChange={onFilter} options={[{ value: "all", label: labels.all }, ...levels.map((level) => ({ value: level, label: labels.levels[level] })), { value: "new", label: labels.fresh }]} />
        </div>
      )}
      <ol className="mt-4 border-t border-border">
        {visible.map((row) => (
          <QuestionRow key={row.item.slug} row={row} labels={labels} />
        ))}
        {visible.length === 0 && <li className="py-6 text-ui text-muted-foreground">{labels.empty}</li>}
      </ol>
      <nav className="mt-6 grid grid-cols-2 gap-3" aria-label={labels.allSets}>
        {prev ? (
          <Link href={`${block.href}?set=${prev.id}`} className="group flex flex-col border border-border bg-card p-4 hover:border-primary/50">
            <span className="inline-flex items-center gap-1 text-meta text-muted-foreground">
              <ArrowLeft className="size-3.5" />
              {labels.prevSet}
            </span>
            <span className="mt-1 text-ui font-semibold text-foreground group-hover:text-primary">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`${block.href}?set=${next.id}`} className="group flex flex-col items-end border border-border bg-card p-4 text-right hover:border-primary/50">
            <span className="inline-flex items-center gap-1 text-meta text-muted-foreground">
              {labels.nextSet}
              <ArrowRight className="size-3.5" />
            </span>
            <span className="mt-1 text-ui font-semibold text-foreground group-hover:text-primary">{next.title}</span>
          </Link>
        )}
      </nav>
    </div>
  );
}

function QuestionRow({ row: { item, number, isDone }, labels }: { row: Row; labels: Labels }) {
  return (
    <li className="border-b border-border">
      <Link href={item.href} prefetch={false} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 py-4 transition-colors hover:bg-item-hover sm:px-2">
        <span className="pt-0.5 text-ui text-muted-foreground tabular-nums">{number}.</span>
        <span className="min-w-0">
          <span className="block text-item text-pretty text-foreground group-hover:text-primary">{item.title}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className={cn("inline-flex h-6 items-center border px-2 text-meta font-medium", item.level === "senior" ? "border-primary/40 text-primary" : "border-border text-foreground")}>{labels.levels[item.level]}</span>
            {item.tags.slice(0, 3).map((tag) => (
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
