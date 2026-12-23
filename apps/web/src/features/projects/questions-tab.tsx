"use client";

import { ArrowRight, Check, ChevronDown, FolderGit2, LockKeyhole, Mic, Repeat, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { questionCardId } from "@/features/progress/question-ids";
import { queueForReview } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useDossier } from "./dossier-context";
import { isFieldFilled, STORY_FIELDS, type Answer, type DossierData } from "./document";
import { Bar, ProBanner } from "./parts";
import { answerCounts, buildGroups, loadQuestionMap, notYetKeys, STORY_GROUP, type QuestionGroup, type QuestionItem, type QuestionMap } from "./questions";
import { ShareStackButton } from "./share-dialog";
import { projectStrings, type ProjectStrings } from "./strings";
import { TechLogo, techName } from "./tech-logo";

// Tab "Câu sẽ bị hỏi" (phương án A): nhóm theo công nghệ, "Kể về dự án" đầu tiên; mỗi nhóm có vạch x/y và nút
// Trả lời được / Chưa trên từng dòng. Bốn công nghệ đầu mở sẵn, phần còn lại gập ở "Công nghệ khác".
// Câu "Chưa" đưa vào Ôn lại bằng kho Leitner có sẵn (user_progress.data.cards, khoá kb-<slug>), không có hàng đợi thứ hai.
const OPEN_TECHS = 4;
const PRO_PREVIEW = 5;

export function QuestionsTab({ locale }: { locale: Locale }) {
  const t = projectStrings(locale);
  const { data } = useDossier();
  const { user } = useCurrentUser();
  const isPro = isProUser(user);
  const [map, setMap] = useState<QuestionMap | null>(null);
  useEffect(() => {
    loadQuestionMap().then(setMap, () => undefined);
  }, []);

  const stack = useMemo(() => data.stack.map((item) => item.id), [data.stack]);
  const groups = useMemo(() => (map ? buildGroups(map, stack, data.answers, { isPro, locale }) : null), [map, stack, data.answers, isPro, locale]);

  if (!map || !groups)
    return (
      <div className="mt-8 grid min-h-dvh content-start gap-4" aria-busy="true">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    );

  const counts = answerCounts(map, stack, data.answers);
  const [story, ...techs] = groups;
  const open = techs.slice(0, OPEN_TECHS);
  const rest = techs.slice(OPEN_TECHS);

  return (
    <div>
      {!isPro && <ProBanner className="mt-6" title={t.freeGateTitle} lead={t.freeGateLead(counts.total)} locale={locale} t={t} />}
      <Summary counts={counts} groups={groups} answers={data.answers} stack={stack} locale={locale} t={t} />
      <div className="mt-10 grid gap-10">
        <GroupSection group={story} data={data} isPro={isPro} locale={locale} t={t} />
        {open.map((group) => (
          <GroupSection key={group.id} group={group} data={data} isPro={isPro} locale={locale} t={t} />
        ))}
        {techs.length === 0 && <p className="text-desc text-muted-foreground">{t.noStackQuestions}</p>}
        {rest.length > 0 && <OtherTechs groups={rest} data={data} isPro={isPro} locale={locale} t={t} />}
      </div>
    </div>
  );
}

function Summary({ counts, groups, answers, stack, locale, t }: { counts: ReturnType<typeof answerCounts>; groups: QuestionGroup[]; answers: Record<string, Answer>; stack: string[]; locale: Locale; t: ProjectStrings }) {
  const notYet = notYetKeys(groups, answers);
  const send = () => {
    queueForReview(notYet.map((key) => questionCardId(key.split("/")[1])));
    toast.success(t.addedToReview(notYet.length), { action: { label: t.openReview, onClick: () => window.location.assign(localePath(locale, "/interview/review/")) } });
  };
  return (
    <div className="mt-8 grid grid-cols-1 gap-4 border border-border bg-card p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <Stat value={counts.total} label={t.matched} />
          <Stat value={counts.ok} label={t.canAnswer} className="text-success" />
          <Stat value={counts.no} label={t.notYet} className="text-warning" />
          <Stat value={counts.unmarked} label={t.unmarked} />
        </div>
        <Bar value={counts.ok} max={counts.total} className="h-2" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={send} disabled={notYet.length === 0}>
          <Repeat />
          {t.toReview(notYet.length)}
        </Button>
        <Link href={localePath(locale, "/interview/mock/")} className={buttonVariants({ variant: "outline" })}>
          <Mic />
          {t.mock}
        </Link>
        {stack.length > 0 && <ShareStackButton locale={locale} stack={stack} count={counts.total} />}
      </div>
    </div>
  );
}

function Stat({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <span>
      <span className={cn("text-stat tabular-nums", className)}>{value}</span> <span className="text-caption text-muted-foreground">{label}</span>
    </span>
  );
}

function GroupHeader({ group, t }: { group: QuestionGroup; t: ProjectStrings }) {
  const isStory = group.id === STORY_GROUP;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="grid size-8 place-items-center border border-border bg-card">{isStory ? <FolderGit2 className="size-4 text-foreground" aria-hidden="true" /> : <TechLogo id={group.id} size={18} />}</span>
      <h2 className="text-subhead text-foreground">{isStory ? t.storyGroup : techName(group.id)}</h2>
      <span className="ml-auto flex w-full items-center gap-3 sm:w-56">
        <span className="flex-1">
          <Bar value={group.ok} max={group.items.length} />
        </span>
        <span className="text-meta text-muted-foreground tabular-nums">
          {group.ok}/{group.items.length}
        </span>
      </span>
    </div>
  );
}

function GroupSection({ group, data, isPro, locale, t, hideHeader }: { group: QuestionGroup; data: DossierData; isPro: boolean; locale: Locale; t: ProjectStrings; hideHeader?: boolean }) {
  const [isExpanded, setExpanded] = useState(false);
  const isStory = group.id === STORY_GROUP;
  const rows = isPro && !isStory && !isExpanded ? group.visible.slice(0, PRO_PREVIEW) : group.visible;
  const hidden = group.visible.length - rows.length;
  return (
    <section className="grid gap-3" aria-label={isStory ? t.storyGroup : techName(group.id)}>
      {!hideHeader && <GroupHeader group={group} t={t} />}
      {isStory && <p className="text-desc text-muted-foreground">{t.storyGroupLead}</p>}
      <ul className="divide-y divide-border border-y border-border">
        {rows.map((item, index) => (
          <QuestionRow key={item.key} item={item} note={isStory ? storyNote(data, index, t) : undefined} locale={locale} t={t} />
        ))}
        {group.locked > 0 && (
          <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-3">
            <span className="flex items-center gap-2 text-ui text-muted-foreground">
              <LockKeyhole className="size-4" aria-hidden="true" />
              {t.locked(group.locked, techName(group.id))}
            </span>
            <Link href={localePath(locale, "/me/pro/")} className="inline-flex min-h-6 items-center gap-1 text-ui font-semibold text-primary hover:underline">
              {t.unlock}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </li>
        )}
        {(hidden > 0 || (isExpanded && group.visible.length > PRO_PREVIEW)) && (
          <li className="py-2.5 sm:px-3">
            <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={isExpanded} className="inline-flex min-h-6 items-center gap-1 text-ui font-semibold text-primary hover:underline">
              {isExpanded ? t.less : t.more_(hidden)}
              <ChevronDown className={cn("size-4 transition-transform", isExpanded && "rotate-180")} aria-hidden="true" />
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

// Năm câu Kể về dự án ứng với ô 1+2, 3, 4, 5, 6: "Đã viết ở Kể dự án" khi ô tương ứng có chữ.
function storyNote(data: DossierData, index: number, t: ProjectStrings) {
  const fields = index === 0 ? [STORY_FIELDS[0], STORY_FIELDS[1]] : [STORY_FIELDS[index + 1]];
  return fields.every((field) => field && isFieldFilled(data, field)) ? t.writtenInStory : undefined;
}

function QuestionRow({ item, note, locale, t }: { item: QuestionItem; note?: string; locale: Locale; t: ProjectStrings }) {
  const { data, update, readOnly } = useDossier();
  const progress = useProgress();
  const isHydrated = useHydrated();
  const status = data.answers[item.key];
  const box = isHydrated ? progress.cards?.[questionCardId(item.slug)]?.box : undefined;
  const set = (answer: Answer) =>
    update((current) => {
      const answers = { ...current.answers };
      if (answers[item.key] === answer) delete answers[item.key];
      else answers[item.key] = answer;
      return { ...current, answers };
    });
  const meta = note ?? (box ? t.inReview(box) : undefined);
  return (
    <li className="flex flex-col gap-2 py-3 hover:bg-item-hover sm:flex-row sm:items-center sm:gap-4 sm:px-3">
      <span className="min-w-0 flex-1">
        <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} className="line-clamp-2 text-nav text-nav-foreground hover:text-foreground">
          {item.title}
        </Link>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <LevelMeter level={item.level} label={t.levels[item.level]} />
          {item.isPro && <span className="inline-flex h-5 shrink-0 items-center rounded-sm bg-primary-light px-1.5 text-tag text-primary">Pro</span>}
          {meta && <span className="text-meta text-muted-foreground">{meta}</span>}
        </span>
      </span>
      <span className="inline-flex shrink-0" role="group" aria-label={item.title}>
        {(["ok", "no"] as const).map((answer, index) => {
          const isOn = status === answer;
          const Icon = answer === "ok" ? Check : X;
          return (
            <button
              key={answer}
              type="button"
              aria-pressed={isOn}
              disabled={readOnly}
              onClick={() => set(answer)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 border px-2.5 text-tag disabled:opacity-60",
                index > 0 && "-ml-px",
                isOn ? (answer === "ok" ? "relative z-10 border-success/50 bg-success-bg text-success" : "relative z-10 border-warning/50 bg-warning-bg text-warning") : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {answer === "ok" ? t.ok : t.no}
            </button>
          );
        })}
      </span>
    </li>
  );
}

function OtherTechs({ groups, data, isPro, locale, t }: { groups: QuestionGroup[]; data: DossierData; isPro: boolean; locale: Locale; t: ProjectStrings }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <section className="grid gap-2" aria-label={t.otherTechs}>
      <p className="text-label text-muted-foreground">{t.otherTechs}</p>
      <ul className="divide-y divide-border border-y border-border">
        {groups.map((group) => {
          const isOpen = openId === group.id;
          return (
            <li key={group.id}>
              <button type="button" onClick={() => setOpenId(isOpen ? null : group.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 py-3 text-left hover:bg-item-hover sm:px-3">
                <TechLogo id={group.id} size={18} />
                <span className="flex-1 text-ui font-semibold">{techName(group.id)}</span>
                <span className="text-meta text-muted-foreground tabular-nums">
                  {group.ok}/{group.items.length}
                </span>
                <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} aria-hidden="true" />
              </button>
              {isOpen && (
                <div className="pb-4 sm:px-3">
                  <GroupSection group={group} data={data} isPro={isPro} locale={locale} t={t} hideHeader />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
