"use client";

import { Check, ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { useCachedResource } from "@/lib/cached-resource";
import type { Locale } from "@/lib/i18n";
import { fetchAwsLabs } from "./api";
import { awsLabHref } from "./gate";
import { awsStrings, pick, type AwsStrings } from "./strings";
import type { AwsLabListItem } from "./types";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; items: AwsLabListItem[] };

// Tab AWS lab của Bài tập (chỉ người có cờ awsLabs mới dựng component này; API tự 404 cho người khác). Các dòng trong một khung trắng bo góc, dễ → khó:
// tên, một câu tóm tắt, cấp, phút, AWS CLI / Terraform; bên phải đã qua / cần Pro / số lượt chạy.
export function AwsLabRows({ locale }: { locale: Locale }) {
  const t = awsStrings(locale);
  // Giữ lại giữa các lần mở tab (lib/cached-resource.ts): quay lại tab là thấy ngay, tải lại ở nền.
  const { resource, retry } = useCachedResource("aws-labs", fetchAwsLabs);
  const load: Load = resource.status === "ready" ? { status: "ready", items: [...resource.data.items].sort((a, b) => a.order - b.order) } : resource;

  if (load.status === "loading")
    return (
      <div className="mt-4 min-h-[24rem] divide-y divide-border overflow-clip rounded-2xl border border-border bg-card" aria-busy="true">
        <p className="sr-only" role="status">
          {t.loading}
        </p>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-5 sm:px-5">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
    );
  if (load.status === "error")
    return (
      <div className="mt-4 rounded-2xl border border-border bg-card p-6">
        <p className="text-lead text-foreground">{t.loadError}</p>
        <Button variant="outline" className="mt-4" onClick={retry}>
          {t.retry}
        </Button>
      </div>
    );
  if (load.items.length === 0) return <p className="mt-4 rounded-2xl border border-border bg-card p-6 text-lead text-muted-foreground">{t.empty}</p>;
  return (
    <ol aria-label={t.listLabel} className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card">
      {load.items.map((item) => (
        <li key={item.slug}>
          <AwsLabRow item={item} t={t} locale={locale} />
        </li>
      ))}
    </ol>
  );
}

function AwsLabRow({ item, t, locale }: { item: AwsLabListItem; t: AwsStrings; locale: Locale }) {
  return (
    <Link
      href={awsLabHref(locale, item.slug)}
      className="group flex items-start gap-3 px-4 py-5 transition-colors duration-150 hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-4 sm:px-5"
    >
      <span className="mt-0.5 w-6 shrink-0 text-meta text-muted-foreground tabular-nums">{item.order}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-item text-foreground wrap-anywhere group-hover:text-primary">{pick(item.title, locale)}</span>
        <span className="mt-1 block text-desc text-muted-foreground wrap-anywhere">{pick(item.summary, locale)}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
          <LevelMeter level={item.level} label={t.level[item.level]} />
          <span>{t.minutes(item.minutes)}</span>
          <span className="font-mono">{t.mode[item.mode]}</span>
          {item.access === "FREE" && <span className="text-primary">{t.free}</span>}
          {/* Màn hẹp: trạng thái vào dòng này, để tên bài có đủ chiều ngang (cột phải 6rem làm tên gãy 3 dòng ở 375px). */}
          <span className="sm:hidden">
            <RowStatus item={item} t={t} />
          </span>
        </span>
      </span>
      <span className="hidden w-24 shrink-0 text-right text-meta sm:block">
        <RowStatus item={item} t={t} />
      </span>
      <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
    </Link>
  );
}

function RowStatus({ item, t }: { item: AwsLabListItem; t: AwsStrings }) {
  if (item.passed)
    return (
      <span className="inline-flex items-center gap-1 font-medium text-primary">
        <Check className="size-3.5" aria-hidden="true" />
        {t.passed}
      </span>
    );
  if (item.locked)
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Lock className="size-3.5" aria-hidden="true" />
        {t.locked}
      </span>
    );
  return <span className="text-muted-foreground">{item.runs > 0 ? t.runs(item.runs) : t.notStarted}</span>;
}
