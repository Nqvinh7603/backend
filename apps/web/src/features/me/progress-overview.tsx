"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MemberLink } from "@/features/access/member-link";
import { isEmptyStore } from "@/features/progress/schema";
import { useHydrated, useNow, useProgress, useProgressSettled } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { overview, type OverviewCatalog } from "./overview";
import { meStrings } from "./strings";

// Tiến độ: chuỗi ngày và hôm nay, bài đã đọc theo chặng, phỏng vấn, bài tập. Mỗi khối một dòng kẻ, không biểu đồ.
// Số đọc từ kho tiến độ trên máy (đã gộp với tài khoản); trước khi hydrate hiện khung trống để không nháy số 0.
export function ProgressOverview({ locale, catalog }: { locale: Locale; catalog: OverviewCatalog }) {
  const text = meStrings(locale).progress;
  const store = useProgress();
  const isHydrated = useHydrated();
  const isSettled = useProgressSettled();
  const now = useNow();
  const href = (path: string) => localePath(locale, path);

  // Chưa đọc xong (máy mới còn đợi số liệu từ tài khoản): giữ chỗ cao bằng bảng thật, không nháy "Chưa có tiến độ".
  if (!isHydrated || (isEmptyStore(store) && !isSettled)) return <div key="pending" className="mt-8 h-[58rem] border-t border-border sm:h-[44rem]" aria-busy="true" />;

  if (isEmptyStore(store)) {
    return (
      <div key="empty" className="mt-8 border-t border-border pt-6">
        <h2 className="text-item text-foreground">{text.emptyTitle}</h2>
        <p className="mt-2 max-w-prose text-lead text-muted-foreground">{text.emptyBody}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <MemberLink href={href("/roadmap/")}>
              {text.startRoadmap}
              <ArrowRight />
            </MemberLink>
          </Button>
          <Button asChild variant="outline">
            <MemberLink href={href("/interview/review/")}>
              {text.startReview}
              <ArrowRight />
            </MemberLink>
          </Button>
        </div>
      </div>
    );
  }

  const data = overview(store, catalog, now);
  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { day: "numeric", month: "short" });

  return (
    <div key="ready" className="mt-8 border-t border-border">
      <Section title={text.streak}>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="text-stat text-brand-accent tabular-nums">{text.days(data.streak)}</p>
            <p className="mt-1 text-ui text-muted-foreground tabular-nums">
              <span className="font-medium text-foreground">{text.today}:</span> {text.todayParts(data.today.cards, data.today.topics, data.today.interviews)}
            </p>
          </div>
          <div>
            <p className="text-meta text-muted-foreground">{text.lastDays}</p>
            <ol className="mt-1.5 flex gap-1" aria-label={text.lastDays}>
              {data.days.map((day) => {
                const label = (day.isActive ? text.dayActive : text.dayIdle)(dateFormat.format(day.time));
                return <li key={day.key} title={label} aria-label={label} className={cn("size-3.5 border", day.isActive ? "border-primary bg-primary" : "border-border-strong bg-transparent")} />;
              })}
            </ol>
          </div>
        </div>
      </Section>

      <Section title={text.roadmap} href={href("/posts/")} action={text.open}>
        <p className="text-item text-foreground tabular-nums">{text.roadmapSummary(data.posts.read, data.posts.total)}</p>
        <ul className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
          {data.stages.map((stage) => (
            <li key={stage.id} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 text-ui">
                <span className="truncate text-foreground" title={stage.title}>{stage.title}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {stage.read}/{stage.total}
                </span>
              </div>
              <Bar value={stage.read} total={stage.total} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title={text.interview} href={href("/interview/review/")} action={text.open}>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
          <Stat label={text.learned} value={`${data.questions.learned}/${data.questions.total}`} />
          <Stat label={text.due} value={String(data.questions.due)} />
          <Stat label={text.mock} value={text.mockSummary(data.mock.count, data.mock.average.toLocaleString(locale === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 1 }))} isSmall className="col-span-2 sm:col-span-1" />
        </dl>
        <Bar value={data.questions.learned} total={data.questions.total} className="mt-3" />
      </Section>

      <Section title={text.labs} href={href("/project/")} action={text.open}>
        <p className="text-item text-foreground tabular-nums">{text.labsSummary(data.labs.done, data.labs.total)}</p>
        {data.labs.doing > 0 && <p className="mt-0.5 text-ui text-muted-foreground tabular-nums">{text.labsDoing(data.labs.doing)}</p>}
        <Bar value={data.labs.done} total={data.labs.total} className="mt-3" />
      </Section>
    </div>
  );
}

function Section({ title, href, action, children }: { title: string; href?: string; action?: string; children: ReactNode }) {
  return (
    <section className="border-b border-border py-5 sm:px-3">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-label text-muted-foreground">{title}</h2>
        {href && action && (
          <MemberLink href={href} className="group inline-flex items-center gap-1 text-ui font-semibold text-primary">
            {action}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </MemberLink>
        )}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, isSmall, className }: { label: string; value: string; isSmall?: boolean; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-meta text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 font-bold text-foreground tabular-nums", isSmall ? "text-ui leading-6" : "text-subhead")}>{value}</dd>
    </div>
  );
}

function Bar({ value, total, className }: { value: number; total: number; className?: string }) {
  return (
    <span className={cn("mt-1.5 block h-1 bg-border", className)} aria-hidden="true">
      <span className="block h-full bg-primary" style={{ width: `${total ? Math.min(100, (value / total) * 100) : 0}%` }} />
    </span>
  );
}
