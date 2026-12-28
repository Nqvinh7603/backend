"use client";

import { BookOpen, ChevronDown, Flag, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { PageStage, StageBody, StagePage } from "@/components/page-stage";
import { coverOfGroup } from "@/features/interview/group-cover";
import { groupOfTopic, INTERVIEW_GROUPS } from "@/features/interview/groups";
import { JdRow } from "@/features/jd/jd-row";
import { formatVnd } from "@/features/pro/types";
import { offerEnd, usePlanOffer } from "@/features/pro/use-plan-offer";
import { formatDay } from "@/lib/date-picker";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { deletePlan, fetchPlan, savePlan, tickItem } from "./api";
import { addDays, dayMinutes, daysLeft, interviewDateProblem, lockedQuestions, MAX_DAYS, TARGET_LEVELS, todayOf, vietnamToday, withTick, type NotebookPageRef, type PlanDay, type PlanEntry, type PlanView, type TargetLevel } from "./plan";
import { planStrings, type PlanStrings } from "./strings";
import "@/features/notebook/book-colors.css";
import "./plan.css";

// Trang sổ tay hiển thị được: tên cuốn, tên trang và giá (đọc từ features/notebook ở server, khoá "notebook/page").
export type PageInfo = { notebook: string; page: string; priceLabel: string };

// Gói mời ở lộ trình có câu khoá: Pro 3 tháng, giá đang bán lấy từ API (tới 23/12/2026 mọi người mua đều chọn gói này, chưa ai mua
// Pro 7 ngày). Pro 7 ngày là link phụ.
const PRO_PLAN = "PRO_3M";
const PRO_WEEK_HREF = "/me/pro/?plan=PRO_7D";

type Props = {
  locale: Locale;
  topics: { id: string; title: string }[];
  notebookPages: NotebookPageRef[];
  pageInfo: Record<string, PageInfo>;
};

// /me/plan/: chưa có lộ trình thì là form (ngày phỏng vấn, cấp độ, chủ đề); có rồi thì phần Hôm nay, dải ngày và cả lộ trình.
// "Hôm nay" chỉ đọc đồng hồ trong effect (Next dựng sẵn trang: không gọi Date ở lúc render).
export function PlanScreen({ locale, topics, notebookPages, pageInfo }: Props) {
  const t = planStrings(locale);
  const [plan, setPlan] = useState<PlanView | null | undefined>(undefined);
  const [today, setToday] = useState("");
  const [isEditing, setEditing] = useState(false);
  const [hasLoadError, setLoadError] = useState(false);
  const titles = Object.fromEntries(topics.map((topic) => [topic.id, topic.title]));
  const locked = !plan || plan.pro ? 0 : lockedQuestions(plan);
  const offer = usePlanOffer(locale, PRO_PLAN, locked > 0);

  useEffect(() => {
    fetchPlan().then(
      (value) => {
        setToday(vietnamToday(new Date()));
        setPlan(value);
      },
      () => setLoadError(true),
    );
  }, []);

  const isForm = plan === null || (isEditing && Boolean(plan));

  if (hasLoadError || plan === undefined || !today || isForm || !plan) {
    return (
      <StagePage className="pl">
        {/* Đang tải thì số trong ô ngày còn ẩn, thẻ đã đúng cỡ nên lúc có lộ trình không gì xê dịch. */}
        <PageStage key="blank" labelledBy="plan-title" aside={<Runway days={BLANK_DAYS} t={t} isHidden={!hasLoadError && !isForm} />} className="pl-stage">
          <h1 id="plan-title" className="ps-title">
            {t.title}
          </h1>
          <p className="ps-text">{t.lead}</p>
        </PageStage>
        <StageBody key="blank-body">
          {hasLoadError ? (
            <p role="alert" className="text-ui text-destructive">
              {t.loadError}
            </p>
          ) : isForm && today ? (
            <>
              <JdRow locale={locale} className="mb-8" />
              <PlanForm
                locale={locale}
                t={t}
                today={today}
                topics={topics}
                initial={plan ?? null}
                onCancel={plan ? () => setEditing(false) : undefined}
                onSaved={(next) => {
                  setPlan(next);
                  setEditing(false);
                }}
                notebookPages={notebookPages}
              />
            </>
          ) : (
            <div aria-busy className="h-[60vh]" />
          )}
        </StageBody>
      </StagePage>
    );
  }

  async function toggle(item: PlanEntry, done: boolean) {
    setPlan((current) => (current ? withTick(current, item.id, done) : current));
    try {
      await tickItem(item.id, done);
    } catch {
      setPlan((current) => (current ? withTick(current, item.id, !done) : current));
    }
  }

  async function remove() {
    if (!window.confirm(t.removeConfirm)) return;
    await deletePlan().then(() => setPlan(null), () => setLoadError(true));
  }

  const left = daysLeft(plan, today);
  const current = todayOf(plan);
  const rowProps = { locale, t, titles, pageInfo, onToggle: toggle };

  // Số lớn: còn mấy ngày. Đúng hôm phỏng vấn hoặc đã qua thì nói bằng chữ.
  const isCounting = left > 0;
  return (
    <StagePage className="pl">
      <PageStage key="plan" labelledBy="plan-title" aside={<Runway days={plan.plan} today={plan.today} t={t} label={t.dayLabel} total={plan.days} />} className="pl-stage">
        <h1 id="plan-title" className="text-subhead">
          {t.interviewOn(formatDay(plan.interviewDate, locale))}
        </h1>
        <p className="pl-big">
          <span className="ps-big inline-block first-letter:uppercase" data-word={!isCounting || undefined}>
            {isCounting ? left : t.daysLeft(left)}
          </span>
          {isCounting && <span className="ps-unit">{t.daysUnit(left)}</span>}
        </p>
        <p className="ps-text tabular-nums">
          {t.levels[plan.level]}. {t.progress(plan.done, plan.total)}.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setEditing(true)}>
            {t.change}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void remove()}>
            {t.remove}
          </Button>
        </div>
      </PageStage>
      <StageBody key="plan-body">
        <div className="pl-top">
          <section aria-labelledby="plan-today" className="pl-today">
            <div className="pl-today-head">
              <h2 id="plan-today" className="text-heading">
                {t.today}
              </h2>
              {current && (
                <p className="text-ui text-muted-foreground tabular-nums">
                  {t.dayLabel(current.day, plan.days)}
                  {current.items.length > 0 && `, ${t.minutes(dayMinutes(current))}`}
                </p>
              )}
            </div>
            <div className="pl-today-body">
              {plan.today === 0 && <p className="text-lead text-foreground">{t.beforeStart}</p>}
              {plan.today > plan.days && <p className="text-lead text-foreground">{left < 0 ? t.past : t.finished}</p>}
              {current && current.items.length === 0 && <p className="text-lead text-foreground">{plan.total === 0 ? t.empty : t.restDay}</p>}
              {current && current.items.length > 0 && (
                <ul className="divide-y divide-border">
                  {current.items.map((item) => (
                    <PlanRow key={item.id} item={item} {...rowProps} />
                  ))}
                </ul>
              )}
            </div>
          </section>
          <div className="pl-aside grid content-start gap-3.5">
            <section className="pl-side">
              <p className="text-lead text-foreground">{plan.weakTopics.length > 0 ? t.weakFirst(plan.weakTopics.map((id) => titles[id] ?? id).join(", ")) : t.noLevelTest}</p>
              {plan.weakTopics.length === 0 && (
                <Link href={localePath(locale, "/level-test/")} className="mt-2 inline-flex min-h-11 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
                  {t.takeTest}
                </Link>
              )}
            </section>
            {locked > 0 && (
              <section aria-labelledby="plan-pro" className="pl-side" data-offer>
                <h2 id="plan-pro" className="text-subhead text-foreground">
                  {t.proTitle(locked)}
                </h2>
                <p className="mt-1 text-lead text-pretty text-foreground">{t.proBody}</p>
                {/* Giá tới sau trang một nhịp: giữ sẵn một dòng. */}
                <p className="mt-2 min-h-6 text-lead font-semibold text-foreground tabular-nums">{offer && t.proPrice(formatVnd(offer.price), offerEnd(offer))}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
                  <Button asChild>
                    <Link href={localePath(locale, `/me/pro/?plan=${PRO_PLAN}`)}>
                      {t.proCta(plan.plan.reduce((sum, day) => sum + day.items.filter((item) => item.kind === "question").length, 0))}
                    </Link>
                  </Button>
                  <Link href={localePath(locale, PRO_WEEK_HREF)} className="inline-flex min-h-11 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
                    {t.proWeek}
                  </Link>
                </div>
              </section>
            )}
          </div>
          <section aria-labelledby="plan-all" className="pl-all">
            <h2 id="plan-all" className="text-heading text-foreground">
              {t.wholePlan}
            </h2>
            <ol className="pl-days">
              {plan.plan.map((day) => (
                <DayBlock key={day.day} day={day} plan={plan} {...rowProps} />
              ))}
            </ol>
          </section>
        </div>
      </StageBody>
    </StagePage>
  );
}

const BLANK_DAYS: PlanDay[] = Array.from({ length: 13 }, (_, index) => ({ day: index + 1, date: "", items: [] }));

// Đường tới ngày phỏng vấn: mỗi ngày một ô, mực dâng theo phần đã xong, hôm nay viền amber, cuối đường là lá cờ. Chưa có lộ trình thì
// các ô để nhạt.
function Runway({ days, today, total, t, label, isHidden }: { days: PlanDay[]; isHidden?: boolean; today?: number; total?: number; t: PlanStrings; label?: PlanStrings["dayLabel"] }) {
  return (
    <ol className={cn("pl-run", isHidden && "[&>li]:invisible")} aria-label={t.wholePlan} aria-hidden={!label || undefined}>
      {days.map((day) => {
        const done = day.items.filter((item) => item.done).length;
        return (
          <li key={day.day} data-today={day.day === today || undefined} data-blank={day.items.length === 0 || undefined}>
            {label && <span className="sr-only">{`${label(day.day, total ?? days.length)}: ${done}/${day.items.length}`}</span>}
            <span className="pl-ink" style={{ transform: `translateY(${day.items.length ? (1 - done / day.items.length) * 100 : 100}%)` }} aria-hidden="true" />
            <span className="pl-day" aria-hidden="true">
              {day.day}
            </span>
          </li>
        );
      })}
      <li className="pl-goal">
        <Flag aria-hidden="true" />
      </li>
    </ol>
  );
}

type RowProps = { locale: Locale; t: PlanStrings; titles: Record<string, string>; pageInfo: Record<string, PageInfo>; onToggle: (item: PlanEntry, done: boolean) => void };

function DayBlock({ day, plan, ...rowProps }: { day: PlanDay; plan: PlanView } & RowProps) {
  const { t, locale } = rowProps;
  const done = day.items.filter((item) => item.done).length;
  return (
    <li>
      {/* Việc hôm nay đã nằm ở khối đầu trang nên các ngày đều gập; chưa tới ngày đầu thì mở sẵn ngày 1. */}
      <details className="pl-block group" open={plan.today < 1 && day.day === 1} data-today={day.day === plan.today || undefined} data-done={(day.items.length > 0 && done === day.items.length) || undefined}>
        <summary className="pl-block-head">
          <h3 className="flex-1 text-subhead tabular-nums">
            {t.dayNumber(day.day)} <span className="text-ui font-medium">{day.day === plan.today ? t.today : formatDay(day.date, locale)}</span>
          </h3>
          {day.items.length > 0 && <span className="text-ui font-semibold tabular-nums">{`${done}/${day.items.length}`}</span>}
          <ChevronDown className="size-5 self-center transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        {day.items.length === 0 ? (
          <p className="px-4 py-3 text-desc text-foreground">{t.restDay}</p>
        ) : (
          <ul className="divide-y divide-border px-4">
            {day.items.map((item) => (
              <PlanRow key={item.id} item={item} {...rowProps} />
            ))}
          </ul>
        )}
      </details>
    </li>
  );
}

// Chấm màu của nhóm chủ đề, để thấy ngay mỗi ngày trộn những mảng nào.
function TopicDot({ topic }: { topic: string }) {
  return <span data-nb-book={coverOfGroup(groupOfTopic(topic)?.id ?? "")} className="mt-1.5 size-2.5 shrink-0 rounded-full bg-(--tech)" aria-hidden="true" />;
}

function PlanRow({ item, locale, t, titles, pageInfo, onToggle }: { item: PlanEntry } & RowProps) {
  const id = `plan-item-${item.id}`;
  if (item.kind === "notebook") {
    const info = pageInfo[`${item.notebook}/${item.page}`];
    if (!info) return null;
    const href = localePath(locale, `/notebooks/${item.notebook}/${item.locked ? "" : `#${item.page}`}`);
    return (
      <li className="flex items-start gap-3 py-3">
        <Checkbox id={id} checked={item.done} onCheckedChange={(value) => onToggle(item, value === true)} aria-label={t.markDone} className="mt-0.5" />
        <TopicDot topic={item.topic} />
        <div className="min-w-0 flex-1">
          <Link href={href} prefetch={false} className="text-nav text-nav-foreground hover:text-primary">
            <BookOpen aria-hidden className="mr-1.5 inline size-4 align-[-3px] text-muted-foreground" />
            {t.notebookPage}: {info.notebook}, {info.page}
          </Link>
          {item.locked && (
            <Link href={href} prefetch={false} className="mt-1 flex items-center gap-1 text-meta font-semibold text-primary hover:underline">
              <LockKeyhole aria-hidden className="size-3.5" />
              {t.notebookLocked(info.priceLabel)}
            </Link>
          )}
        </div>
      </li>
    );
  }
  const title = (locale === "vi" ? item.titleVi : item.titleEn) ?? item.titleVi ?? item.slug ?? "";
  return (
    <li className="flex items-start gap-3 py-3">
      <Checkbox id={id} checked={item.done} onCheckedChange={(value) => onToggle(item, value === true)} aria-label={t.markDone} className="mt-0.5" />
        <TopicDot topic={item.topic} />
      <div className="min-w-0 flex-1">
        <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} prefetch={false} className={cn("text-nav hover:text-primary", item.done ? "text-muted-foreground line-through" : "text-nav-foreground")}>
          {title}
        </Link>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-meta text-muted-foreground">
          <span>{titles[item.topic] ?? item.topic}</span>
          {item.level && <span className="capitalize">{item.level === "mid" ? "Middle" : item.level}</span>}
          {item.locked && (
            <span className="inline-flex items-center gap-1 text-foreground">
              <LockKeyhole aria-hidden className="size-3.5" />
              {item.access === "max" ? t.maxOnly : item.access === "pro_only" ? t.proOnly : t.locked}
            </span>
          )}
        </p>
      </div>
    </li>
  );
}

type FormProps = {
  locale: Locale;
  t: PlanStrings;
  today: string;
  topics: { id: string; title: string }[];
  initial: PlanView | null;
  notebookPages: NotebookPageRef[];
  onCancel?: () => void;
  onSaved: (plan: PlanView) => void;
};

function PlanForm({ locale, t, today, topics, initial, notebookPages, onCancel, onSaved }: FormProps) {
  const [date, setDate] = useState(initial && initial.interviewDate > today ? initial.interviewDate : "");
  const [level, setLevel] = useState<TargetLevel | null>(initial?.level ?? null);
  const [focus, setFocus] = useState<string[]>(initial?.focusTopics ?? []);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const dateProblem = interviewDateProblem(date, today);
    if (dateProblem) {
      setProblem(t.dateProblems[dateProblem]);
      return;
    }
    setProblem(null);
    setSaving(true);
    try {
      onSaved(await savePlan({ interviewDate: date, level, topics: focus, notebooks: notebookPages }));
    } catch {
      setProblem(t.saveError);
    } finally {
      setSaving(false);
    }
  }

  const toggleTopic = (id: string, isOn: boolean) => setFocus((current) => (isOn ? [...current, id] : current.filter((topic) => topic !== id)));

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-8" noValidate>
      <h2 className="text-heading text-foreground">{initial ? t.editTitle : t.formTitle}</h2>
      <div className="grid max-w-sm gap-2">
        <label htmlFor="plan-date" className="text-ui font-semibold text-foreground">
          {t.date}
        </label>
        <DatePicker id="plan-date" value={date} onChange={setDate} locale={locale} min={addDays(today, 1)} max={addDays(today, MAX_DAYS)} placeholder={t.datePlaceholder} isClearable={false} />
        <p className="text-meta text-muted-foreground">{t.dateHint}</p>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-ui font-semibold text-foreground">{t.level}</legend>
        <div className="flex flex-wrap gap-2">
          {[null, ...TARGET_LEVELS].map((value) => (
            <Button key={value ?? "auto"} type="button" variant="outline" className={cn(level === value && "border-primary bg-primary-light text-primary hover:bg-primary-light hover:text-primary")} aria-pressed={level === value} onClick={() => setLevel(value)}>
              {value ? t.levels[value] : t.levelAuto}
            </Button>
          ))}
        </div>
        {level === null && <p className="text-meta text-muted-foreground">{t.levelAutoHint}</p>}
      </fieldset>
      {/* Phần tuỳ chọn gập lại để nút lập lộ trình nằm ngay dưới hai mục bắt buộc. */}
      <details className="group" open={Boolean(initial && initial.focusTopics.length > 0)}>
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-ui font-semibold text-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
          {t.topics}
          <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <p className="mb-3 text-meta text-muted-foreground">{t.topicsHint}</p>
        <div className="pl-groups" role="group" aria-label={t.topics}>
          {INTERVIEW_GROUPS.map((group) => (
            <div key={group.id} data-nb-book={coverOfGroup(group.id)} className="pl-group">
              <p className="pl-group-name">{group.title[locale]}</p>
              {topics
                .filter((topic) => group.topics.includes(topic.id))
                .map((topic) => (
                  <label key={topic.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-ui text-foreground">
                    <Checkbox checked={focus.includes(topic.id)} onCheckedChange={(value) => toggleTopic(topic.id, value === true)} />
                    {topic.title}
                  </label>
                ))}
            </div>
          ))}
        </div>
      </details>
      {problem && (
        <p role="alert" className="text-ui text-destructive">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={isSaving}>
          {isSaving ? t.saving : initial ? t.regenerate : t.submit}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t.cancel}
          </Button>
        )}
      </div>
    </form>
  );
}
