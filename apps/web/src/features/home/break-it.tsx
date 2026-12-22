"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import type { QuestionLevel } from "@/features/interview/deck";
import { KeyPoints, QuestionPlace } from "@/features/interview/question-sheet";
import { SCENES } from "@/features/system-map/scenes";
import { SystemMap } from "@/features/system-map/system-map";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { HeroSceneId } from "./hero";
import { todayStrings } from "./strings";

export type HeroQuestion = { scene: HeroSceneId; href: string; title: string; topic: { id: string; title: string }; level: { id: QuestionLevel; label: string }; label: string; points: string[] };

// Hero của khách: làm hỏng một khối của hệ thống, thấy tải dồn đi đâu, và câu phỏng vấn thật hỏi về đúng chỗ đó. Mọi câu là câu
// miễn phí, mở được không cần tài khoản. Bốn thẻ câu xếp chồng cùng một ô lưới nên đổi tình huống không làm trang nhảy.
export function BreakIt({ locale, questions, children }: { locale: Locale; questions: readonly HeroQuestion[]; children: ReactNode }) {
  const text = todayStrings(locale).breakIt;
  const [active, setActive] = useState<HeroSceneId | undefined>(questions[0]?.scene);
  // Cả bốn câu đều bị ẩn trong quản trị: còn lời chào và nút thử.
  if (!active) return children;
  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-8 min-[75rem]:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="min-w-0 self-center">{children}</div>
      <div className="grid min-w-0 max-[75rem]:order-3">
        {questions.map((question) => {
          const isActive = question.scene === active;
          return (
            <article key={question.scene} className={cn("flex min-w-0 flex-col border border-border bg-card p-5 [grid-area:1/1]", !isActive && "invisible")}>
              <QuestionPlace topic={question.topic} level={question.level} />
              <h2 className="mt-4 text-subhead text-balance text-foreground">{question.title}</h2>
              <p className="mt-4 text-label text-muted-foreground">{question.label}</p>
              <KeyPoints points={question.points} className="mt-2" />
              <Link href={question.href} prefetch={false} className="group mt-auto inline-flex min-h-11 items-center gap-1.5 self-start pt-3 text-ui font-semibold text-primary">
                {text.read}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </article>
          );
        })}
      </div>
      <figure className="m-0 min-w-0 border border-border bg-card min-[75rem]:col-span-2">
        <div role="group" aria-label={text.pick} className="grid grid-cols-2 border-b border-border sm:flex">
          {questions.map(({ scene }) => (
            <button
              key={scene}
              type="button"
              aria-pressed={scene === active}
              onClick={() => setActive(scene)}
              className="scene-tab min-h-11 border-border px-4 text-left text-ui font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-pressed:bg-primary-light aria-pressed:font-semibold aria-pressed:text-primary max-sm:odd:border-r max-sm:nth-[-n+2]:border-b sm:border-r"
            >
              {SCENES[scene].name[locale]}
            </button>
          ))}
        </div>
        <figcaption className="grid px-4 pt-4 text-ui text-pretty text-foreground sm:px-6" aria-live="polite">
          {questions.map(({ scene }) => (
            <span key={scene} className={cn("[grid-area:1/1]", scene !== active && "invisible")}>
              {SCENES[scene].caption[locale]}
            </span>
          ))}
        </figcaption>
        {/* Lề phải để trống chỗ Otto và nút báo lỗi nổi ở góc màn, không che khối Worker. */}
        <div className="p-4 sm:p-6 sm:max-[112rem]:pr-24">
          <SystemMap locale={locale} scene={active} />
        </div>
      </figure>
    </div>
  );
}
