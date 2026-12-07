"use client";

import { Check, ChevronRight, CircleAlert, Copy, MessagesSquare, Timer } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { useDossier } from "./dossier-context";
import { isFieldFilled, LIMITS, STORY_FIELDS, storyFilled, type StoryField, type StoryKey } from "./document";
import { Bar } from "./parts";
import { assemblePitch, pitchText } from "./pitch";
import { STORY_QUESTION_KEYS } from "./story-questions";
import { projectStrings, type ProjectStrings } from "./strings";

// Tab "Kể dự án" (phương án A): sáu ô theo năm câu behavioral, mỗi ô một dòng gợi ý, ví dụ MiniWallet gập lại và link
// tới câu phỏng vấn gốc; ô "Phần của bạn" tách tự làm / team làm / AI viết. Bên phải (từ lg) là bản nói 60–90 giây dính,
// ghép lại mỗi lần vẽ (pitch.ts); dưới lg bản nói nằm cuối trang.
export function StoryTab({ locale }: { locale: Locale }) {
  const t = projectStrings(locale);
  const { data } = useDossier();
  return (
    <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="grid min-w-0 divide-y divide-border border-y border-border">
        {STORY_FIELDS.map((field, index) => (
          <FieldSection key={field.key} field={field} index={index} isFilled={isFieldFilled(data, field)} locale={locale} t={t} />
        ))}
      </div>
      <div className="lg:sticky lg:top-20">
        <PitchPanel t={t} />
      </div>
    </div>
  );
}

const QUESTION_TITLES: Record<StoryField["key"], number> = { problem: 0, architecture: 0, role: 1, challenge: 2, scale: 3, hindsight: 4 };

function FieldSection({ field, index, isFilled, locale, t }: { field: StoryField; index: number; isFilled: boolean; locale: Locale; t: ProjectStrings }) {
  const text = t.fields[field.key];
  const question = STORY_QUESTION_KEYS[QUESTION_TITLES[field.key]];
  return (
    <section className="grid gap-3 py-6" aria-labelledby={`field-${field.key}`}>
      <div className="flex items-start gap-3">
        <span className={cn("grid size-6 shrink-0 place-items-center text-tag font-semibold", isFilled ? "bg-success-bg text-success" : "bg-muted text-muted-foreground")} aria-hidden="true">
          {isFilled ? <Check className="size-3.5" /> : index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`field-${field.key}`} className="text-item text-foreground">
            {text.title}
          </h2>
          <p className="text-desc text-muted-foreground">{text.hint}</p>
        </div>
      </div>
      <div className="grid gap-2 sm:pl-9">
        <FieldBody field={field} t={t} />
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <details className="group min-w-0">
            <summary className="inline-flex min-h-6 cursor-pointer list-none items-center gap-1 text-meta font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
              {t.example}
            </summary>
            <p className="mt-2 border-l-2 border-border-strong bg-muted px-3 py-2 text-desc text-foreground/85">{t.examples[field.key]}</p>
          </details>
          <Link href={localePath(locale, `/interview/${question.key}/`)} className="inline-flex min-h-6 items-center gap-1 text-meta font-medium text-primary hover:underline">
            <MessagesSquare className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="line-clamp-1">{locale === "en" ? question.en : question.vi}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

function FieldBody({ field, t }: { field: StoryField; t: ProjectStrings }) {
  const { data, update, readOnly } = useDossier();
  const set = (key: StoryKey, value: string) => update((current) => ({ ...current, story: { ...current.story, [key]: value.slice(0, LIMITS.text) } }));
  const area = (key: StoryKey, rows: number, label?: string) => (
    <textarea
      rows={rows}
      value={data.story[key] ?? ""}
      onChange={(event) => set(key, event.target.value)}
      readOnly={readOnly}
      maxLength={LIMITS.text}
      aria-label={label ?? t.boxes[key]}
      className="w-full resize-y border border-input bg-card px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 read-only:bg-muted/40 md:text-desc"
    />
  );
  if (field.key === "scale")
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field.boxes.map((key) => (
          <label key={key} className="grid gap-1">
            <span className="text-meta font-medium text-muted-foreground">{t.boxes[key]}</span>
            <input
              value={data.story[key] ?? ""}
              onChange={(event) => set(key, event.target.value)}
              readOnly={readOnly}
              maxLength={LIMITS.text}
              className="h-11 w-full border border-input bg-card px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 read-only:bg-muted/40 md:h-10 md:text-ui"
            />
          </label>
        ))}
      </div>
    );
  if (field.boxes.length > 1)
    return (
      <div className={cn("grid gap-3", field.key === "challenge" && "sm:grid-cols-2")}>
        {field.boxes.map((key) => (
          <label key={key} className="grid gap-1">
            <span className="text-meta font-medium text-muted-foreground">{t.boxes[key]}</span>
            {area(key, field.key === "challenge" ? 3 : 2, t.boxes[key])}
          </label>
        ))}
      </div>
    );
  return area(field.boxes[0], 2, t.fields[field.key].title);
}

function PitchPanel({ t }: { t: ProjectStrings }) {
  const { data, title } = useDossier();
  const filled = storyFilled(data);
  const pitch = assemblePitch(data, title);
  const { isCopied, copy } = useCopy();

  if (filled < 3)
    return (
      <aside className="grid gap-3 border border-border bg-card p-5" aria-label={t.pitchTitle}>
        <p className="text-subhead text-foreground">{t.pitchTitle}</p>
        <p className="text-desc text-muted-foreground">{t.pitchEmpty}</p>
        <Bar value={filled} max={6} />
        <p className="text-meta text-muted-foreground tabular-nums">{t.pitchFields(filled)}</p>
      </aside>
    );

  return (
    <aside className="grid gap-4 border border-border bg-card p-5" aria-label={t.pitchTitle}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-subhead text-foreground">{t.pitchTitle}</p>
        <span className="text-meta text-muted-foreground tabular-nums">{t.pitchMeta(pitch.words, pitch.seconds)}</span>
      </div>
      <div className="grid gap-3 text-desc text-foreground/85">
        {pitch.parts.map((part) => (
          <p key={part.key}>
            <span className="text-meta font-semibold text-muted-foreground">{t.pitchParts[part.key]} </span>
            {part.text}
          </p>
        ))}
      </div>
      <ul className="grid gap-1.5 border-t border-border pt-4 text-meta">
        {pitch.checks.map((check) => (
          <li key={check.key} className={cn("flex items-center gap-2", check.ok ? "text-success" : "text-warning")}>
            {check.ok ? <Check className="size-3.5" aria-hidden="true" /> : <CircleAlert className="size-3.5" aria-hidden="true" />}
            <span className="text-foreground">{t.checks[check.key]}</span>
          </li>
        ))}
      </ul>
      <PracticeTimer t={t} onCopy={() => void copy(pitchText(pitch))} isCopied={isCopied} />
    </aside>
  );
}

function formatTime(ms: number) {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// "Tập nói, bấm giờ": đồng hồ đếm lên; dừng thì báo số giây so với mục tiêu 60–90 giây.
function PracticeTimer({ t, onCopy, isCopied }: { t: ProjectStrings; onCopy: () => void; isCopied: boolean }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [last, setLast] = useState<number | null>(null);
  const tick = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (startedAt === null) return;
    tick.current = window.setInterval(() => setElapsed(Date.now() - startedAt), 250);
    return () => window.clearInterval(tick.current);
  }, [startedAt]);

  const toggle = () => {
    if (startedAt === null) {
      setElapsed(0);
      setLast(null);
      setStartedAt(Date.now());
    } else {
      setLast(Date.now() - startedAt);
      setStartedAt(null);
    }
  };
  const isRunning = startedAt !== null;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={toggle} className="flex-1" aria-pressed={isRunning}>
          <Timer />
          {isRunning ? `${t.stop} ${formatTime(elapsed)}` : t.practice}
        </Button>
        <Button variant="outline" onClick={onCopy}>
          {isCopied ? <Check /> : <Copy />}
          {isCopied ? t.copied : t.copy}
        </Button>
      </div>
      {last !== null && (
        <p className="text-meta text-muted-foreground tabular-nums" role="status">
          {t.spoke(formatTime(last))}
        </p>
      )}
    </div>
  );
}
