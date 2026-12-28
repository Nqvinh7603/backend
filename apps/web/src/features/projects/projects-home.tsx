"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageStage, StageBody, StagePage } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { relativeTime } from "@/features/comments/strings";
import { TopicArt, type TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { projectsApi } from "./api";
import type { DossierList, DossierSummary } from "./document";
import { ProBanner, StackStrip } from "./parts";
import { secondsFor, TARGET_SECONDS } from "./pitch";
import { answerCounts, loadQuestionMap, type QuestionMap } from "./questions";
import { projectStrings, type ProjectStrings } from "./strings";
import { TRY_PATH, tryStrings } from "./try-strings";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";
import "./projects-home.css";

// /me/projects/ (dựng lại 23/12/2026): số câu đã trả lời được thật lớn, thước bản nói so với 90 giây, rồi mỗi dự án một thẻ lớn nói ngay
// còn thiếu gì. Gói miễn phí: 1 dự án, nút thêm mờ + dải Pro.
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

  const items = list?.items ?? [];
  const isEmpty = Boolean(list) && items.length === 0;
  const answered = items.reduce((sum, item) => sum + item.answeredOk, 0);

  return (
    <StagePage className="pj">
      <PageStage key={list ? "list" : "wait"} labelledBy="projects-title" aside={<PitchRuler items={items} isReady={Boolean(list)} t={t} />}>
        <h1 id="projects-title" className={isEmpty ? "ps-title" : "text-subhead"}>
          {t.title}
        </h1>
        {!isEmpty && (
          <p className="pj-big">
            <span className={cn("ps-big", !list && "opacity-15")}>{answered}</span>
            <span className="ps-unit">{list ? t.answeredUnit(answered) : ""}</span>
          </p>
        )}
        <p className="ps-text">{isEmpty ? t.emptyLead : t.lead}</p>
        <div className="mt-4 flex min-h-12 flex-wrap items-center gap-x-5 gap-y-2">
          {list &&
            (isFull ? (
              <button type="button" className="ps-action opacity-50" disabled>
                <Plus className="size-5" aria-hidden="true" />
                {t.add}
              </button>
            ) : (
              <Link href={newHref} className="ps-action">
                <Plus className="size-5" aria-hidden="true" />
                {isEmpty ? t.addFirst : t.add}
              </Link>
            ))}
          {isEmpty && (
            <Link href={`${newHref}?sample=miniwallet`} className="inline-flex min-h-11 items-center text-item underline-offset-4 hover:underline">
              {t.tryMiniWallet}
            </Link>
          )}
          {list && !isEmpty && !list.pro && <span className="text-ui tabular-nums">{t.count(items.length, list.limit)}</span>}
        </div>
      </PageStage>
      <StageBody key={list ? "list-body" : "wait-body"}>
        {failed ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-muted p-6" role="alert">
            <p className="text-lead text-foreground">{t.loadError}</p>
            <Button variant="outline" onClick={load}>
              {t.retry}
            </Button>
          </div>
        ) : !list ? (
          <div className="pj-list" aria-busy="true">
            {[0, 1].map((index) => (
              <Skeleton key={index} className="h-64 rounded-3xl" />
            ))}
          </div>
        ) : isEmpty ? (
          <EmptySteps locale={locale} t={t} />
        ) : (
          <div className="grid gap-5">
            <ul className="pj-list">
              {items.map((item) => (
                <ProjectCard key={item.id} item={item} cover={COVERS[item.id % COVERS.length]} total={map ? answerCounts(map, item.stack, {}).total : null} locale={locale} t={t} />
              ))}
            </ul>
            {isFull && <ProBanner title={list.pro ? t.proLimitTitle : t.freeLimitTitle} lead={list.pro ? t.proLimitLead : t.freeLimitLead} locale={locale} t={t} hasAction={!list.pro} />}
          </div>
        )}
      </StageBody>
    </StagePage>
  );
}

// Màu nắp thẻ theo id, nên thêm hay xoá dự án khác không làm nó đổi màu.
const COVERS: CoverId[] = ["java-core", "database", "java-concurrency", "docker-devops", "system-design", "spring"];
const RULER_MAX = 120;
const pitchOf = (item: DossierSummary) => (item.storyFilled === 6 ? secondsFor(item.pitchWords) : 0);

// Thước 120 giây: bản nói của từng dự án dài bao nhiêu so với vạch 90 giây. Chưa kể xong thì là thanh nhạt, dài theo số ô đã điền.
function PitchRuler({ items, isReady, t }: { items: DossierSummary[]; isReady: boolean; t: ProjectStrings }) {
  const mark = (TARGET_SECONDS.max / RULER_MAX) * 100;
  const rows: (DossierSummary | null)[] = items.length ? items.slice(0, 4) : [null, null];
  return (
    <div className="pj-ruler">
      <h2 className="text-subhead">{t.rulerTitle}</h2>
      <div className="pj-rows">
        <span className="pj-mark" style={{ left: `${mark}%` }} aria-hidden="true">
          <span>{t.pitchSeconds(TARGET_SECONDS.max)}</span>
        </span>
        {isReady && (
          <ul>
            {rows.map((item, index) => {
              const seconds = item ? pitchOf(item) : 0;
              const width = !item ? mark : seconds ? Math.min(100, (seconds / RULER_MAX) * 100) : (item.storyFilled / 6) * mark;
              return (
                <li key={item?.id ?? index} aria-hidden={!item || undefined}>
                  <span className="truncate text-ui font-semibold">{item?.title}</span>
                  <span className="pj-pitch" data-told={seconds > 0 || undefined}>
                    <span className="pj-pitch-bar" style={{ width: `${width}%` }} aria-hidden="true" />
                    <span className="relative">{item ? (seconds ? t.pitchSeconds(seconds) : t.fieldsLeft(6 - item.storyFilled)) : ""}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function ProjectCard({ item, cover, total, locale, t }: { item: DossierSummary; cover: CoverId; total: number | null; locale: Locale; t: ProjectStrings }) {
  const seconds = pitchOf(item);
  return (
    <li className="min-w-0">
      <Link href={localePath(locale, `/me/projects/${item.id}/`)} data-nb-book={cover} className="pj-card">
        <span className="pj-card-top">
          <span className="line-clamp-2 text-subhead text-pretty wrap-anywhere">{item.title}</span>
          <span className="text-ui">
            {t.edited(relativeTime(item.updatedAt, locale))}
            {item.readOnly && `, ${t.readOnlyTag}`}
          </span>
        </span>
        <span className="pj-stack">
          <StackStrip stack={item.stack} max={8} size={28} />
        </span>
        <span className="pj-facts">
          <span className="pj-fact">
            <span className="text-muted-foreground">{t.pitch}</span>
            <span className={cn("font-semibold tabular-nums", !seconds && "text-warning")}>{seconds ? t.pitchSeconds(seconds) : t.fieldsLeft(6 - item.storyFilled)}</span>
          </span>
          <span className="pj-fact">
            <span className="text-muted-foreground">{t.answered}</span>
            <span className="font-semibold tabular-nums">{total === null ? item.answeredOk : `${Math.min(item.answeredOk, total)}/${total}`}</span>
          </span>
          <span className="pj-meter" aria-hidden="true">
            <span style={{ width: `${total ? Math.min(100, (item.answeredOk / total) * 100) : 0}%` }} />
          </span>
        </span>
      </Link>
    </li>
  );
}

// Chưa có dự án: ba bước có hình, thay cho một khung trống.
const STEP_LOOKS: { cover: CoverId; art: TopicArtId }[] = [
  { cover: "docker-devops", art: "devops" },
  { cover: "java-core", art: "java" },
  { cover: "java-concurrency", art: "talk" },
];

function EmptySteps({ locale, t }: { locale: Locale; t: ProjectStrings }) {
  return (
    <>
      <ol className="pj-steps">
        {STEP_LOOKS.map(({ cover, art }, index) => (
          <li key={art} data-nb-book={cover} className="tt pj-step">
            <TopicArt art={art} className="tt-art" />
            <span className="tt-number" aria-hidden="true">
              {index + 1}
            </span>
            <span className="tt-title">{t.steps[index]}</span>
          </li>
        ))}
      </ol>
      <Link href={localePath(locale, TRY_PATH)} className="mt-6 inline-flex min-h-11 items-center text-item text-primary hover:underline">
        {tryStrings(locale).emptyStateLink}
      </Link>
    </>
  );
}
