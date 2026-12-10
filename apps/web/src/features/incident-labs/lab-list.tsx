"use client";

import { BellRing, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale } from "@/lib/i18n";
import { fetchLabs } from "./api";
import { levelKey, SeverityTag } from "./parts";
import { incidentStrings, type IncidentStrings } from "./strings";
import type { LabListItem } from "./types";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; items: LabListItem[] };

// Danh sách sự cố: dòng kẻ (DESIGN.md: danh sách là dòng, không là card), dễ → khó. Mỗi dòng: mức độ, tên, dòng alert
// (mono, như trên điện thoại trực), cấp, phút, service; bên phải điểm tốt nhất / đang xử lý / chưa trực. Cách tính điểm
// ở cột phải từ xl (dưới xl nằm dưới danh sách).
export function LabList({ locale }: { locale: Locale }) {
  const t = incidentStrings(locale);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    fetchLabs()
      .then((data) => isCurrent && setLoad({ status: "ready", items: [...data.items].sort((a, b) => a.order - b.order) }))
      .catch(() => isCurrent && setLoad({ status: "error" }));
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  return (
    <PageBody className="max-w-[88rem] min-[1700px]:ml-0">
      <PageHeader title={t.title} lead={t.lead} />
      <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {load.status === "loading" && (
            <div className="divide-y divide-border border-y border-border" aria-busy="true">
              <p className="sr-only" role="status">
                {t.loading}
              </p>
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-4 py-5">
                  <Skeleton className="h-6 w-12 rounded-none" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-2/3 rounded-none" />
                    <Skeleton className="h-4 w-1/2 rounded-none" />
                  </div>
                  <Skeleton className="h-8 w-14 rounded-none" />
                </div>
              ))}
            </div>
          )}
          {load.status === "error" && (
            <div className="border-y border-border py-8">
              <p className="text-lead text-foreground">{t.loadError}</p>
              <Button
                onClick={() => {
                  setLoad({ status: "loading" });
                  setAttempt((n) => n + 1);
                }}
                variant="outline"
                className="mt-4"
              >
                {t.retryLoad}
              </Button>
            </div>
          )}
          {load.status === "ready" && load.items.length === 0 && <p className="border-y border-border py-8 text-lead text-muted-foreground">{t.emptyList}</p>}
          {load.status === "ready" && load.items.length > 0 && (
            <ol aria-label={t.listLabel} className="divide-y divide-border border-y border-border">
              {load.items.map((item) => (
                <li key={item.slug}>
                  <LabRow item={item} t={t} locale={locale} />
                </li>
              ))}
            </ol>
          )}
        </div>
        <ScoringRules t={t} />
      </div>
    </PageBody>
  );
}

function LabRow({ item, t, locale }: { item: LabListItem; t: IncidentStrings; locale: Locale }) {
  return (
    <Link
      href={localePath(locale, `/incident-labs/${item.slug}/`)}
      className="group flex items-start gap-3 py-5 transition-colors duration-150 hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-4 sm:px-3"
    >
      <SeverityTag severity={item.severity} t={t} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="block text-item text-foreground group-hover:text-primary">{item.title[locale]}</span>
        <span className="mt-1.5 flex items-start gap-2 font-mono text-meta text-muted-foreground">
          <BellRing className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{item.alert[locale]}</span>
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
          <LevelMeter level={levelKey(item.level)} label={t.levels[item.level]} />
          <span>{t.minutes(item.minutes)}</span>
          <span className="font-mono">{item.service}</span>
        </span>
      </span>
      <span className="w-24 shrink-0 text-right">
        {item.active ? (
          <span className="inline-flex items-center gap-1.5 text-meta font-medium text-primary">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            {t.inProgress}
          </span>
        ) : item.best !== null ? (
          <span className="block tabular-nums">
            <span className="text-stat text-foreground">{item.best}</span>
            <span className="text-meta text-muted-foreground">/100</span>
          </span>
        ) : (
          <span className="text-meta text-muted-foreground">{t.notTried}</span>
        )}
        {item.attempts > 0 && <span className="mt-0.5 block text-meta text-muted-foreground">{item.best !== null && !item.active ? `${t.best}, ${t.tries(item.attempts)}` : t.tries(item.attempts)}</span>}
      </span>
      <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
    </Link>
  );
}

export function ScoringRules({ t, className }: { t: IncidentStrings; className?: string }) {
  return (
    <section aria-labelledby="scoring-title" className={className ?? "border border-border bg-card p-4 xl:sticky xl:top-20"}>
      <h2 id="scoring-title" className="text-ui font-semibold text-foreground">
        {t.scoringTitle}
      </h2>
      <dl className="mt-3 divide-y divide-border border-y border-border">
        {t.scoring.map(([label, points, rule]) => (
          <div key={label} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-ui text-foreground">{label}</dt>
              <dd className="text-ui font-semibold text-foreground tabular-nums">{points}</dd>
            </div>
            <p className="mt-0.5 text-meta text-muted-foreground">{rule}</p>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-meta text-muted-foreground">{t.scoringNote}</p>
    </section>
  );
}
