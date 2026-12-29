"use client";

import { ArrowLeft, Check, Layers, Mic } from "lucide-react";
import Link from "next/link";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ProBadge } from "@/features/pro/pro-badge";
import { Segmented } from "./card-parts";
import { isLearned, type QuestionLevel } from "./deck";

// access "pro": hiện ổ khoá nhỏ cạnh tên câu (khách và thành viên thường biết câu nào đọc được ngay).
export type TopicQuestion = { id: string; slug: string; title: string; level: QuestionLevel; tags: string[]; href: string; topic: string; subtopic: string; access?: "free" | "pro"; max?: true; extended?: true };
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
  prevSet: string;
  nextSet: string;
  setDone: string;
  setOf: string; // "Bộ {index} / {total}": chuỗi (không truyền hàm từ server component xuống)
  railProgress: string;
  upNext: string;
  setFinished: string;
  goNextSet: string;
  practiceTitle: string;
  practiceHint: string;
  extended: string; // "Mở rộng"
  extendedExtra: string; // "thêm {count} mở rộng"
  extendedHint: string;
  showExtended: string; // "Hiện {sets} bộ mở rộng ({count} câu)"
  hideExtended: string;
  review: { label: string; href: string };
  mock: { label: string; href: string };
  levels: Record<QuestionLevel, string>;
};
type Props = { items: TopicQuestion[]; blocks: TopicBlock[]; labels: Labels };
type Row = { item: TopicQuestion; number: number; isDone: boolean };

// Hai tầng (30/11/2026; 24/12/2026 bỏ lưới thẻ: các bộ câu là các dòng trong một khung, ngăn bằng kẻ mảnh):
// - Mặc định: danh sách bộ câu theo thứ tự học. Mỗi dòng là một link: số thứ tự, tên, mô tả, "3 câu hỏi: 2 Junior, 1 Mid",
//   và phần đã học ở cột phải (cột giữ sẵn bề rộng nên số hiện sau khi đọc tiến độ không đẩy gì). Vùng nội dung ≥ 56rem thì
//   số câu theo cấp thành một cột riêng như bảng.
// - ?set=<id> (trang chủ đề): tên bộ, mô tả, "Bộ 1 / 6" và vạch đã học, danh sách câu một cột, lọc cấp độ / chưa học (?level=…),
//   bộ trước / sau. Vùng nội dung ≥ 72rem thì cột phải dính 20rem: tiến độ chủ đề, "Học tiếp", "Ôn cho nhớ" (như Bài tập);
//   hẹp hơn thì ba khối đó nằm một hàng dưới danh sách (từ 44rem), điện thoại xếp dọc.
export function TopicQuestions(props: Props) {
  const [params, setParams] = useUrlParams();
  const filter = readEnum<Filter>(params, "level", FILTERS, "all");
  return <TopicQuestionsView {...props} setId={params.get("set") ?? undefined} filter={filter} onFilter={(value) => setParams({ level: value }, "push", { level: "all" })} more={params.get("more") === "1"} onMore={(value) => setParams({ more: value ? "1" : "" }, "push")} />;
}

export function TopicQuestionsView({ items, blocks, labels, setId, filter = "all", onFilter, more = false, onMore }: Props & { setId?: string; filter?: Filter; onFilter?: (value: Filter) => void; more?: boolean; onMore?: (value: boolean) => void }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const rows: Row[] = items.map((item, index) => ({ item, number: index + 1, isDone: isHydrated && isLearned(store.cards, item.id) }));
  const single = blocks.length === 1 ? blocks[0] : undefined;
  const openIndex = single && setId ? single.subtopics.findIndex((sub) => sub.id === setId) : -1;

  if (single && openIndex >= 0) return <SetView block={single} index={openIndex} rows={rows.filter((row) => row.item.topic === single.topic)} labels={labels} filter={filter} onFilter={onFilter ?? (() => {})} />;

  // Danh sách bộ câu cũng lọc được theo cấp / chưa học: số câu trên dòng theo bộ lọc, bộ không còn câu nào thì ẩn,
  // bấm vào bộ thì giữ bộ lọc (?level=).
  const matches = (row: Row) => filter === "all" || (filter === "new" ? !row.isDone : row.item.level === filter);
  const shown = rows.filter(matches);
  const query = filter === "all" ? "" : `&level=${filter}`;
  // Hai tầng (25/12/2026): mặc định chỉ hiện phần hay hỏi; bộ toàn câu mở rộng nằm sau nút "Hiện … bộ mở rộng" (?more=1).
  // Trang mà mọi câu đều là mở rộng (Tester, AI) thì hiện hết, không có nút.
  const hasCore = rows.some((row) => !row.item.extended);
  const lists = blocks.map((block) => {
    const inTopic = shown.filter((row) => row.item.topic === block.topic);
    const sets = block.subtopics.map((sub) => ({ sub, rows: inTopic.filter((row) => row.item.subtopic === sub.id) })).filter((set) => set.rows.length > 0);
    if (!hasCore) return { block, core: sets.map((set) => ({ ...set, extra: 0 })), extended: [] };
    const core = sets.map((set) => ({ sub: set.sub, rows: set.rows.filter((row) => !row.item.extended), extra: set.rows.filter((row) => row.item.extended).length })).filter((set) => set.rows.length > 0);
    return { block, core, extended: sets.filter((set) => set.rows.every((row) => row.item.extended)) };
  });
  const extendedSets = lists.flatMap((list) => list.extended);
  const extendedCount = extendedSets.reduce((sum, set) => sum + set.rows.length, 0);
  return (
    <div className="@container mt-6">
      {onFilter && (
        <div className="mb-5 flex">
          <Segmented label={labels.filter} value={filter} onChange={onFilter} options={[{ value: "all", label: labels.all }, ...LEVELS.map((level) => ({ value: level, label: labels.levels[level] })), { value: "new", label: labels.fresh }]} />
        </div>
      )}
      {shown.length === 0 && <p className="text-ui text-muted-foreground">{labels.empty}</p>}
      {lists.map(({ block, core, extended }) => {
        const extra = more ? extended : [];
        if (core.length === 0 && extra.length === 0) return null;
        return (
          <section key={block.topic} aria-label={block.heading} className="mt-10 first-of-type:mt-0">
            {block.heading && (
              <div className="mb-3 flex items-baseline justify-between gap-4">
                <h2 className="text-subhead font-bold text-foreground">{block.heading}</h2>
                <Link href={block.href} className="shrink-0 text-ui font-semibold text-primary underline-offset-4 hover:underline">
                  {labels.openTopic}
                </Link>
              </div>
            )}
            {core.length > 0 && (
              <ol className="divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
                {core.map(({ sub, rows: setRows, extra: extraCount }, position) => (
                  <SetRow key={sub.id} href={`${block.href}?set=${sub.id}${query}`} order={position + 1} sub={sub} rows={setRows} extra={extraCount} labels={labels} />
                ))}
              </ol>
            )}
            {extra.length > 0 && (
              <>
                <h3 className={cn("mb-2 text-meta font-medium text-muted-foreground", core.length > 0 && "mt-5")}>{labels.extended}</h3>
                <ol className="divide-y divide-border overflow-clip rounded-2xl border border-border bg-card">
                  {extra.map(({ sub, rows: setRows }, position) => (
                    <SetRow key={sub.id} href={`${block.href}?set=${sub.id}${query}`} order={core.length + position + 1} sub={sub} rows={setRows} extra={0} labels={labels} />
                  ))}
                </ol>
              </>
            )}
          </section>
        );
      })}
      {hasCore && extendedSets.length > 0 && onMore && (
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border pt-5">
          <p className="min-w-0 flex-1 basis-72 text-desc text-pretty text-muted-foreground">{labels.extendedHint}</p>
          <Button variant="outline" onClick={() => onMore(!more)} aria-expanded={more}>
            {more ? labels.hideExtended : labels.showExtended.replace("{sets}", String(extendedSets.length)).replace("{count}", String(extendedCount))}
          </Button>
        </div>
      )}
    </div>
  );
}

// Một bộ câu là một dòng, cả dòng là link. Cột phải (đã học) giữ sẵn bề rộng: trống khi chưa học câu nào, "Đã học 1/3" khi dở,
// dấu tích + "Đã học hết" khi xong; điện thoại chỉ còn "1/3" hoặc dấu tích (chữ để lại cho trình đọc màn hình).
function SetRow({ href, order, sub, rows, extra, labels }: { href: string; order: number; sub: TopicBlock["subtopics"][number]; rows: Row[]; extra: number; labels: Labels }) {
  const done = rows.filter((row) => row.isDone).length;
  const isComplete = done === rows.length;
  return (
    <li>
      <Link href={href} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-4 transition-colors hover:bg-item-hover sm:px-5 @[56rem]:grid-cols-[2rem_minmax(0,1fr)_20rem_7rem]">
        <span className="row-span-2 pt-px text-ui text-muted-foreground tabular-nums">{order}.</span>
        <span className="min-w-0">
          <span className="block text-item text-pretty text-foreground group-hover:text-primary">{sub.title}</span>
          <span className="mt-1 line-clamp-2 text-desc text-muted-foreground">{sub.description}</span>
        </span>
        <LevelLine rows={rows} extra={extra} labels={labels} className="col-start-2 row-start-2 mt-1.5 @[56rem]:col-start-3 @[56rem]:row-start-1 @[56rem]:mt-0.5 @[56rem]:pl-4" />
        <span className={cn("col-start-3 row-start-1 flex min-h-5 w-10 items-center justify-end gap-1.5 pt-0.5 text-meta tabular-nums sm:w-28 @[56rem]:col-start-4", isComplete ? "font-medium text-success" : "text-muted-foreground")}>
          {isComplete ? (
            <>
              <Check className="size-4 shrink-0" aria-hidden="true" />
              <span className="max-sm:sr-only">{labels.setDone}</span>
            </>
          ) : (
            done > 0 && (
              <span>
                <span className="max-sm:sr-only">{labels.learned} </span>
                {done}/{rows.length}
              </span>
            )
          )}
        </span>
      </Link>
    </li>
  );
}

// "3 câu hỏi: 2 Junior, 1 Middle".
function LevelLine({ rows, extra, labels, className }: { rows: Row[]; extra: number; labels: Labels; className?: string }) {
  const parts = LEVELS.map((level) => ({ level, count: rows.filter((row) => row.item.level === level).length })).filter(({ count }) => count > 0);
  return (
    <span className={cn("block text-meta text-muted-foreground tabular-nums", className)}>
      {rows.length} {labels.questions}: {parts.map(({ level, count }) => `${count} ${labels.levels[level]}`).join(", ")}
      {extra > 0 && `, ${labels.extendedExtra.replace("{count}", String(extra))}`}
    </span>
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
  const upNext = setRows.find((row) => !row.isDone);

  return (
    <div className="@container mt-6">
      <Link href={block.href} scroll={false} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {labels.allSets}
      </Link>
      <div className="mt-3 grid gap-8 @[72rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <header>
            <h2 className="text-subhead font-bold text-pretty text-foreground">{sub.title}</h2>
            <p className="mt-1 max-w-prose text-desc text-muted-foreground">{sub.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-meta text-muted-foreground tabular-nums">
              <span>{labels.setOf.replace("{index}", String(index + 1)).replace("{total}", String(total))}</span>
              <span className="flex items-center gap-3" aria-label={`${labels.learned} ${done}/${setRows.length}`}>
                <span className="h-1.5 w-32 overflow-hidden rounded-full bg-border" aria-hidden="true">
                  <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${setRows.length ? (done / setRows.length) * 100 : 0}%` }} />
                </span>
                <span>
                  {labels.learned} {done}/{setRows.length}
                </span>
              </span>
            </div>
          </header>
          {levels.length > 1 && (
            <div className="mt-5 flex">
              <Segmented label={labels.filter} value={filter} onChange={onFilter} options={[{ value: "all", label: labels.all }, ...levels.map((level) => ({ value: level, label: labels.levels[level] })), { value: "new", label: labels.fresh }]} />
            </div>
          )}
          <ol className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
            {visible.map((row) => (
              <QuestionRow key={row.item.slug} row={row} labels={labels} />
            ))}
            {visible.length === 0 && <li className="px-5 py-6 text-ui text-muted-foreground">{labels.empty}</li>}
          </ol>
          <nav className="mt-5 grid grid-cols-2 gap-6" aria-label={labels.allSets}>
            {prev ? <SetLink block={block} sub={prev} direction="prev" label={labels.prevSet} /> : <span />}
            {next && <SetLink block={block} sub={next} direction="next" label={labels.nextSet} />}
          </nav>
        </div>

        <aside className="grid content-start gap-5 @[44rem]:grid-cols-3 @[72rem]:sticky @[72rem]:top-20 @[72rem]:grid-cols-1 @[72rem]:self-start">
          <TopicProgress rows={rows} labels={labels} />
          <section className="border border-border bg-card p-5">
            <h3 className="text-label text-muted-foreground">{labels.upNext}</h3>
            {upNext ? (
              <Link href={upNext.item.href} prefetch={false} className="group mt-2 block">
                <span className="block text-ui font-semibold text-pretty text-foreground group-hover:text-primary">{upNext.item.title}</span>
                <span className="mt-1 block text-meta text-muted-foreground">{labels.levels[upNext.item.level]}</span>
              </Link>
            ) : (
              <div className="mt-2">
                <p className="inline-flex items-center gap-1.5 text-ui font-semibold text-success">
                  <Check className="size-4" />
                  {labels.setFinished}
                </p>
                {next && (
                  <Link href={`${block.href}?set=${next.id}`} className="mt-2 block text-ui font-semibold text-primary underline-offset-4 hover:underline">
                    {labels.goNextSet}: {next.title}
                  </Link>
                )}
              </div>
            )}
          </section>
          <section className="border border-border bg-card p-5">
            <h3 className="text-label text-muted-foreground">{labels.practiceTitle}</h3>
            <p className="mt-2 text-meta text-muted-foreground">{labels.practiceHint}</p>
            <div className="mt-3 flex flex-col border-t border-border">
              {[
                { ...labels.review, icon: Layers },
                { ...labels.mock, icon: Mic },
              ].map(({ label, href, icon: Icon }) => (
                <Link key={href} href={href} className="group flex items-center gap-2.5 border-b border-border py-2.5 text-ui font-medium text-foreground hover:text-primary">
                  <Icon className="size-4 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                  {label}
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

// Tiến độ cả chủ đề: một dòng "Đã học 3/45", vạch tổng, rồi một dòng theo cấp ("Junior 1/22, Mid 2/18, Senior 0/5").
function TopicProgress({ rows, labels }: { rows: Row[]; labels: Labels }) {
  const done = rows.filter((row) => row.isDone).length;
  const byLevel = LEVELS.map((level) => ({ level, ofLevel: rows.filter((row) => row.item.level === level) })).filter(({ ofLevel }) => ofLevel.length > 0);
  return (
    <section className="border border-border bg-card p-5">
      <h3 className="text-label text-muted-foreground">{labels.railProgress}</h3>
      <p className="mt-2 text-ui font-semibold text-foreground tabular-nums">
        {labels.learned} {done}/{rows.length}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
      </div>
      <p className="mt-3 text-meta text-muted-foreground tabular-nums">{byLevel.map(({ level, ofLevel }) => `${labels.levels[level]} ${ofLevel.filter((row) => row.isDone).length}/${ofLevel.length}`).join(", ")}</p>
    </section>
  );
}

// Bộ trước / bộ sau: hai link chữ ("Bộ trước: tên bộ"), bộ sau căn phải.
function SetLink({ block, sub, direction, label }: { block: TopicBlock; sub: TopicBlock["subtopics"][number]; direction: "prev" | "next"; label: string }) {
  return (
    <Link href={`${block.href}?set=${sub.id}`} className={cn("group min-w-0 py-1 text-ui text-muted-foreground", direction === "next" && "text-right")}>
      {label}: <span className="font-semibold text-foreground group-hover:text-primary">{sub.title}</span>
    </Link>
  );
}

function QuestionRow({ row: { item, number, isDone }, labels }: { row: Row; labels: Labels }) {
  return (
    <li>
      <Link href={item.href} prefetch={false} className="group grid grid-cols-[2rem_minmax(0,1fr)_1rem] items-start gap-x-3 px-4 py-4 transition-colors hover:bg-item-hover sm:px-5">
        <span className="pt-0.5 text-ui text-muted-foreground tabular-nums">{number}.</span>
        <span className="min-w-0">
          <span className="block text-item text-pretty text-foreground group-hover:text-primary">
            {item.access === "pro" && <ProBadge max={item.max} className="mr-1.5 h-4 -translate-y-px align-middle" />}
            {item.title}
          </span>
          <span className="mt-1 flex flex-wrap gap-x-3 text-meta text-muted-foreground">
            <span>{labels.levels[item.level]}</span>
            {item.extended && <span>{labels.extended}</span>}
            {item.tags.slice(0, 3).map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </span>
        </span>
        <span className="flex size-4 items-center pt-1">{isDone && <Check className="size-4 text-success" aria-label={labels.learned} />}</span>
      </Link>
    </li>
  );
}
