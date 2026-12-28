"use client";

import Link from "next/link";
import { INTERVIEW_ROADMAP_PATH } from "@/features/roadmap/redirects";
import { localePath, type Locale } from "@/lib/i18n";
import { ENTRIES } from "./path";
import { learnStrings } from "./strings";
import { PATH_HOME, type StageInfo } from "./types";

type Props = { locale: Locale; stages: Pick<StageInfo, "id" | "lessons">[]; onChoose?: (stageId: string) => void; className?: string };

// Hai lối tắt cho người không bắt đầu từ bài 1, viết thành câu. Người chưa biết gì đã có nút "Bài đầu tiên" ngay bên cạnh.
// Chặng phỏng vấn chưa có bài thì vào lộ trình ôn phỏng vấn.
export function EntryLine({ locale, stages, onChoose, className }: Props) {
  const text = learnStrings(locale).path.entries;
  return (
    <p className={className}>
      {ENTRIES.map(({ key, stage }) => {
        const isEmpty = (stages.find((item) => item.id === stage)?.lessons ?? []).length === 0;
        return (
          <span key={key}>
            {text[key].before}{" "}
            <Link href={localePath(locale, isEmpty ? INTERVIEW_ROADMAP_PATH : `${PATH_HOME}#${stage}`)} onClick={() => onChoose?.(stage)} className="font-semibold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
              {text[key].link}
            </Link>
            {". "}
          </span>
        );
      })}
    </p>
  );
}
