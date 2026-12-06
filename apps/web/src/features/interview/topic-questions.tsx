"use client";

import { ArrowLeft, ArrowRight, Check, Layers, Mic } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { ProBadge } from "@/features/pro/pro-badge";
import { Segmented } from "./card-parts";
import { isLearned, type QuestionLevel } from "./deck";
import { SetIcon } from "./set-icon";
import { topicColor } from "./topic-icon";

// access "pro": hiện ổ khoá nhỏ cạnh tên câu (khách và thành viên thường biết câu nào đọc được ngay).
export type TopicQuestion = { id: string; slug: string; title: string; level: QuestionLevel; tags: string[]; href: string; topic: string; subtopic: string; access?: "free" | "pro" };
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
  setNumber: string; // "Bộ {index}" trên thẻ bộ
  setOf: string; // "Bộ {index} / {total}": chuỗi (không truyền hàm từ server component xuống)
  railProgress: string;
  upNext: string;
  setFinished: string;
  goNextSet: string;
  practiceTitle: string;
  practiceHint: string;
  review: { label: string; href: string };
  mock: { label: string; href: string };
  levels: Record<QuestionLevel, string>;
};
type Props = { items: TopicQuestion[]; blocks: TopicBlock[]; labels: Labels };
type Row = { item: TopicQuestion; number: number; isDone: boolean };

// Nền "giấy kẻ ô kỹ thuật" (DESIGN.md: hướng bản vẽ kỹ thuật) theo màu chặng của chủ đề: lưới 16px kẻ mờ trên nền pha nhạt.
// Không gradient trang trí, không vạch màu đầu thẻ (cấm trong DESIGN.md); chỉ là giấy kẻ.
function blueprint(topic: string): CSSProperties {
  const line = `color-mix(in srgb, ${topicColor(topic)} 9%, transparent)`;
  return {
    backgroundColor: `color-mix(in srgb, ${topicColor(topic)} 5%, var(--card))`,
    backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
    backgroundSize: "16px 16px",
  };
}

// Hai tầng (chủ dự án 30/11/2026: bày cả trăm câu hai cột "khó dùng", thẻ toàn chữ "nhìn chán"):
// - Mặc định: lưới thẻ bộ câu, đọc trái → phải theo thứ tự học. Thẻ: dải giấy kẻ ô màu chủ đề có icon của bộ + số bộ,
//   tên, mô tả, số câu theo cấp, vạch đã học, "Xem n câu hỏi →". Lưới 1 / 2 / 3 cột theo bề rộng vùng nội dung.
// - ?set=<id> (trang chủ đề): đầu bộ (cùng dải giấy kẻ + icon), danh sách câu một cột, lọc cấp độ / chưa học (?level=…),
//   bộ trước / sau. Vùng nội dung ≥ 72rem thì cột phải dính 20rem: tiến độ chủ đề, "Học tiếp", "Ôn cho nhớ" (như Bài tập);
//   hẹp hơn thì ba khối đó nằm một hàng dưới danh sách (từ 44rem), điện thoại xếp dọc.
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

  // Lưới bộ câu cũng lọc được theo cấp / chưa học: số câu trên thẻ theo bộ lọc, bộ không còn câu nào thì ẩn,
  // bấm vào bộ thì giữ bộ lọc (?level=).
  const matches = (row: Row) => filter === "all" || (filter === "new" ? !row.isDone : row.item.level === filter);
  const shown = rows.filter(matches);
  const query = filter === "all" ? "" : `&level=${filter}`;
  return (
    <div className="@container mt-6">
      {onFilter && (
        <div className="mb-5 flex">
          <Segmented label={labels.filter} value={filter} onChange={onFilter} options={[{ value: "all", label: labels.all }, ...LEVELS.map((level) => ({ value: level, label: labels.levels[level] })), { value: "new", label: labels.fresh }]} />
        </div>
      )}
      {shown.length === 0 && <p className="text-ui text-muted-foreground">{labels.empty}</p>}
      {blocks.map((block) => {
        const inTopic = shown.filter((row) => row.item.topic === block.topic);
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
                <SetCard key={sub.id} topic={block.topic} href={`${block.href}?set=${sub.id}${query}`} order={block.subtopics.indexOf(sub) + 1} sub={sub} rows={setRows} labels={labels} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

// Thẻ bộ câu: vạch màu chặng 4px trên cùng, ô icon bộ câu (như ô logo ở Hôm nay) cạnh số thứ tự và tên, mô tả 2 dòng,
// chip cấp độ. Thanh tiến độ chỉ hiện khi đã học ít nhất một câu của bộ (0/n với người chưa học chỉ là nhiễu).
function SetCard({ topic, href, order, sub, rows, labels }: { topic: string; href: string; order: number; sub: TopicBlock["subtopics"][number]; rows: Row[]; labels: Labels }) {
  const done = rows.filter((row) => row.isDone).length;
  const isComplete = done === rows.length;
  return (
    <li className="min-w-0">
      <Link href={href} className="group flex h-full flex-col border border-border bg-card transition-colors hover:border-border-strong">
        <div className="h-1 shrink-0" style={{ backgroundColor: topicColor(topic) }} aria-hidden="true" />
        <div className="flex flex-1 flex-col p-5">
          <div className="flex items-center gap-4">
            <SetIcon topic={topic} set={sub.id} className="size-10 [&_svg]:size-5" />
            <div className="min-w-0">
              <p className="text-meta text-muted-foreground tabular-nums">{labels.setNumber.replace("{index}", String(order).padStart(2, "0"))}</p>
              <h3 className="text-item text-foreground group-hover:text-primary">{sub.title}</h3>
            </div>
          </div>
          <p className="mt-1.5 line-clamp-2 text-desc text-muted-foreground">{sub.description}</p>
          <LevelChips rows={rows} labels={labels} className="mt-4" />
          {done > 0 && (
            <div className="mt-4 flex items-center gap-3" aria-label={`${labels.learned} ${done}/${rows.length}`}>
              <div className="h-1 flex-1 bg-border" aria-hidden="true">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${(done / rows.length) * 100}%` }} />
              </div>
              <span className="text-meta text-muted-foreground tabular-nums">
                {done}/{rows.length}
              </span>
            </div>
          )}
          <div className="mt-auto pt-4">
            <div className={cn("flex items-center justify-between border-t border-border pt-3 text-ui font-semibold", isComplete ? "text-success" : "text-primary")}>
              {isComplete ? labels.setDone : `${labels.openSet} · ${rows.length} ${labels.questions}`}
              {isComplete ? <Check className="size-4" aria-hidden="true" /> : <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
            </div>
          </div>
        </div>
      </Link>
    </li>
  );
}

function LevelChips({ rows, labels, className }: { rows: Row[]; labels: Labels; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {LEVELS.map((level) => ({ level, count: rows.filter((row) => row.item.level === level).length }))
        .filter(({ count }) => count > 0)
        .map(({ level, count }) => (
          <span key={level} className="inline-flex h-6 items-center gap-1.5 border border-border bg-card px-2 text-tag text-foreground">
            {labels.levels[level]}
            <span className="text-muted-foreground tabular-nums">{count}</span>
          </span>
        ))}
    </div>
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
          <header className="flex flex-wrap items-center gap-x-5 gap-y-4 border border-border px-5 py-5 sm:px-6" style={blueprint(block.topic)}>
            <SetIcon topic={block.topic} set={sub.id} className="size-14 [&_svg]:size-7" />
            <div className="min-w-0 flex-1">
              <p className="text-label text-muted-foreground">{labels.setOf.replace("{index}", String(index + 1)).replace("{total}", String(total))}</p>
              <h2 className="mt-1 text-subhead font-bold text-foreground">{sub.title}</h2>
              <p className="mt-1 text-desc text-muted-foreground">{sub.description}</p>
            </div>
            <div className="flex w-full items-center gap-3 sm:w-auto" aria-label={`${labels.learned} ${done}/${setRows.length}`}>
              <div className="h-1 flex-1 bg-border sm:w-32 sm:flex-none" aria-hidden="true">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${setRows.length ? (done / setRows.length) * 100 : 0}%` }} />
              </div>
              <span className="text-meta text-muted-foreground tabular-nums">
                {labels.learned} {done}/{setRows.length}
              </span>
            </div>
          </header>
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
                <span className="mt-2 inline-flex items-center gap-1 text-meta font-semibold text-primary">
                  {labels.levels[upNext.item.level]}
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ) : (
              <div className="mt-2">
                <p className="inline-flex items-center gap-1.5 text-ui font-semibold text-success">
                  <Check className="size-4" />
                  {labels.setFinished}
                </p>
                {next && (
                  <Link href={`${block.href}?set=${next.id}`} className="mt-2 flex items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
                    {labels.goNextSet}: {next.title}
                    <ArrowRight className="size-4 shrink-0" />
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
                  <span className="flex-1">{label}</span>
                  <ArrowRight className="size-4 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

// Tiến độ cả chủ đề: vạch tổng + đã học theo từng cấp (n/m).
function TopicProgress({ rows, labels }: { rows: Row[]; labels: Labels }) {
  const done = rows.filter((row) => row.isDone).length;
  return (
    <section className="border border-border bg-card p-5">
      <h3 className="text-label text-muted-foreground">{labels.railProgress}</h3>
      <p className="mt-2 text-subhead font-bold text-foreground tabular-nums">
        {done}
        <span className="text-ui font-medium text-muted-foreground">/{rows.length}</span>
      </p>
      <div className="mt-2 h-1 bg-border" aria-hidden="true">
        <div className="h-full bg-primary transition-[width]" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
      </div>
      <dl className="mt-4 grid grid-cols-3 border-t border-border pt-3">
        {LEVELS.map((level) => {
          const ofLevel = rows.filter((row) => row.item.level === level);
          return (
            <div key={level}>
              <dt className="text-caption text-muted-foreground">{labels.levels[level]}</dt>
              <dd className="mt-0.5 text-ui font-semibold text-foreground tabular-nums">
                {ofLevel.filter((row) => row.isDone).length}/{ofLevel.length}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function SetLink({ block, sub, direction, label }: { block: TopicBlock; sub: TopicBlock["subtopics"][number]; direction: "prev" | "next"; label: string }) {
  const isNext = direction === "next";
  return (
    <Link href={`${block.href}?set=${sub.id}`} className={cn("group flex items-center gap-3 border border-border bg-card p-4 hover:border-primary/50", isNext && "flex-row-reverse text-right")}>
      <SetIcon topic={block.topic} set={sub.id} className="size-10 [&_svg]:size-5" />
      <span className="min-w-0 flex-1">
        <span className={cn("inline-flex items-center gap-1 text-meta text-muted-foreground", isNext && "flex-row-reverse")}>
          {isNext ? <ArrowRight className="size-3.5" /> : <ArrowLeft className="size-3.5" />}
          {label}
        </span>
        <span className="mt-1 block text-ui font-semibold text-foreground group-hover:text-primary">{sub.title}</span>
      </span>
    </Link>
  );
}

function QuestionRow({ row: { item, number, isDone }, labels }: { row: Row; labels: Labels }) {
  return (
    <li className="border-b border-border">
      <Link href={item.href} prefetch={false} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 py-4 transition-colors hover:bg-item-hover sm:px-2">
        <span className="pt-0.5 text-ui text-muted-foreground tabular-nums">{number}.</span>
        <span className="min-w-0">
          <span className="block text-item text-pretty text-foreground group-hover:text-primary">
            {item.access === "pro" && <ProBadge className="mr-1.5 h-4 -translate-y-px px-1 align-middle" />}
            {item.title}
          </span>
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
