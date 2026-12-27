"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { INTERVIEW_ROADMAP_PATH } from "@/features/roadmap/redirects";
import { stageLook } from "@/features/roadmap/stage-look";
import { localePath, type Locale } from "@/lib/i18n";
import { ENTRIES } from "./path";
import { learnStrings } from "./strings";
import { lessonPath, PATH_HOME, type StageInfo } from "./types";
import "./learn.css";

type Props = { locale: Locale; stages: Pick<StageInfo, "id" | "lessons">[]; headingLevel?: "h2" | "h3"; onChoose?: (stageId: string) => void };

// "Bạn đang ở đâu?": ba lối vào, dùng ở Lộ trình và trang chủ. Người chưa biết gì vào thẳng bài 1 (khỏi phải chọn thêm lần nữa),
// hai lối còn lại mở đúng chặng. Chặng phỏng vấn chưa có bài thì vào lộ trình ôn phỏng vấn.
export function EntryChooser({ locale, stages, headingLevel: Heading = "h2", onChoose }: Props) {
  const text = learnStrings(locale).path;
  const hrefOf = (key: string, stageId: string) => {
    const lessons = stages.find((stage) => stage.id === stageId)?.lessons ?? [];
    if (key === "zero" && lessons[0]) return lessonPath(lessons[0].slug);
    if (key === "interview" && lessons.length === 0) return INTERVIEW_ROADMAP_PATH;
    return `${PATH_HOME}#${stageId}`;
  };
  return (
    <section aria-labelledby="entry-title">
      <Heading id="entry-title" className="text-subhead text-foreground">
        {text.entryTitle}
      </Heading>
      <ul className="mt-3 grid gap-3 md:grid-cols-3">
        {ENTRIES.map(({ key, stage }) => {
          const look = stageLook(stage);
          return (
            <li key={key} data-nb-book={look.cover} style={techStyle(look.art)}>
              <Link href={localePath(locale, hrefOf(key, stage))} onClick={() => onChoose?.(stage)} className="entry">
                <TopicArt art={look.art} className="entry-art" />
                <span className="min-w-0 flex-1">
                  <span className="entry-title">{text.entries[key].title}</span>
                  <span className="entry-body">{text.entries[key].body}</span>
                </span>
                <ArrowRight className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
