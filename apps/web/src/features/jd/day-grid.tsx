"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QUESTION_MINUTES } from "@/features/plan/plan";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { formatDay } from "@/lib/date-picker";
import { localePath, type Locale } from "@/lib/i18n";
import type { LevelKey, PlanQuestion, Schedule, ScheduleDay } from "./schedule";
import { SkillLogo } from "./skill-logo";
import { skillById } from "./skills";
import type { JdStrings } from "./strings";

// Một hàng cho hôm nay, dưới là sáu ngày kế (3 × 2); lịch dài hơn thì bấm mới mở hết.
const SHOWN_DAYS = 7;
const LEVELS: Record<LevelKey, { level: "junior" | "mid" | "senior"; label: string }> = { j: { level: "junior", label: "Junior" }, m: { level: "mid", label: "Middle" }, s: { level: "senior", label: "Senior" } };

type Props = { locale: Locale; t: JdStrings; schedule: Schedule; isGuest: boolean; canReadPro: boolean };

// Mỗi ngày một ô, hôm nay chiếm trọn hàng đầu với từng câu; các ngày sau là kỹ năng và số câu để cả lịch nằm gọn một màn. Thành
// viên bấm "Xem hết" thì hiện từng câu; khách thì lưu lịch bằng tài khoản miễn phí.
export function DayGrid({ locale, t, schedule, isGuest, canReadPro }: Props) {
  const [isOpen, setOpen] = useState(false);
  const isShort = schedule.days.length <= SHOWN_DAYS;
  // Lịch dài mà ít câu thì các ngày cuối trống: chỉ hiện ngày có câu.
  const filled = schedule.days.filter((day) => day.questions.length > 0 || isShort);
  const days = isOpen ? filled : filled.slice(0, SHOWN_DAYS);
  const later = days.length - 1;
  const showsQuestions = (day: ScheduleDay) => day.day === 1 || (isOpen && !isGuest);
  const more = isOpen ? null : !isGuest && later > 0 ? t.allQuestions(schedule.total) : filled.length > days.length ? t.allDays(schedule.days.length) : null;
  return (
    <>
      <ol className="jd-days" data-cols={later <= 2 ? later : later === 4 ? 2 : 3}>
        {days.map((day) => (
          <li key={day.day} className="jd-day" data-today={day.day === 1 || undefined}>
            <div className="jd-day-head">
              <h3 className="text-subhead tabular-nums">
                {t.day(day.day)} <span className="text-ui font-medium">{day.day === 1 ? t.today : formatDay(day.date, locale)}</span>
              </h3>
              {day.questions.length > 0 && <span className="text-ui tabular-nums">{t.minutes(day.questions.length * QUESTION_MINUTES)}</span>}
            </div>
            {day.questions.length === 0 ? <p className="p-4 text-desc text-foreground">{t.rest}</p> : showsQuestions(day) ? <Questions questions={day.questions} locale={locale} t={t} canReadPro={canReadPro} /> : <SkillSummary day={day} locale={locale} t={t} />}
          </li>
        ))}
      </ol>
      {more && (
        <Button type="button" variant="outline" className="mt-4" onClick={() => setOpen(true)}>
          {more}
        </Button>
      )}
    </>
  );
}

function Questions({ questions, locale, t, canReadPro }: { questions: PlanQuestion[]; locale: Locale; t: JdStrings; canReadPro: boolean }) {
  return (
    <ul className="jd-questions">
      {questions.map((question) => (
        <li key={question.key}>
          <Link href={localePath(locale, `/interview/${question.key}/`)} prefetch={false} className="wrap-anywhere text-lead font-medium text-foreground hover:text-primary">
            {question.title}
          </Link>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-meta text-muted-foreground">
            <LevelMeter level={LEVELS[question.level].level} label={LEVELS[question.level].label} />
            {!question.isFree && !canReadPro && (
              <span className="inline-flex items-center gap-1">
                <LockKeyhole className="size-3.5" aria-hidden="true" />
                {t.needsPro}
              </span>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}

function SkillSummary({ day, locale, t }: { day: ScheduleDay; locale: Locale; t: JdStrings }) {
  return (
    <ul className="grid gap-3 p-4">
      {day.skills.map((id) => {
        const skill = skillById(id);
        if (!skill) return null;
        return (
          <li key={id} className="flex items-center gap-3 text-ui text-foreground">
            <SkillLogo logo={skill.logo} icon={skill.icon} size="sm" />
            <span className="min-w-0 flex-1">{skill.name[locale]}</span>
            <span className="text-ui text-muted-foreground tabular-nums">{t.questions(day.questions.filter((question) => question.skill === id).length)}</span>
          </li>
        );
      })}
    </ul>
  );
}
