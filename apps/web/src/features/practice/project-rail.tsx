"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { progressKey } from "@/features/sql-practice/attempts";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { pickNextUp, type NextUp } from "./next-up";
import { usePracticeStatus } from "./practice-status";
import { practiceStrings } from "./strings";

export type RailItem = { slug: string; title: string };
export type RailPhase = { id: string; number: number; title: string; labs: (RailItem & { total: number })[] };

// Cột phải của /project/ (DESIGN.md "Bài tập"): tiến độ Java / SQL / MiniWallet theo chặng và thẻ "Tiếp tục".
// Vùng nội dung rộng thì là cột dính bên phải danh sách; hẹp hơn thì hai khối nằm cạnh nhau (hoặc xếp dọc) trên danh sách.
export function ProjectRail({ locale, java, sql, phases }: { locale: Locale; java: RailItem[]; sql: RailItem[]; phases: RailPhase[] }) {
  const text = practiceStrings(locale).rail;
  const { statusOf } = usePracticeStatus();
  const store = useProgress();
  const isHydrated = useHydrated();

  const data = useMemo(() => {
    const javaItems = java.map((item) => ({ ...item, status: statusOf(item.slug) }));
    const sqlItems = sql.map((item) => ({ ...item, solved: isHydrated && Boolean(store.solved?.[progressKey(item.slug)]) }));
    const phaseItems = phases
      .filter((phase) => phase.labs.length)
      .map((phase) => {
        const labs = phase.labs.map((lab) => ({ ...lab, done: isHydrated ? Math.min(store.labs?.[lab.slug]?.length ?? 0, lab.total) : 0 }));
        return { ...phase, labs, done: labs.reduce((sum, lab) => sum + lab.done, 0), total: labs.reduce((sum, lab) => sum + lab.total, 0) };
      });
    return {
      javaDone: javaItems.filter((item) => item.status === "done").length,
      sqlDone: sqlItems.filter((item) => item.solved).length,
      phases: phaseItems,
      stepsDone: phaseItems.reduce((sum, phase) => sum + phase.done, 0),
      stepsTotal: phaseItems.reduce((sum, phase) => sum + phase.total, 0),
      next: pickNextUp({ java: javaItems, sql: sqlItems, labs: phaseItems.flatMap((phase) => phase.labs) }),
    };
  }, [java, sql, phases, statusOf, store.labs, store.solved, isHydrated]);

  return (
    <>
      <RailBlock title={text.progress}>
        <div className="mt-3 grid gap-3">
          <Meter label={text.java} done={data.javaDone} total={java.length} value={`${data.javaDone}/${java.length}`} />
          <Meter label={text.sql} done={data.sqlDone} total={sql.length} value={`${data.sqlDone}/${sql.length}`} />
          <div>
            <MeterLabel label={text.miniwallet} value={text.steps(data.stepsDone, data.stepsTotal)} />
            {/* Một đoạn cho mỗi chặng có bài, dài theo số bước (cùng kiểu vạch của Lộ trình). */}
            <ol className="mt-1.5 flex gap-[3px]" aria-hidden="true">
              {data.phases.map((phase) => (
                <li key={phase.id} className="h-1.5 bg-border" style={{ flexGrow: phase.total, flexBasis: 0 }} title={`${text.phase(phase.number)}: ${phase.title}`}>
                  <span className="block h-full bg-primary" style={{ width: `${phase.total ? (phase.done / phase.total) * 100 : 0}%` }} />
                </li>
              ))}
            </ol>
            <ol className="mt-2 hidden gap-0.5 @min-[72rem]:grid">
              {data.phases.map((phase) => (
                <li key={phase.id}>
                  <a href={`#${phase.id}`} className="grid min-h-6 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-meta text-muted-foreground hover:text-primary">
                    <span className="truncate">
                      {text.phase(phase.number)} · {phase.title}
                    </span>
                    <span className={cn("tabular-nums", phase.total > 0 && phase.done >= phase.total && "text-success")}>
                      {phase.done}/{phase.total}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </RailBlock>
      <ContinueBlock locale={locale} next={data.next} isHydrated={isHydrated} />
    </>
  );
}

const hrefOf = (locale: Locale, next: NextUp) => localePath(locale, next.track === "java" ? `/practice/${next.slug}/` : next.track === "sql" ? `/practice/sql/${next.slug}/` : `/project/${next.slug}/`);

// Thẻ "Tiếp tục": việc đang dở hoặc bài kế tiếp (pickNextUp). Chưa đọc kho tiến độ thì giữ chỗ để khỏi nhảy.
export function ContinueBlock({ locale, next, isHydrated }: { locale: Locale; next: NextUp | null; isHydrated: boolean }) {
  const text = practiceStrings(locale).rail;
  return (
    <section aria-label={text.continue} className="border border-border bg-card">
      <h2 className="px-4 pt-4 text-label text-muted-foreground">{text.continue}</h2>
      {!isHydrated ? (
        <div className="h-[4.5rem]" aria-hidden="true" />
      ) : next ? (
        <Link href={hrefOf(locale, next)} prefetch={false} className="group grid min-h-[4.5rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 pt-1 pb-4 transition-colors hover:bg-item-hover">
          <span className="min-w-0">
            <span className="block text-meta text-muted-foreground">{(next.started ? text.started : text.upNext)[next.track]}</span>
            <span className="mt-0.5 line-clamp-2 block text-item text-foreground group-hover:text-primary">{next.title}</span>
          </span>
          <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        </Link>
      ) : (
        <p className="min-h-[4.5rem] px-4 pt-1 pb-4 text-desc text-muted-foreground">{text.allDone}</p>
      )}
    </section>
  );
}

export function RailBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="border border-border bg-card p-4">
      <h2 className="text-label text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function MeterLabel({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex items-baseline justify-between gap-3">
      <span className="text-ui font-semibold text-foreground">{label}</span>
      <span className="text-meta text-muted-foreground tabular-nums">{value}</span>
    </p>
  );
}

export function Meter({ label, done, total, value }: { label: string; done: number; total: number; value: string }) {
  return (
    <div>
      <MeterLabel label={label} value={value} />
      <span className="mt-1.5 block h-1.5 bg-border" aria-hidden="true">
        <span className="block h-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </span>
    </div>
  );
}

export type GradingKey = "java" | "sql" | "solution" | "lab";

// "Cách chấm bài": chữ tĩnh. `items` chọn các dòng cần (trang Luyện SQL chỉ cần dòng SQL và lời giải).
export function GradingNote({ locale, items = ["java", "sql", "solution", "lab"], className }: { locale: Locale; items?: GradingKey[]; className?: string }) {
  const text = practiceStrings(locale).rail;
  return (
    <section aria-label={text.grading} className={cn("border-t border-border pt-4", className)}>
      <h2 className="text-label text-muted-foreground">{text.grading}</h2>
      <ul className="mt-2 grid gap-2">
        {items.map((key) => (
          <li key={key} className="text-desc text-muted-foreground">
            {text.gradingItems[key]}
          </li>
        ))}
      </ul>
    </section>
  );
}
