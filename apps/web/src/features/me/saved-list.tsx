"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { MemberLink } from "@/features/access/member-link";
import { Segmented } from "@/features/interview/card-parts";
import { setSaved } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { listSaved, savedKey, type SavedKind } from "./saved";
import { meStrings } from "./strings";

type QuestionIndex = Record<string, [title: string, href: string, topic: string]>;
type Filter = "all" | SavedKind;
type Row = { kind: SavedKind; id: string; at: number; title: string; href: string; context?: string };

// Bảng tra câu hỏi tải một lần mỗi trang (JSON tĩnh), chỉ khi có câu đã lưu.
const questionIndex = new Map<Locale, Promise<QuestionIndex>>();
function loadQuestionIndex(locale: Locale) {
  let pending = questionIndex.get(locale);
  if (!pending) {
    pending = fetch(localePath(locale, "/me/saved/questions/"))
      .then((response) => (response.ok ? (response.json() as Promise<QuestionIndex>) : {}))
      .catch(() => ({}));
    questionIndex.set(locale, pending);
  }
  return pending;
}

function formatSavedDate(at: number, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", locale === "vi" ? { day: "2-digit", month: "2-digit", year: "numeric" } : { dateStyle: "medium" }).format(new Date(at));
}

// Đã lưu: mới lưu trước, lọc theo loại, mỗi dòng có nút bỏ lưu. Mục không còn trong mục lục (bài/câu đã xoá) thì bỏ qua.
// `postTitles` chỉ gồm slug → tiêu đề, để trang nhẹ; tiêu đề câu hỏi tải riêng khi cần.
export function SavedList({ locale, postTitles }: { locale: Locale; postTitles: Record<string, string> }) {
  const text = meStrings(locale).saved;
  const store = useProgress();
  const isHydrated = useHydrated();
  const [filter, setFilter] = useState<Filter>("all");
  const [questions, setQuestions] = useState<QuestionIndex | null>(null);
  const entries = isHydrated ? listSaved(store) : [];
  const hasQuestions = entries.some((entry) => entry.kind === "question");

  useEffect(() => {
    if (!hasQuestions || questions) return;
    let isActive = true;
    void loadQuestionIndex(locale).then((index) => {
      if (isActive) setQuestions(index);
    });
    return () => {
      isActive = false;
    };
  }, [hasQuestions, questions, locale]);

  const isLoading = !isHydrated || (hasQuestions && !questions);
  const rows: Row[] = entries.flatMap((entry): Row[] => {
    if (entry.kind === "post") {
      const title = postTitles[entry.id];
      return title ? [{ ...entry, title, href: localePath(locale, `/posts/${entry.id}/`) }] : [];
    }
    const question = questions?.[entry.id];
    return question ? [{ ...entry, title: question[0], href: question[1], context: question[2] || undefined }] : [];
  });
  const visible = rows.filter((row) => filter === "all" || row.kind === filter);

  if (isLoading) return <div className="mt-8 h-40 border-t border-border" aria-busy="true" />;

  if (rows.length === 0) {
    return (
      <div className="mt-8 border-t border-border pt-6">
        <h2 className="text-[17px] font-semibold text-foreground">{text.emptyTitle}</h2>
        <p className="mt-2 max-w-prose text-[16px] leading-7 text-muted-foreground">{text.emptyBody}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href={localePath(locale, "/posts/")}>
              {text.posts}
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <MemberLink href={localePath(locale, "/interview/")}>
              {text.interview}
              <ArrowRight />
            </MemberLink>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label={text.filters.all}
          value={filter}
          onChange={setFilter}
          options={(["all", "post", "question"] as const).map((value) => ({ value, label: text.filters[value] }))}
        />
        <span className="text-[14px] text-muted-foreground tabular-nums">{text.count(visible.length)}</span>
      </div>
      {visible.length === 0 ? (
        <p className="mt-4 border-t border-border pt-6 text-[15px] text-muted-foreground">{text.emptyFilter}</p>
      ) : (
        <ul className="mt-4 border-t border-border">
          {visible.map((row) => (
            <li key={`${row.kind}:${row.id}`} className="flex items-center gap-2 border-b border-border">
              <MemberLink href={row.href} className="group min-w-0 flex-1 py-4 transition-colors hover:bg-item-hover sm:px-3">
                <span className="block text-[16px] leading-6 font-medium text-foreground group-hover:text-primary">{row.title}</span>
                <span className="mt-1 block text-[14px] text-muted-foreground tabular-nums">
                  {text.kind[row.kind]} · {text.savedOn(formatSavedDate(row.at, locale))}
                </span>
                {row.context && <span className="mt-0.5 block truncate text-[14px] text-muted-foreground">{row.context}</span>}
              </MemberLink>
              <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-foreground" aria-label={text.removeLabel(row.title)} title={text.remove} onClick={() => setSaved(savedKey(row.kind, row.id), false)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
