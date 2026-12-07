"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/features/api/client";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale } from "@/lib/i18n";
import { reviewStrings } from "./strings";
import type { ReviewListItem } from "./types";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; items: ReviewListItem[] };

// Danh sách PR để review: dòng kẻ (DESIGN.md: danh sách là dòng, không là card), dễ → khó. Mỗi dòng: số thứ tự, tên PR,
// cấp độ (ba vạch), chủ đề, phút, số file; bên phải điểm tốt nhất hoặc "Chưa làm".
export function ReviewList({ locale }: { locale: Locale }) {
  const t = reviewStrings(locale);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    api<{ items: ReviewListItem[] }>("/review-pr")
      .then((data) => isCurrent && setLoad({ status: "ready", items: data.items }))
      .catch(() => isCurrent && setLoad({ status: "error" }));
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  function fetchList() {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  }

  return (
    <PageBody>
      <PageHeader title={t.title} lead={t.lead} />
      <div className="mt-8 max-w-4xl">
        {load.status === "loading" && (
          <div className="divide-y divide-border border-y border-border" aria-busy="true">
            <p className="sr-only" role="status">
              {t.loading}
            </p>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4 py-4">
                <Skeleton className="h-4 w-6 rounded-none" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-2/3 rounded-none" />
                  <Skeleton className="h-4 w-1/3 rounded-none" />
                </div>
                <Skeleton className="h-8 w-14 rounded-none" />
              </div>
            ))}
          </div>
        )}
        {load.status === "error" && (
          <div className="border-y border-border py-8">
            <p className="text-lead text-foreground">{t.loadError}</p>
            <Button onClick={fetchList} variant="outline" className="mt-4">
              {t.retryLoad}
            </Button>
          </div>
        )}
        {load.status === "ready" && load.items.length === 0 && <p className="border-y border-border py-8 text-lead text-muted-foreground">{t.emptyList}</p>}
        {load.status === "ready" && load.items.length > 0 && (
          <ol aria-label={t.listLabel} className="divide-y divide-border border-y border-border">
            {load.items.map((item, index) => (
              <li key={item.slug}>
                <Link
                  href={localePath(locale, `/review-pr/${item.slug}/`)}
                  className="group flex items-center gap-3 py-4 transition-colors duration-150 hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-4 sm:px-2"
                >
                  <span className="hidden w-6 shrink-0 font-mono text-meta text-muted-foreground tabular-nums sm:block">{String(index + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-item text-foreground group-hover:text-primary">{item.title[locale]}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
                      <LevelMeter level={item.level.toLowerCase() as "junior" | "mid" | "senior"} label={t.levels[item.level]} />
                      <span>{t.topics[item.topic] ?? item.topic}</span>
                      <span>{t.minutes(item.minutes)}</span>
                      <span>{t.files(item.files)}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {item.attempts > 0 ? (
                      <>
                        <span className="block tabular-nums">
                          <span className="text-stat text-foreground">{item.best}</span>
                          <span className="text-meta text-muted-foreground">/100</span>
                        </span>
                        <span className="block text-meta text-muted-foreground">
                          {t.best}, {t.attempts(item.attempts)}
                        </span>
                      </>
                    ) : (
                      <span className="text-meta text-muted-foreground">{t.notTried}</span>
                    )}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </PageBody>
  );
}
