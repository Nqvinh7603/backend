"use client";

import { ArrowRight, FileCode2, FolderGit2, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/features/auth/current-user";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale } from "@/lib/i18n";
import type { StackItem } from "./document";
import { browserStores, FROM_TRY, saveDraft } from "./handoff";
import { TechChip } from "./parts";
import { PasteWindow, usePastedFiles } from "./paste-files";
import { loadQuestionMap, type QuestionItem, type QuestionMap } from "./questions";
import { ShareStackButton } from "./share-dialog";
import { projectStrings, type ProjectStrings } from "./strings";
import { buildTeaser, type Teaser, type TeaserGroup } from "./teaser";
import { TechLogo, techName } from "./tech-logo";
import { TRY_SAMPLE, tryStrings, type TryStrings } from "./try-strings";

// Bản thử cho khách (/projects/try/, 07/12/2026): dán file → stack nhận ra ngay trong trình duyệt → tổng số câu sẽ bị hỏi,
// nhóm theo công nghệ, chỉ 5 câu đầu đọc được (teaser.ts), phần còn lại mờ + lời mời tạo tài khoản. Bấm mời thì stack
// (chỉ mã công nghệ) được cất vào storage (handoff.ts) để "Thêm dự án" điền sẵn sau khi đăng ký. Trang tĩnh, mọi trạng
// thái ở trình duyệt, nên CDN giữ HTML được.
const OPEN_GROUPS = 4;
const BLURRED_ROWS = 2;
const CTA_ID = "try-cta";

export function TryProjectPage({ locale }: { locale: Locale }) {
  const t = tryStrings(locale);
  const pt = projectStrings(locale);
  const pasted = usePastedFiles();
  const [map, setMap] = useState<QuestionMap | null>(null);
  useEffect(() => {
    loadQuestionMap().then(setMap, () => undefined);
  }, []);

  const stack: StackItem[] = useMemo(() => pasted.detected.map((tech) => (tech.version ? { id: tech.id, ver: tech.version } : { id: tech.id })), [pasted.detected]);
  const ids = useMemo(() => stack.map((item) => item.id), [stack]);
  const teaser = useMemo(() => (map && ids.length ? buildTeaser(map, ids, locale) : null), [map, ids, locale]);
  const hasQuestions = Boolean(teaser && teaser.groups.length > 0);
  const handOff = () => saveDraft(browserStores(), { stack, name: pasted.detectedName });

  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <p className="text-label text-primary">{t.crumb}</p>
        <h1 className="text-title-sm text-balance text-foreground sm:text-title">{t.title}</h1>
        <p className="max-w-3xl text-lead text-muted-foreground">{t.lead}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <button type="button" onClick={() => pasted.load(TRY_SAMPLE.files)} className={buttonVariants({ variant: "outline" })}>
            <FileCode2 />
            {t.useSample}
          </button>
          <span className="text-meta text-muted-foreground">{t.sampleHint}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        <PasteWindow state={pasted} t={{ ...pt, tabsLabel: pt.stackFound, privacy: t.privacy }} height="h-[260px] lg:h-[340px]" />

        <div className="grid min-w-0 gap-5 border border-border bg-card p-5 lg:sticky lg:top-20" aria-live="polite">
          {stack.length === 0 ? (
            <div className="flex flex-col items-center gap-2 border border-dashed border-border-strong px-4 py-10 text-center">
              <span className="text-ui font-semibold">{t.emptyTitle}</span>
              <span className="text-desc text-muted-foreground">{t.emptyLead}</span>
              <button type="button" onClick={() => pasted.load(TRY_SAMPLE.files)} className="mt-1 inline-flex min-h-6 items-center text-ui font-semibold text-primary hover:underline">
                {t.useSample}
              </button>
            </div>
          ) : !teaser ? (
            <Skeleton className="h-40" />
          ) : (
            <>
              <div className="grid gap-1">
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="text-display font-bold text-primary tabular-nums">{teaser.total}</span>
                  <span className="text-subhead text-foreground">{t.countLabel}</span>
                </p>
                <p className="text-desc text-muted-foreground">{hasQuestions ? t.countLead(teaser.groups.length, teaser.visibleCount) : t.noMatch}</p>
              </div>
              <div className="grid gap-2">
                <p className="text-label text-muted-foreground">{t.stackFound(stack.length)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {stack.map((item) => (
                    <TechChip key={item.id} item={item} t={pt} />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-border pt-5">
                <CtaLink locale={locale} t={t} onClick={handOff} />
                {hasQuestions && <ShareStackButton locale={locale} stack={ids} count={teaser.total} />}
              </div>
            </>
          )}
        </div>
      </div>

      {teaser && hasQuestions && <TeaserList teaser={teaser} locale={locale} t={t} pt={pt} onHandOff={handOff} />}
    </div>
  );
}

function ctaHref(locale: Locale, isMember: boolean) {
  const next = localePath(locale, `/me/projects/new/?from=${FROM_TRY}`);
  return isMember ? next : `${localePath(locale, "/signup/")}?next=${encodeURIComponent(next)}`;
}

function CtaLink({ locale, t, onClick, size }: { locale: Locale; t: TryStrings; onClick: () => void; size?: "lg" }) {
  const { user } = useCurrentUser();
  return (
    <a href={ctaHref(locale, Boolean(user))} onClick={onClick} className={buttonVariants({ size })}>
      {user ? t.ctaMember : t.ctaSignup}
      <ArrowRight />
    </a>
  );
}

function TeaserList({ teaser, locale, t, pt, onHandOff }: { teaser: Teaser; locale: Locale; t: TryStrings; pt: ProjectStrings; onHandOff: () => void }) {
  const { user } = useCurrentUser();
  const open = teaser.groups.slice(0, OPEN_GROUPS);
  const rest = teaser.groups.slice(OPEN_GROUPS);
  return (
    <div className="grid gap-10">
      {open.map((group) => (
        <GroupBlock key={group.id} group={group} locale={locale} t={t} pt={pt} />
      ))}
      {(rest.length > 0 || teaser.story > 0) && (
        <ul className="divide-y divide-border border-y border-border">
          {rest.map((group) => (
            <LockedLine key={group.id} icon={<TechLogo id={group.id} size={18} />} title={techName(group.id)} count={group.total} />
          ))}
          {teaser.story > 0 && <LockedLine icon={<FolderGit2 className="size-[18px] text-foreground" aria-hidden="true" />} title={t.storyTitle} lead={t.storyLead(teaser.story)} count={teaser.story} />}
        </ul>
      )}

      <section id={CTA_ID} className="grid gap-4 border border-border bg-card p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="flex items-start gap-3">
          <LockKeyhole className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="grid gap-1">
            <h2 className="text-subhead text-foreground">{t.ctaTitle}</h2>
            <p className="max-w-2xl text-desc text-muted-foreground">{t.ctaLead}</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 lg:items-end">
          <CtaLink locale={locale} t={t} onClick={onHandOff} size="lg" />
          {!user && (
            <a href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, `/me/projects/new/?from=${FROM_TRY}`))}`} onClick={onHandOff} className="inline-flex min-h-6 items-center text-ui text-muted-foreground hover:text-foreground hover:underline">
              {t.ctaLogin}
            </a>
          )}
        </div>
      </section>
    </div>
  );
}

function GroupBlock({ group, locale, t, pt }: { group: TeaserGroup; locale: Locale; t: TryStrings; pt: ProjectStrings }) {
  const blurred = group.locked.slice(0, BLURRED_ROWS);
  return (
    <section className="grid gap-3" aria-label={techName(group.id)}>
      <div className="flex items-center gap-3">
        <span className="grid size-8 place-items-center border border-border bg-card">
          <TechLogo id={group.id} size={18} />
        </span>
        <h2 className="text-subhead text-foreground">{techName(group.id)}</h2>
        <span className="ml-auto text-meta text-muted-foreground tabular-nums">{group.total}</span>
      </div>
      <ul className="divide-y divide-border border-y border-border">
        {group.visible.map((item) => (
          <VisibleRow key={item.key} item={item} locale={locale} pt={pt} />
        ))}
        {blurred.map((item) => (
          <li key={item.key} className="pointer-events-none py-3 select-none sm:px-3" aria-hidden="true">
            <span className="block line-clamp-1 text-nav text-nav-foreground blur-[5px]">{item.title}</span>
            <span className="mt-1 block h-3 w-24 bg-muted blur-[2px]" />
          </li>
        ))}
        {group.locked.length > 0 && (
          <li className="py-3 sm:px-3">
            <a href={`#${CTA_ID}`} className="inline-flex min-h-6 items-center gap-2 text-ui text-muted-foreground hover:text-foreground">
              <LockKeyhole className="size-4" aria-hidden="true" />
              {t.lockedMore(group.locked.length, techName(group.id))}
              <ArrowRight className="size-4 text-primary" aria-hidden="true" />
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}

function VisibleRow({ item, locale, pt }: { item: QuestionItem; locale: Locale; pt: ProjectStrings }) {
  return (
    <li className="py-3 hover:bg-item-hover sm:px-3">
      <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} className="line-clamp-2 text-nav text-nav-foreground hover:text-foreground">
        {item.title}
      </Link>
      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <LevelMeter level={item.level} label={pt.levels[item.level]} />
        {item.isPro && <span className="inline-flex h-5 shrink-0 items-center rounded-sm bg-primary-light px-1.5 text-tag text-primary">Pro</span>}
      </span>
    </li>
  );
}

function LockedLine({ icon, title, lead, count }: { icon: React.ReactNode; title: string; lead?: string; count: number }) {
  return (
    <li>
      <a href={`#${CTA_ID}`} className="flex items-center gap-3 py-3 hover:bg-item-hover sm:px-3">
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block text-ui font-semibold text-foreground">{title}</span>
          {lead && <span className="block text-desc text-muted-foreground">{lead}</span>}
        </span>
        <span className="text-meta text-muted-foreground tabular-nums">{count}</span>
        <LockKeyhole className="size-4 text-muted-foreground" aria-hidden="true" />
      </a>
    </li>
  );
}
