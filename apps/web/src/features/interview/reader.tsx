import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { localePath, type Locale } from "@/lib/i18n";
import { QuestionList, type ListItem } from "./question-list";
import { interviewStrings } from "./strings";

// Khung trình đọc câu hỏi (một bộ = một bài): cột trái danh sách câu cố định, cột phải nội dung (đọc ~70 ký tự một dòng).
export function ReaderLayout({ locale, topic, setTitle, setHref, items, current, children }: { locale: Locale; topic: { id: string; title: string }; setTitle: string; setHref: string; items: ListItem[]; current?: string; children: ReactNode }) {
  const text = interviewStrings(locale);
  const levels = { all: text.levels.all, junior: text.levels.junior, mid: text.levels.mid, senior: text.levels.senior };
  return (
    <div className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="mx-auto max-w-[1180px]">
        <nav aria-label={text.hub.title} className="flex items-center gap-x-2 text-[14px] text-muted-foreground">
          <Link href={localePath(locale, `/interview/${topic.id}/`)} className="inline-flex h-8 shrink-0 items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline">
            <ArrowLeft className="size-4" />
            {topic.title}
          </Link>
          {current && (
            <>
              <span aria-hidden="true" className="max-sm:hidden">
                /
              </span>
              <Link href={setHref} className="block h-8 min-w-0 flex-1 truncate leading-8 hover:text-foreground max-sm:hidden">
                {setTitle}
              </Link>
            </>
          )}
        </nav>
        <div className="mt-4 grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12">
          <aside className="min-w-0">
            <QuestionList items={items} current={current} labels={{ search: text.reader.search, filterAll: text.reader.filterAll, filterNew: text.reader.filterNew, level: text.reader.level, list: text.reader.list, empty: text.reader.empty, levels }} />
          </aside>
          <div className="min-w-0 max-w-[44rem]">{children}</div>
        </div>
      </div>
    </div>
  );
}
