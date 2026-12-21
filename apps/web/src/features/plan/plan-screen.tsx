"use client";

import { ArrowRight, BookOpen, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Progress } from "@/components/ui/progress";
import { formatDay } from "@/lib/date-picker";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { deletePlan, fetchPlan, savePlan, tickItem } from "./api";
import { addDays, dayMinutes, daysLeft, interviewDateProblem, lockedQuestions, MAX_DAYS, percentDone, TARGET_LEVELS, todayOf, vietnamToday, withTick, type NotebookPageRef, type PlanDay, type PlanEntry, type PlanView, type TargetLevel } from "./plan";
import { planStrings, type PlanStrings } from "./strings";

// Trang sổ tay hiển thị được: tên cuốn, tên trang và giá (đọc từ features/notebook ở server, khoá "notebook/page").
export type PageInfo = { notebook: string; page: string; priceLabel: string };

// Gói Pro 7 ngày (PRO_7D, 19.000đ): vừa một tuần ôn cấp tốc.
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

  useEffect(() => {
    fetchPlan().then(
      (value) => {
        setToday(vietnamToday(new Date()));
        setPlan(value);
      },
      () => setLoadError(true),
    );
  }, []);

  if (hasLoadError) {
    return (
      <p role="alert" className="text-ui text-destructive">
        {t.loadError}
      </p>
    );
  }
  if (plan === undefined || !today) return <div aria-busy className="h-40 border border-border bg-card" />;

  if (plan === null || isEditing) {
    return (
      <PlanForm
        locale={locale}
        t={t}
        today={today}
        topics={topics}
        initial={plan}
        onCancel={plan ? () => setEditing(false) : undefined}
        onSaved={(next) => {
          setPlan(next);
          setEditing(false);
        }}
        notebookPages={notebookPages}
      />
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
  const locked = plan.pro ? 0 : lockedQuestions(plan);
  const rowProps = { locale, t, titles, pageInfo, onToggle: toggle };

  return (
    <div className="grid gap-6">
      <section aria-labelledby="plan-summary" className="border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="plan-summary" className="text-subhead text-foreground">
              {t.interviewOn(formatDay(plan.interviewDate, locale))}
            </h2>
            <p className="mt-1 text-ui text-muted-foreground">
              {t.levels[plan.level]}, {t.daysLeft(left)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
              {t.change}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => void remove()}>
              {t.remove}
            </Button>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Progress value={percentDone(plan)} aria-label={t.progress(plan.done, plan.total)} className="h-1.5" />
          <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{t.progress(plan.done, plan.total)}</span>
        </div>
        <DayStrip plan={plan} t={t} />
        <p className="mt-4 text-desc text-muted-foreground">
          {plan.weakTopics.length > 0 ? t.weakFirst(plan.weakTopics.map((id) => titles[id] ?? id).join(", ")) : t.noLevelTest}{" "}
          {plan.weakTopics.length === 0 && (
            <Link href={localePath(locale, "/level-test/")} className="font-semibold text-primary hover:underline">
              {t.takeTest}
            </Link>
          )}
        </p>
      </section>

      {locked > 0 && (
        <section aria-labelledby="plan-pro" className="flex flex-wrap items-center justify-between gap-3 border border-primary/30 bg-primary-light p-5">
          <div className="min-w-0">
            <h2 id="plan-pro" className="text-item text-foreground">
              {t.proTitle(locked)}
            </h2>
            <p className="mt-1 text-desc text-muted-foreground">{t.proBody}</p>
          </div>
          <Button asChild>
            <Link href={localePath(locale, PRO_WEEK_HREF)}>
              {t.proCta}
              <ArrowRight />
            </Link>
          </Button>
        </section>
      )}

      <section aria-labelledby="plan-today" className="border border-border bg-card p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="plan-today" className="text-subhead text-foreground">
            {t.today}
            {current && <span className="ml-2 text-ui font-normal text-muted-foreground">{t.dayLabel(current.day, plan.days)}</span>}
          </h2>
          {current && current.items.length > 0 && <span className="text-meta text-muted-foreground">{t.minutes(dayMinutes(current))}</span>}
        </div>
        {plan.today === 0 && <p className="mt-3 text-desc text-muted-foreground">{t.beforeStart}</p>}
        {plan.today > plan.days && <p className="mt-3 text-desc text-muted-foreground">{t.finished}</p>}
        {current && current.items.length === 0 && <p className="mt-3 text-desc text-muted-foreground">{plan.total === 0 ? t.empty : t.restDay}</p>}
        {current && current.items.length > 0 && (
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {current.items.map((item) => (
              <PlanRow key={item.id} item={item} {...rowProps} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="plan-all">
        <h2 id="plan-all" className="text-subhead text-foreground">
          {t.wholePlan}
        </h2>
        <ol className="mt-3 grid gap-5">
          {plan.plan.map((day) => (
            <DayBlock key={day.day} day={day} plan={plan} {...rowProps} />
          ))}
        </ol>
      </section>
    </div>
  );
}

// Dải ô vuông, mỗi ô một ngày: tô theo phần đã xong của ngày, ô hôm nay viền đậm.
function DayStrip({ plan, t }: { plan: PlanView; t: PlanStrings }) {
  return (
    <ol aria-label={t.wholePlan} className="mt-4 flex flex-wrap gap-1">
      {plan.plan.map((day) => {
        const done = day.items.filter((item) => item.done).length;
        const ratio = day.items.length === 0 ? 0 : done / day.items.length;
        return (
          <li
            key={day.day}
            title={`${t.dayLabel(day.day, plan.days)}: ${done}/${day.items.length}`}
            className={cn("size-4 border border-border-strong", day.day === plan.today && "outline-2 outline-offset-1 outline-primary", ratio === 1 ? "bg-primary" : ratio > 0 ? "bg-primary/40" : "bg-muted")}
          />
        );
      })}
    </ol>
  );
}

type RowProps = { locale: Locale; t: PlanStrings; titles: Record<string, string>; pageInfo: Record<string, PageInfo>; onToggle: (item: PlanEntry, done: boolean) => void };

function DayBlock({ day, plan, ...rowProps }: { day: PlanDay; plan: PlanView } & RowProps) {
  const { t, locale } = rowProps;
  const isPast = day.day < plan.today;
  return (
    <li className={cn(isPast && "opacity-75")}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-label text-muted-foreground">
          {t.dayLabel(day.day, plan.days)}, {formatDay(day.date, locale)}
          {day.day === plan.today && <span className="ml-2 text-primary">{t.today}</span>}
        </h3>
        {day.items.length > 0 && <span className="text-meta text-muted-foreground">{t.minutes(dayMinutes(day))}</span>}
      </div>
      {day.items.length === 0 ? (
        <p className="mt-2 border-y border-border py-2.5 text-desc text-muted-foreground">{t.restDay}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border border-y border-border">
          {day.items.map((item) => (
            <PlanRow key={item.id} item={item} {...rowProps} />
          ))}
        </ul>
      )}
    </li>
  );
}

function PlanRow({ item, locale, t, titles, pageInfo, onToggle }: { item: PlanEntry } & RowProps) {
  const id = `plan-item-${item.id}`;
  if (item.kind === "notebook") {
    const info = pageInfo[`${item.notebook}/${item.page}`];
    if (!info) return null;
    const href = localePath(locale, `/notebooks/${item.notebook}/${item.locked ? "" : `#${item.page}`}`);
    return (
      <li className="flex items-start gap-3 py-2.5">
        <Checkbox id={id} checked={item.done} onCheckedChange={(value) => onToggle(item, value === true)} aria-label={t.markDone} className="mt-0.5" />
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
    <li className="flex items-start gap-3 py-2.5">
      <Checkbox id={id} checked={item.done} onCheckedChange={(value) => onToggle(item, value === true)} aria-label={t.markDone} className="mt-0.5" />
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
    <form onSubmit={(event) => void submit(event)} className="grid gap-6 border border-border bg-card p-5 sm:p-6" noValidate>
      <h2 className="text-subhead text-foreground">{initial ? t.editTitle : t.formTitle}</h2>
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
            <Button key={value ?? "auto"} type="button" size="sm" variant={level === value ? "default" : "outline"} aria-pressed={level === value} onClick={() => setLevel(value)}>
              {value ? t.levels[value] : t.levelAuto}
            </Button>
          ))}
        </div>
        {level === null && <p className="text-meta text-muted-foreground">{t.levelAutoHint}</p>}
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-ui font-semibold text-foreground">{t.topics}</legend>
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((topic) => (
            <label key={topic.id} className="flex cursor-pointer items-center gap-2 text-ui text-foreground">
              <Checkbox checked={focus.includes(topic.id)} onCheckedChange={(value) => toggleTopic(topic.id, value === true)} />
              {topic.title}
            </label>
          ))}
        </div>
        <p className="text-meta text-muted-foreground">{t.topicsHint}</p>
      </fieldset>
      {problem && (
        <p role="alert" className="text-ui text-destructive">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSaving}>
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
