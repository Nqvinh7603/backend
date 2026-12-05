"use client";

import { Skeleton } from "@/components/ui/skeleton";
import type { ChallengeKind } from "@/features/challenge/challenge";
import { challengeStrings } from "@/features/challenge/strings";
import type { Locale } from "@/lib/i18n";
import { LoadError } from "./list-states";
import { useResource } from "./use-resource";

// GET /api/admin/challenge (users.read): thử thách 7 ngày gần nhất, hôm nay trước, kèm số người làm / làm đúng.
export type AdminChallengeDay = { day: string; kind: ChallengeKind; item: string; done: number; correct: number };

// Khối nhỏ "Thử thách hằng ngày" ở Tổng quan: hôm nay (loại, mục, số người làm) rồi sáu ngày trước, mỗi ngày một dòng.
export function ChallengeBlock({ locale }: { locale: Locale }) {
  const text = challengeStrings(locale);
  const days = useResource<AdminChallengeDay[]>("/admin/challenge");
  if (days.error && !days.data) return <LoadError locale={locale} message={days.error} onRetry={days.reload} />;
  return (
    <section aria-labelledby="challenge-admin-title">
      <h2 id="challenge-admin-title" className="mb-3 text-subhead text-foreground">
        {text.admin.title}
      </h2>
      <div className="border border-border bg-card">
        {!days.data ? (
          <div aria-busy="true" className="flex flex-col gap-2 p-5">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        ) : days.data.length === 0 ? (
          <p className="p-5 text-ui text-muted-foreground">{text.admin.none}</p>
        ) : (
          <ul className="divide-y divide-border">
            {days.data.map((day, index) => (
              <li key={day.day} className="grid gap-x-4 gap-y-0.5 px-5 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center">
                <span className="text-meta text-muted-foreground tabular-nums">{index === 0 ? text.admin.today : day.day}</span>
                <span className="min-w-0 truncate text-ui text-foreground" title={day.item}>
                  <span className="text-muted-foreground">{text.kinds[day.kind]}</span> {day.item}
                </span>
                <span className="text-ui text-foreground tabular-nums">{text.admin.done(day.done, day.correct)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
