"use client";

import Link from "next/link";
import { PageStage } from "@/components/page-stage";
import { useHydrated, useNow, useProgress, useProgressSettled } from "@/features/progress/use-progress";
import { isEmptyStore } from "@/features/progress/schema";
import { localePath, type Locale } from "@/lib/i18n";
import { overview, type OverviewCatalog } from "./overview";
import { meStrings } from "./strings";
import "./me.css";

const EMPTY: OverviewCatalog = { stages: [], questionTotal: 0, labs: [] };

// Đầu trang Tiến độ: chuỗi ngày là số lớn nhất, bên cạnh là thẻ mười bốn ngày gần nhất dựng thành cột theo số việc đã làm thật.
// Khung cao cố định, số vẽ sau khi đọc kho nên không đẩy gì.
export function ProgressStage({ locale, title }: { locale: Locale; title: string }) {
  const text = meStrings(locale).progress;
  const store = useProgress();
  const isHydrated = useHydrated();
  const isSettled = useProgressSettled();
  const now = useNow();
  const data = isHydrated ? overview(store, EMPTY, now) : null;
  const isEmpty = isHydrated && isSettled && isEmptyStore(store);
  const top = Math.max(1, ...(data?.days.map((day) => day.count) ?? []));
  const date = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { day: "numeric", month: "short" });

  return (
    <PageStage
      labelledBy="progress-title"
      aside={
        <div className="me-chart">
          <p className="me-chart-title" aria-hidden="true">
            {text.lastDays}
          </p>
          <ol className="me-days" aria-label={text.lastDays}>
          {data
            ? data.days.map((day) => {
                const when = new Date(day.time);
                return (
                  <li key={day.key} data-active={day.count > 0 || undefined} data-today={day.key === data.days.at(-1)?.key || undefined}>
                    <span className="sr-only">{text.dayCount(date.format(when), day.count)}</span>
                    <span className="me-bar" style={day.count ? { height: `${(day.count / top) * 100}%` } : undefined} aria-hidden="true">
                      {day.count > 0 && <span className="me-bar-number">{day.count}</span>}
                    </span>
                    <span className="me-date" aria-hidden="true">
                      {when.getDate()}
                    </span>
                  </li>
                );
              })
            : null}
          </ol>
        </div>
      }
    >
      <h1 id="progress-title" className="text-subhead">
        {title}
      </h1>
      <p className="me-big">
        <span className="ps-big" data-wait={!data || undefined}>
          {data?.streak ?? 0}
        </span>
        <span className="ps-unit">{data ? text.streakUnit(data.streak) : ""}</span>
      </p>
      <p className="ps-text me-note">{!data ? "" : isEmpty ? text.emptyBody : data.days.at(-1)?.count === 0 ? text.keepStreak(data.streak) : `${text.today}: ${text.todayParts(data.today.cards, data.today.topics, data.today.interviews)}`}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link href={localePath(locale, "/interview/review/")} prefetch={false} className="ps-action">
          {text.startReview}
        </Link>
        <Link href={localePath(locale, "/roadmap/interview/")} prefetch={false} className="inline-flex min-h-11 items-center text-item underline-offset-4 hover:underline">
          {text.startRoadmap}
        </Link>
      </div>
    </PageStage>
  );
}
