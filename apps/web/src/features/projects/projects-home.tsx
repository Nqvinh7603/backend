"use client";

import { FolderGit2, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/features/comments/strings";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { projectsApi } from "./api";
import type { DossierList } from "./document";
import { Bar, ProBanner, StackStrip } from "./parts";
import { secondsFor } from "./pitch";
import { answerCounts, loadQuestionMap, type QuestionMap } from "./questions";
import { projectStrings } from "./strings";
import { TRY_PATH, tryStrings } from "./try-strings";

// /me/projects/ (phương án A, chủ dự án duyệt 07/12/2026): danh sách dòng kẻ, mỗi dòng nói ngay còn thiếu gì — logo stack,
// bản nói bao nhiêu giây (hay còn mấy ô), trả lời được bao nhiêu câu khớp stack. Gói miễn phí: 1 dự án, nút thêm mờ + dải Pro.
export function ProjectsHome({ locale }: { locale: Locale }) {
  const t = projectStrings(locale);
  const [list, setList] = useState<DossierList | null>(null);
  const [failed, setFailed] = useState(false);
  const [map, setMap] = useState<QuestionMap | null>(null);

  const fetchList = useCallback(
    () =>
      projectsApi.list().then(
        (value) => {
          setFailed(false);
          setList(value);
        },
        () => setFailed(true),
      ),
    [],
  );

  useEffect(() => {
    void fetchList();
    loadQuestionMap().then(setMap, () => undefined);
  }, [fetchList]);
  const load = () => void fetchList();

  const isFull = Boolean(list && list.items.length >= list.limit);
  const newHref = localePath(locale, "/me/projects/new/");

  const header = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-title-sm text-foreground sm:text-title">{t.title}</h1>
        <p className="mt-1 text-lead text-muted-foreground">{t.lead}</p>
      </div>
      {list && list.items.length > 0 && (
        <div className="flex shrink-0 items-center gap-3">
          {!list.pro && <span className="text-meta text-muted-foreground tabular-nums">{t.count(list.items.length, list.limit)}</span>}
          {isFull ? (
            <Button disabled>
              <Plus />
              {t.add}
            </Button>
          ) : (
            <Link href={newHref} className={buttonVariants()}>
              <Plus />
              {t.add}
            </Link>
          )}
        </div>
      )}
    </div>
  );

  if (failed)
    return (
      <div className="grid gap-8">
        {header}
        <div className="flex flex-col items-start gap-3 border border-border bg-card p-5" role="alert">
          <p className="text-ui text-foreground">{t.loadError}</p>
          <Button variant="outline" onClick={load}>
            {t.retry}
          </Button>
        </div>
      </div>
    );

  if (!list)
    return (
      <div className="grid gap-8" aria-busy="true">
        {header}
        <div className="grid gap-px border-y border-border">
          {[0, 1].map((index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      </div>
    );

  if (list.items.length === 0)
    return (
      <div className="grid gap-8">
        {header}
        <div className="flex flex-col items-center gap-3 border border-dashed border-border-strong bg-card px-6 py-14 text-center">
          <span className="grid size-12 place-items-center bg-muted">
            <FolderGit2 className="size-6 text-muted-foreground" aria-hidden="true" />
          </span>
          <p className="text-item text-foreground">{t.emptyTitle}</p>
          <p className="max-w-md text-desc text-muted-foreground">{t.emptyLead}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link href={newHref} className={buttonVariants()}>
              <Plus />
              {t.addFirst}
            </Link>
            <Link href={`${newHref}?sample=miniwallet`} className={buttonVariants({ variant: "outline" })}>
              {t.tryMiniWallet}
            </Link>
          </div>
          <Link href={localePath(locale, TRY_PATH)} className="inline-flex min-h-6 items-center text-ui text-muted-foreground hover:text-foreground hover:underline">
            {tryStrings(locale).emptyStateLink}
          </Link>
        </div>
      </div>
    );

  return (
    <div className="grid gap-8">
      {header}
      <div className="grid gap-6">
        <ul className="divide-y divide-border border-y border-border">
          {list.items.map((item) => {
            const counts = map ? answerCounts(map, item.stack, {}) : null;
            const seconds = secondsFor(item.pitchWords);
            const hasPitch = item.storyFilled === 6 && seconds > 0;
            return (
              <li key={item.id}>
                <Link href={localePath(locale, `/me/projects/${item.id}/`)} className="grid grid-cols-1 gap-3 py-4 hover:bg-item-hover sm:px-3 lg:grid-cols-[minmax(0,1fr)_200px_200px] lg:items-center lg:gap-6">
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-item text-foreground">{item.title}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <StackStrip stack={item.stack} max={5} />
                      <span className="text-meta text-muted-foreground">{t.edited(relativeTime(item.updatedAt, locale))}</span>
                      {item.readOnly && <span className="text-meta font-medium text-muted-foreground">{t.readOnlyTag}</span>}
                    </span>
                  </span>
                  <span className="grid gap-1.5">
                    <span className="text-meta text-muted-foreground">{t.pitch}</span>
                    <span className={cn("text-ui font-semibold tabular-nums", hasPitch ? "text-foreground" : "text-warning")}>{hasPitch ? t.pitchSeconds(seconds) : t.fieldsLeft(6 - item.storyFilled)}</span>
                  </span>
                  <span className="grid gap-1.5">
                    <span className="flex justify-between text-meta text-muted-foreground">
                      <span>{t.answered}</span>
                      <span className="tabular-nums">{counts ? `${Math.min(item.answeredOk, counts.total)}/${counts.total}` : item.answeredOk}</span>
                    </span>
                    <Bar value={item.answeredOk} max={counts?.total ?? 0} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        {isFull && <ProBanner title={list.pro ? t.proLimitTitle : t.freeLimitTitle} lead={list.pro ? t.proLimitLead : t.freeLimitLead} locale={locale} t={t} hasAction={!list.pro} />}
      </div>
    </div>
  );
}
