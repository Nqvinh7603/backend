"use client";

import { ArrowRight, RotateCw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MemberLink } from "@/features/access/member-link";
import { Segmented } from "@/features/interview/card-parts";
import { setSaved } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { listSaved, savedKey, type SavedKind } from "./saved";
import { meStrings } from "./strings";

const FILTERS = ["all", "post", "question"] as const;

export function SavedSkeleton() {
  return (
    <div className="mt-8" aria-busy="true">
      <div className="flex items-center justify-between">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-4 w-12" />
      </div>
      <ul className="mt-4 border-t border-border" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="flex flex-col gap-2 border-b border-border py-4 sm:px-3">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-40" />
          </li>
        ))}
      </ul>
    </div>
  );
}

type QuestionIndex = Record<string, [title: string, href: string, topic: string]>;
type Filter = "all" | SavedKind;
type Row = { kind: SavedKind; id: string; at: number; title: string; href: string; context?: string };

// Bảng tra câu hỏi tải một lần mỗi trang (JSON tĩnh), chỉ khi có câu đã lưu.
const questionIndex = new Map<Locale, Promise<QuestionIndex>>();
function loadQuestionIndex(locale: Locale) {
  let pending = questionIndex.get(locale);
  if (!pending) {
    pending = fetch(localePath(locale, "/me/saved/questions/"))
      .then((response) => {
        if (!response.ok) throw new Error(`saved questions ${response.status}`);
        return response.json() as Promise<QuestionIndex>;
      });
    // Lỗi mạng: bỏ promise hỏng để nút Thử lại tải lại thật.
    pending.catch(() => questionIndex.delete(locale));
    questionIndex.set(locale, pending);
  }
  return pending;
}

function formatSavedDate(at: number, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", locale === "vi" ? { day: "2-digit", month: "2-digit", year: "numeric" } : { dateStyle: "medium" }).format(new Date(at));
}

// Đã lưu: mới lưu trước, lọc theo loại, mỗi dòng có nút bỏ lưu. Mục không còn trong mục lục (bài/câu đã xoá) thì bỏ qua.
// `postTitles` chỉ gồm slug → tiêu đề, để trang nhẹ; tiêu đề câu hỏi tải riêng khi cần.
export function SavedList({ locale, postTitles }: { locale: Locale; postTitles: Record<string, string> }) {
  const text = meStrings(locale).saved;
  const store = useProgress();
  const isHydrated = useHydrated();
  // Loại đang lọc trong URL (?kind=question), Back về bộ lọc trước.
  const [params, setParams] = useUrlParams();
  const filter = readEnum<Filter>(params, "kind", FILTERS, "all");
  const setFilter = (value: Filter) => setParams({ kind: value }, "push", { kind: "all" });
  const [questions, setQuestions] = useState<QuestionIndex | null>(null);
  const [questionsFailed, setQuestionsFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const entries = isHydrated ? listSaved(store) : [];
  const hasQuestions = entries.some((entry) => entry.kind === "question");

  useEffect(() => {
    if (!hasQuestions || questions) return;
    let isActive = true;
    loadQuestionIndex(locale).then(
      (index) => isActive && setQuestions(index),
      () => isActive && setQuestionsFailed(true),
    );
    return () => {
      isActive = false;
    };
  }, [hasQuestions, questions, locale, attempt]);

  const isLoading = !isHydrated || (hasQuestions && !questions && !questionsFailed);
  const rows: Row[] = entries.flatMap((entry): Row[] => {
    if (entry.kind === "post") {
      const title = postTitles[entry.id];
      return title ? [{ ...entry, title, href: localePath(locale, `/posts/${entry.id}/`) }] : [];
    }
    const question = questions?.[entry.id];
    return question ? [{ ...entry, title: question[0], href: question[1], context: question[2] || undefined }] : [];
  });
  const visible = rows.filter((row) => filter === "all" || row.kind === filter);

  if (isLoading) return <SavedSkeleton />;

  // Bỏ lưu có Hoàn tác: lỡ tay bấm × thì lấy lại ngay trong vài giây.
  const remove = (row: Row) => {
    const key = savedKey(row.kind, row.id);
    setSaved(key, false);
    toast(text.removed(row.title), { action: { label: text.undo, onClick: () => setSaved(key, true) } });
  };

  // Không tải được tên câu hỏi: báo và cho thử lại, phần bài viết vẫn hiện.
  const failure = questionsFailed && (
    <div role="alert" className="mt-8 flex flex-wrap items-center justify-between gap-3 bg-destructive/10 px-4 py-3">
      <p className="text-ui text-destructive">{text.questionsFailed}</p>
      <Button variant="outline" size="sm" onClick={() => (setQuestionsFailed(false), setAttempt((value) => value + 1))}>
        <RotateCw />
        {text.retry}
      </Button>
    </div>
  );

  if (rows.length === 0) {
    if (failure) return failure;
    return (
      <div className="mt-8 border-t border-border pt-6">
        <h2 className="text-item text-foreground">{text.emptyTitle}</h2>
        <p className="mt-2 max-w-prose text-lead text-muted-foreground">{text.emptyBody}</p>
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
      {failure && <div className="-mt-8 mb-4">{failure}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label={text.filters.all}
          value={filter}
          onChange={setFilter}
          options={(["all", "post", "question"] as const).map((value) => ({ value, label: text.filters[value] }))}
        />
        <span className="text-ui text-muted-foreground tabular-nums" aria-live="polite">
          {text.count(visible.length)}
        </span>
      </div>
      {visible.length === 0 ? (
        <p className="mt-4 border-t border-border pt-6 text-ui text-muted-foreground">{text.emptyFilter}</p>
      ) : (
        <ul className="mt-4 border-t border-border">
          {visible.map((row) => (
            <li key={`${row.kind}:${row.id}`} className="flex items-center gap-2 border-b border-border">
              <MemberLink href={row.href} className="group min-w-0 flex-1 py-4 transition-colors hover:bg-item-hover sm:px-3">
                <span className="block text-item text-foreground group-hover:text-primary">{row.title}</span>
                <span className="mt-1 block text-ui text-muted-foreground tabular-nums">
                  {text.kind[row.kind]} · {text.savedOn(formatSavedDate(row.at, locale))}
                </span>
                {row.context && (
                  <span className="mt-0.5 block truncate text-ui text-muted-foreground" title={row.context}>
                    {row.context}
                  </span>
                )}
              </MemberLink>
              <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-foreground" aria-label={text.removeLabel(row.title)} title={text.remove} onClick={() => remove(row)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
