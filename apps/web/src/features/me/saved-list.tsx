"use client";

import { RotateCw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PageStage, StageBody, StagePage } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MemberLink } from "@/features/access/member-link";
import { coverOfGroup } from "@/features/interview/group-cover";
import { groupOfTopic } from "@/features/interview/groups";
import { techStyle } from "@/features/interview/tech-logo";
import { artOfGroup, TopicArt, type TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { PostArt } from "@/features/posts/components/post-art";
import type { PostLook } from "@/features/posts/post-look";
import { setSaved } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { listSaved, savedKey, type SavedKind } from "./saved";
import { meStrings } from "./strings";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";
import "./me.css";

const FILTERS = ["all", "post", "question"] as const;

type QuestionIndex = Record<string, [title: string, href: string, topic: string]>;
type Filter = "all" | SavedKind;
export type SavedPost = { title: string; look: PostLook };
type Row = { kind: SavedKind; id: string; at: number; title: string; href: string; look: PostLook; context?: string };

const KIND_LOOKS: Record<SavedKind, { cover: CoverId; art: TopicArtId }> = { post: { cover: "docker-devops", art: "post" }, question: { cover: "java-concurrency", art: "talk" } };

type FrameProps = { locale: Locale; total: number | null; counts: Record<SavedKind, number>; filter: Filter; onFilter?: (value: Filter) => void; actions?: ReactNode; children?: ReactNode };

// Đầu trang Đã lưu: tổng số mục, bên phải là hai ô lọc (bấm lần nữa thì bỏ lọc). `total` null là đang tải. Chưa lưu gì thì không có
// gì để lọc: bỏ cột phải để chữ và nút có đủ bề ngang, `actions` là nút đi tìm bài.
function SavedFrame({ locale, total, counts, filter, onFilter, actions, children }: FrameProps) {
  const text = meStrings(locale).saved;
  return (
    <StagePage>
      <PageStage
        labelledBy="saved-title"
        aside={
          total === 0 ? undefined : (
            <div className="sv-kinds" role="group" aria-label={text.filterLabel}>
              {(["post", "question"] as const).map((kind) => (
                <button key={kind} type="button" data-nb-book={KIND_LOOKS[kind].cover} data-empty={(total !== null && counts[kind] === 0) || undefined} aria-pressed={filter === kind} disabled={!onFilter || counts[kind] === 0} onClick={() => onFilter?.(filter === kind ? "all" : kind)} className="sv-kind">
                  <TopicArt art={KIND_LOOKS[kind].art} className="sv-kind-art" />
                  <span className="sv-kind-name">{text.filters[kind]}</span>
                  <span className="sv-kind-number">{total === null ? "" : text.kindCount(counts[kind])}</span>
                </button>
              ))}
            </div>
          )
        }
      >
        <h1 id="saved-title" className="text-subhead">
          {text.title}
        </h1>
        <p className="me-big">
          <span className="ps-big" data-wait={total === null || undefined}>
            {total ?? 0}
          </span>
          <span className="ps-unit">{total === null ? "" : text.unit(total)}</span>
        </p>
        <p className="ps-text me-note">{total === 0 ? text.emptyBody : text.lead}</p>
        {actions && <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">{actions}</div>}
      </PageStage>
      <StageBody>{children}</StageBody>
    </StagePage>
  );
}

// Khung chờ: cùng đầu trang, số mờ, nên lúc có số không gì xê dịch.
export function SavedSkeleton({ locale }: { locale: Locale }) {
  return (
    <SavedFrame locale={locale} total={null} counts={{ post: 0, question: 0 }} filter="all">
      <div className="mb-4 min-h-11" />
      <ul className="sv-list" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className="flex min-h-[88px] items-center border-t border-border px-4 first:border-t-0">
            <Skeleton className="h-5 w-2/3" />
          </li>
        ))}
      </ul>
    </SavedFrame>
  );
}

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

// Đã lưu: mới lưu trước, lọc theo loại; một khung, mỗi mục một dòng ngăn bằng đường kẻ mảnh, có nút bỏ lưu. Mục không còn trong mục lục (bài/câu đã xoá) thì bỏ qua.
// `posts` chỉ gồm slug → tiêu đề và hình, để trang nhẹ; tiêu đề câu hỏi tải riêng khi cần.
export function SavedList({ locale, posts }: { locale: Locale; posts: Record<string, SavedPost> }) {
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
      const post = posts[entry.id];
      return post ? [{ ...entry, ...post, href: localePath(locale, `/posts/${entry.id}/`) }] : [];
    }
    const question = questions?.[entry.id];
    return question ? [{ ...entry, title: question[0], href: question[1], look: lookOfQuestion(question[1]), context: question[2] || undefined }] : [];
  });
  const visible = rows.filter((row) => filter === "all" || row.kind === filter);

  if (isLoading) return <SavedSkeleton locale={locale} />;

  const counts = { post: rows.filter((row) => row.kind === "post").length, question: rows.filter((row) => row.kind === "question").length };
  const frame = { locale, total: rows.length, counts, filter, onFilter: setFilter };

  // Bỏ lưu có Hoàn tác: lỡ tay bấm × thì lấy lại ngay trong vài giây.
  const remove = (row: Row) => {
    const key = savedKey(row.kind, row.id);
    setSaved(key, false);
    toast(text.removed(row.title), { action: { label: text.undo, onClick: () => setSaved(key, true) } });
  };

  // Không tải được tên câu hỏi: báo và cho thử lại, phần bài viết vẫn hiện.
  const failure = questionsFailed && (
    <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 px-4 py-3">
      <p className="text-ui text-destructive">{text.questionsFailed}</p>
      <Button variant="outline" size="sm" onClick={() => (setQuestionsFailed(false), setAttempt((value) => value + 1))}>
        <RotateCw />
        {text.retry}
      </Button>
    </div>
  );

  if (rows.length === 0)
    return (
      <SavedFrame
        {...frame}
        actions={
          !questionsFailed && (
            <>
              <Link href={localePath(locale, "/posts/")} className="ps-action">
                {text.posts}
              </Link>
              <Link href={localePath(locale, "/interview/")} className="inline-flex min-h-11 items-center text-item text-primary underline-offset-4 hover:underline">
                {text.interview}
              </Link>
            </>
          )
        }
      >
        {failure}
      </SavedFrame>
    );

  return (
    <SavedFrame {...frame}>
      {failure}
      <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 className="text-heading text-foreground" aria-live="polite">
          {text.filters[filter]}
        </h2>
        {filter !== "all" && (
          <Button variant="outline" onClick={() => setFilter("all")}>
            <X />
            {text.showAll}
          </Button>
        )}
      </div>
      {visible.length === 0 ? (
        <p className="text-lead text-foreground">{text.emptyFilter}</p>
      ) : (
        <ul className="sv-list">
          {visible.map((row) => (
            <li key={`${row.kind}:${row.id}`} className="sv-row">
              <MemberLink href={row.href} className="group flex min-w-0 flex-1">
                <span data-nb-book={row.look.cover} style={techStyle(row.look.art)} className="sv-picture" aria-hidden="true">
                  <PostArt art={row.look.art} className="w-20" />
                </span>
                <span className="min-w-0 flex-1 self-center py-3 pl-4">
                  <span className="line-clamp-2 text-item wrap-anywhere text-foreground group-hover:text-primary">{row.title}</span>
                  <span className="mt-1 flex flex-wrap gap-x-3 text-ui text-muted-foreground tabular-nums">
                    <span className="min-w-0 truncate">{row.context ?? text.kind[row.kind]}</span>
                    <span>{text.savedOn(formatSavedDate(row.at, locale))}</span>
                  </span>
                </span>
              </MemberLink>
              <Button variant="ghost" size="icon" className="mx-1 shrink-0 self-center text-muted-foreground hover:text-foreground" aria-label={text.removeLabel(row.title)} title={text.remove} onClick={() => remove(row)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SavedFrame>
  );
}

// Câu hỏi dùng hình và màu của nhóm chủ đề (chủ đề đọc từ đường dẫn /interview/<chủ đề>/<câu>/).
function lookOfQuestion(href: string): PostLook {
  const group = groupOfTopic(href.split("/").filter(Boolean).at(-2) ?? "")?.id ?? "";
  return { cover: coverOfGroup(group), art: artOfGroup(group) };
}
