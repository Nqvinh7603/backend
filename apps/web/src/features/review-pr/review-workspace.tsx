"use client";

import { ArrowLeft, Bot, GitCommitHorizontal, GitPullRequest, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { accessNote, canWork, type FeatureAccess } from "@/features/pro/entitlements";
import { FeatureAccessNote, FeatureLockCard } from "@/features/pro/feature-access-note";
import { useFeatureAccess } from "@/features/pro/use-feature-access";
import { useMaxLaunched } from "@/features/pro/use-max-launched";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DiffView, fileId, inlineIssueId, lineId } from "./diff-view";
import { FileTree } from "./file-tree";
import { reviewPrListHref } from "./gate";
import { MarkComposer, type ComposerDraft } from "./mark-composer";
import { CategorySwatch, RichText, useIsDesktop } from "./parts";
import { categoryForKey, lineTargets, loadDiffMode, loadDraft, revealVertically, saveDiffMode, saveDraft, selectRange, stepFile, stepTarget, targetKey, toSubmission, type DiffMode, type LineTarget } from "./review-model";
import { IssueList, ScoreSummary, SeniorReviewPanel } from "./review-results";
import { reviewStrings, type ReviewStrings } from "./strings";
import { SubmitReviewDialog } from "./submit-review";
import { REVIEW_CATEGORIES, type GradedIssue, type GradedReview, type IssueLocation, type Mark, type ReviewCategory, type ReviewDecision, type ReviewExercise } from "./types";

// locked: 403 max_required (hết lượt thử, chưa từng làm bài này): API không gửi diff.
type Load = { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "locked" } | { status: "ready"; exercise: ReviewExercise };
type Range = { file: string; from: number; to: number };

function isTextField(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Màn làm bài: PR như trên GitHub (mô tả của agent, cây file, diff Unified / Split), người học bấm dòng để gắn loại lỗi +
// ghi chú, rồi "Hoàn tất review" (tóm tắt + Approve / Request changes) để API chấm. Trước khi nộp không có gì về đáp án trên
// trình duyệt (kể cả số lỗi). Sau khi chấm: điểm, bài review mẫu của senior cạnh tóm tắt của mình, danh sách lỗi, và nhận xét
// mẫu của từng lỗi nằm ngay dưới dòng lỗi trong diff. Desktop: diff trái, rail phải dính (cây file, review của bạn);
// điện thoại: Unified cuộn ngang trong khung, nhận xét bằng bottom sheet, thanh nộp dính đáy (trên thanh menu).
export function ReviewWorkspace({ slug, locale }: { slug: string; locale: Locale }) {
  const t = reviewStrings(locale);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [marks, setMarks] = useState<Mark[]>([]);
  const [cursor, setCursor] = useState<LineTarget | null>(null);
  const [anchor, setAnchor] = useState<LineTarget | null>(null);
  const [pending, setPending] = useState<Range | null>(null);
  const [draft, setDraft] = useState<ComposerDraft | null>(null);
  const [result, setResult] = useState<GradedReview | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const [hasSubmitError, setSubmitError] = useState(false);
  const [isFinishOpen, setFinishOpen] = useState(false);
  const [summary, setSummary] = useState("");
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState("");
  const [mode, setMode] = useState<DiffMode>("unified");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const lineRefs = useRef(new Map<string, HTMLButtonElement>());
  const isDesktop = useIsDesktop();
  const exercise = load.status === "ready" ? load.exercise : null;
  const targets = exercise ? lineTargets(exercise.files.filter((f) => !collapsed.has(f.path))) : [];
  const paths = exercise ? exercise.files.map((f) => f.path) : [];
  // Split chỉ có ở màn rộng: ở điện thoại hai cột code không đọc được.
  const effectiveMode: DiffMode = isDesktop ? mode : "unified";
  const [attempt, setAttempt] = useState(0);
  // Lượt thử Pro Max (Free 1 bài, Pro 3): dòng "Nộp sẽ dùng 1 lượt thử" cạnh nút nộp; lượt trừ ở API lúc nộp lần đầu.
  const { user } = useCurrentUser();
  const { access, reload: reloadAccess } = useFeatureAccess("review-pr", slug, Boolean(user));
  const maxLaunched = useMaxLaunched();
  const isGuest = !user;
  const isReadOnly = Boolean(access && !canWork(access) && access.allowed);

  useEffect(() => {
    let isCurrent = true;
    api<ReviewExercise>(`/review-pr/${encodeURIComponent(slug)}`)
      .then((data) => {
        if (!isCurrent) return;
        setLoad({ status: "ready", exercise: data });
        setActiveFile(data.files[0]?.path ?? null);
        setMode(loadDiffMode());
        // Nháp còn lại từ lần trước (cùng trình duyệt): chỉ giữ nhận xét còn trỏ đúng file / dòng.
        setMarks(loadDraft(slug).filter((m) => data.files.some((f) => f.path === m.file && m.from >= 1 && m.to <= f.lineCount && m.from <= m.to) && REVIEW_CATEGORIES.includes(m.category)));
      })
      .catch((error: unknown) => isCurrent && setLoad({ status: loadFailure(error) }));
    return () => {
      isCurrent = false;
    };
  }, [slug, attempt]);

  function fetchExercise() {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  }
  useEffect(() => {
    if (exercise && !result) saveDraft(slug, marks);
  }, [exercise, marks, result, slug]);

  // File đang đọc (sáng trong cây file): file cuối cùng có đầu đã cuộn qua mép trên.
  useEffect(() => {
    if (!exercise) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let current: string | null = exercise.files[0]?.path ?? null;
        for (const file of exercise.files) {
          const element = document.getElementById(fileId(file.path));
          if (element && element.getBoundingClientRect().top < 140) current = file.path;
        }
        setActiveFile(current);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [exercise]);

  function changeMode(next: DiffMode) {
    setMode(next);
    saveDiffMode(next);
  }

  function expand(path: string) {
    setCollapsed((current) => {
      if (!current.has(path)) return current;
      const next = new Set(current);
      next.delete(path);
      return next;
    });
  }

  function toggleCollapsed(path: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function goToFile(path: string) {
    expand(path);
    setActiveFile(path);
    requestAnimationFrame(() => document.getElementById(fileId(path))?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" }));
  }

  function focusLine(target: LineTarget | null) {
    if (!target) return;
    setCursor(target);
    requestAnimationFrame(() => {
      const element = lineRefs.current.get(targetKey(target));
      element?.focus({ preventScroll: true });
      revealVertically(element ?? null, { smooth: !prefersReducedMotion() });
    });
  }

  function openComposer(range: Range, category: ReviewCategory | null = null) {
    const existing = marks.find((m) => m.file === range.file && m.from === range.from && m.to === range.to);
    setPending(null);
    setDraft({ ...range, category: category ?? existing?.category ?? null, note: existing?.note ?? "", editingId: existing?.id });
  }

  function onLineClick(target: LineTarget, extend: boolean) {
    if (result) return;
    const range = selectRange(anchor, target, extend);
    if (!extend) setAnchor(target);
    setCursor(target);
    openComposer(range);
  }

  function closeComposer() {
    const back = draft ? { file: draft.file, line: draft.to } : cursor;
    setDraft(null);
    focusLine(back);
  }

  function saveMark(saved: ComposerDraft & { category: ReviewCategory }) {
    setMarks((current) => {
      const mark: Mark = { id: saved.editingId ?? crypto.randomUUID(), file: saved.file, from: saved.from, to: saved.to, category: saved.category, note: saved.note.trim() };
      return saved.editingId ? current.map((m) => (m.id === saved.editingId ? mark : m)) : [...current, mark];
    });
    closeComposer();
  }

  // Phím tắt khi không gõ chữ và không mở hộp thoại: j / k (hay ↓ / ↑ khi đang ở dòng) đi dòng, Shift để chọn nhiều dòng,
  // Enter mở nhận xét cho khoảng đang chọn, 1–5 mở luôn với loại đó, ] / [ sang file kế / trước, Ctrl + Enter hoàn tất review.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !isTextField(event.target)) {
      event.preventDefault();
      setFinishOpen(true);
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey || isTextField(event.target)) return;
    if (event.key === "]" || event.key === "[") {
      event.preventDefault();
      const next = stepFile(paths, activeFile, event.key === "]" ? 1 : -1);
      if (next) goToFile(next);
      return;
    }
    const onLine = event.target instanceof HTMLElement && event.target.closest(".diff-code") !== null;
    const key = event.key.toLowerCase();
    const delta = key === "j" || (onLine && event.key === "ArrowDown") ? 1 : key === "k" || (onLine && event.key === "ArrowUp") ? -1 : 0;
    if (delta) {
      event.preventDefault();
      const next = stepTarget(targets, cursor, delta);
      if (!next) return;
      if (event.shiftKey) {
        const start = anchor && anchor.file === next.file ? anchor : cursor && cursor.file === next.file ? cursor : next;
        setAnchor(start);
        setPending(selectRange(start, next, true));
      } else {
        setAnchor(next);
        setPending(null);
      }
      setActiveFile(next.file);
      focusLine(next);
      return;
    }
    const target = cursor;
    if (!target) return;
    const range = pending ?? { file: target.file, from: target.line, to: target.line };
    if (event.key === "Enter" && onLine) {
      event.preventDefault();
      openComposer(range);
      return;
    }
    const category = categoryForKey(event.key, REVIEW_CATEGORIES);
    if (category && onLine) {
      event.preventDefault();
      openComposer(range, category);
    }
    if (event.key === "Escape" && pending) setPending(null);
  });
  // Sau khi chấm chỉ còn ] / [ (đi file) có nghĩa; onKey tự bỏ qua phần còn lại vì không còn dòng bấm được.
  const isListening = Boolean(exercise) && !draft && !isFinishOpen;
  useEffect(() => {
    if (!isListening) return;
    const listener = (event: KeyboardEvent) => {
      if (result && !(event.key === "]" || event.key === "[")) return;
      onKey(event);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isListening, result]);

  async function submit() {
    if (!exercise || isSubmitting || !decision) return;
    setSubmitting(true);
    setSubmitError(false);
    try {
      const graded = await api<GradedReview>(`/review-pr/${encodeURIComponent(slug)}/submissions`, { method: "POST", body: toSubmission(marks, decision, summary) });
      setDraft(null);
      setPending(null);
      setFinishOpen(false);
      setSubmittedSummary(summary);
      setResult(graded);
      setCollapsed(new Set());
      saveDraft(slug, []);
      reloadAccess();
      requestAnimationFrame(() => document.getElementById("review-top")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        // Hết lượt giữa chừng (vd. đã nộp bài khác ở tab khác): khoá, không chấm.
        setFinishOpen(false);
        reloadAccess();
        setLoad({ status: "locked" });
      }
      setSubmitError(true);
    } finally {
      setSubmitting(false);
    }
  }

  function retry() {
    setResult(null);
    setMarks([]);
    setSummary("");
    setDecision(null);
    setCursor(null);
    setAnchor(null);
    if (exercise) setLoad({ status: "ready", exercise: { ...exercise, attempts: result?.attempts ?? exercise.attempts, best: result?.best ?? exercise.best } });
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }

  // Từ danh sách lỗi: mở file nếu đang thu gọn, cuộn tới nhận xét mẫu ngay dưới dòng lỗi, nháy dòng đầu của lỗi.
  function openIssue(issue: GradedIssue, location: IssueLocation) {
    expand(location.file);
    requestAnimationFrame(() => {
      const comment = document.getElementById(inlineIssueId(issue.id));
      const line = document.getElementById(lineId(location.file, location.from));
      revealVertically(line ?? comment, { center: true, smooth: !prefersReducedMotion() });
    });
    const key = `${location.file}:${location.from}`;
    setFlash(key);
    window.setTimeout(() => setFlash((current) => (current === key ? null : current)), 1600);
  }

  if (load.status !== "ready") return <LoadState load={load} t={t} locale={locale} access={access} maxLaunched={maxLaunched} onRetry={fetchExercise} />;
  const accessLine = isGuest || accessNote(locale, access, maxLaunched) ? <FeatureAccessNote locale={locale} access={access} isGuest={isGuest} maxLaunched={maxLaunched} /> : null;
  const { pr } = load.exercise;
  const selection: Range | null = draft ? { file: draft.file, from: draft.from, to: draft.to } : pending;
  const tabStop = cursor ?? targets[0] ?? null;
  const additions = load.exercise.files.reduce((sum, f) => sum + f.additions, 0);
  const deletions = load.exercise.files.reduce((sum, f) => sum + f.deletions, 0);
  const tree = (className?: string) => <FileTree files={load.exercise.files} marks={marks} result={result} active={activeFile} t={t} onPick={goToFile} className={className} />;

  return (
    <PageBody className="max-w-[1440px] pb-28 lg:pb-0">
      <div id="review-top" className="scroll-mt-20" />
      <Link href={reviewPrListHref(locale)} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t.back}
      </Link>
      <h1 className="mt-3 max-w-4xl text-title-sm text-balance text-foreground sm:text-title">
        {load.exercise.title[locale]} <span className="font-normal text-muted-foreground">#{pr.number}</span>
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-meta font-semibold", result ? "bg-muted text-foreground" : "bg-primary text-primary-foreground")}>
          <GitPullRequest className="size-3.5" aria-hidden="true" />
          {result?.decision ? t.decisions[result.decision] : t.prOpen}
        </span>
        <p className="min-w-0 text-desc text-muted-foreground">
          {t.wantsToMerge(pr.author, pr.base, pr.branch).map((part, i) =>
            i === 0 ? (
              <span key={i} className="font-semibold text-foreground">
                {part}
              </span>
            ) : i === 2 || i === 4 ? (
              <code key={i} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-meta break-all text-foreground">
                {part}
              </code>
            ) : (
              <span key={i}>{part}</span>
            ),
          )}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
        <LevelMeter level={load.exercise.level.toLowerCase() as "junior" | "mid" | "senior"} label={t.levels[load.exercise.level]} />
        <span>{t.topics[load.exercise.topic] ?? load.exercise.topic}</span>
        <span>{t.minutes(load.exercise.minutes)}</span>
        {load.exercise.attempts > 0 && !result && <span>{t.bestScore(load.exercise.best)}</span>}
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8">
          {result && (
            <div className="rounded-2xl border border-border bg-card p-4 lg:hidden">
              <ScoreSummary result={result} t={t} />
            </div>
          )}
          {result && <SeniorReviewPanel result={result} summary={submittedSummary} t={t} locale={locale} />}
          {result && <IssueList result={result} t={t} locale={locale} onOpen={openIssue} />}

          <article className="overflow-clip rounded-2xl border border-border bg-card">
            <header className="flex min-h-10 flex-wrap items-center gap-x-2 border-b border-border px-4 py-2 text-desc">
              <Bot className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="font-semibold text-foreground">{pr.author}</span>
              <span className="text-muted-foreground">{t.description}</span>
            </header>
            <RichText text={pr.body[locale]} size="desc" className="px-4 py-4" />
            <footer className="flex min-h-10 items-center gap-2 border-t border-border px-4 py-2 font-mono text-meta text-muted-foreground">
              <GitCommitHorizontal className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{pr.commit}</span>
            </footer>
          </article>

          <section aria-labelledby="files-title" className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 id="files-title" className="text-subhead text-foreground">
                {t.filesChanged} <span className="font-normal text-muted-foreground tabular-nums">{load.exercise.files.length}</span>
              </h2>
              <span className="font-mono text-meta tabular-nums">
                <span className="text-diff-add-fg">+{additions}</span> <span className="text-diff-del-fg">−{deletions}</span>
              </span>
              <div role="radiogroup" aria-label={t.viewMode} className="ml-auto hidden gap-0.5 rounded-lg border border-border bg-card p-0.5 lg:flex">
                {(["unified", "split"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => changeMode(value)}
                    className={cn("h-7 cursor-pointer rounded-md px-3 text-meta font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none", mode === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}
                  >
                    {t[value]}
                  </button>
                ))}
              </div>
            </div>
            {/* Điện thoại / tablet: cây file gập lại trên diff (rail chỉ có từ lg). */}
            {load.exercise.files.length > 1 && (
              <details className="overflow-clip rounded-2xl border border-border bg-card lg:hidden">
                <summary className="flex min-h-11 cursor-pointer items-center px-3 text-ui font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring">{t.filesNav}</summary>
                {tree("border-t border-border py-2")}
              </details>
            )}
            {!result && <p className="text-desc text-muted-foreground lg:hidden">{t.howTo}</p>}
            {load.exercise.files.map((file) => (
              <DiffView
                key={file.path}
                file={file}
                t={t}
                locale={locale}
                mode={effectiveMode}
                isCollapsed={collapsed.has(file.path)}
                onToggleCollapsed={() => toggleCollapsed(file.path)}
                marks={marks}
                selection={selection}
                tabStop={tabStop}
                result={result}
                flash={flash}
                composer={isDesktop && draft && draft.file === file.path ? <MarkComposer key={`${draft.file}:${draft.from}:${draft.to}:${draft.editingId ?? ""}`} draft={draft} t={t} onSave={saveMark} onCancel={closeComposer} /> : null}
                onLineClick={onLineClick}
                registerLine={(key, element) => {
                  if (element) lineRefs.current.set(key, element);
                  else lineRefs.current.delete(key);
                }}
                onEdit={(mark) => {
                  setCursor({ file: mark.file, line: mark.to });
                  setDraft({ file: mark.file, from: mark.from, to: mark.to, category: mark.category, note: mark.note, editingId: mark.id });
                }}
                onRemove={(mark) => setMarks((current) => current.filter((m) => m.id !== mark.id))}
                onOpenIssue={(issue) => openIssue(issue, issue.locations[0])}
              />
            ))}
          </section>
        </div>

        <aside className="hidden scrollbar-clean lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pb-6" aria-label={t.yourReview}>
          <div className="space-y-4">
            <div className="overflow-clip rounded-2xl border border-border bg-card py-2">
              <p className="px-3 pb-1 text-label text-muted-foreground">{t.filesNav}</p>
              {tree()}
            </div>
            {result ? (
              <div className="rounded-2xl border border-border bg-card p-4">
                <ScoreSummary result={result} t={t} />
                <ResultActions t={t} locale={locale} onRetry={retry} className="mt-5" />
              </div>
            ) : (
              <ReviewRail t={t} marks={marks} canFinish={!isReadOnly} note={accessLine} onFinish={() => setFinishOpen(true)} onPick={(mark) => focusLine({ file: mark.file, line: mark.to })} />
            )}
          </div>
        </aside>
      </div>

      {/* Điện thoại: thanh nộp dính đáy, ngay trên thanh menu dưới (h-16). pr-20: chừa chỗ cho Otto ở góc phải, không che nút. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background/95 py-3 pr-20 pl-4 backdrop-blur lg:hidden">
        {result ? (
          <div className="flex items-center gap-3">
            <p className="tabular-nums">
              <span className="text-heading text-foreground">{result.score}</span>
              <span className="text-ui text-muted-foreground">{t.of100}</span>
            </p>
            <Button onClick={retry} className="ml-auto h-11">
              <RotateCcw className="size-4" aria-hidden="true" />
              {t.retry}
            </Button>
          </div>
        ) : (
          <>
            {accessLine && <div className="mb-2">{accessLine}</div>}
            <div className="flex items-center gap-3">
              <p className="min-w-0 flex-1 text-ui text-muted-foreground" aria-live="polite">
                {t.marked(marks.length)}
              </p>
              <Button onClick={() => setFinishOpen(true)} disabled={isReadOnly} className="h-11">
                {t.finishReview}
              </Button>
            </div>
          </>
        )}
      </div>

      <Sheet open={Boolean(draft) && !isDesktop} onOpenChange={(open) => !open && closeComposer()}>
        <SheetContent side="bottom" className="max-h-[88dvh] gap-0 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
          {draft && (
            <>
              <SheetHeader className="border-b border-border px-4 py-3">
                <SheetTitle className="text-ui font-semibold">{t.composerTitle(draft.file.split("/").pop() ?? draft.file, t.lineRange(draft.from, draft.to))}</SheetTitle>
              </SheetHeader>
              <MarkComposer key={`${draft.file}:${draft.from}:${draft.to}:${draft.editingId ?? ""}`} draft={draft} t={t} showTitle={false} onSave={saveMark} onCancel={closeComposer} />
            </>
          )}
        </SheetContent>
      </Sheet>

      <SubmitReviewDialog
        open={isFinishOpen && !result && !isReadOnly}
        onOpenChange={setFinishOpen}
        t={t}
        comments={marks.length}
        summary={summary}
        onSummaryChange={setSummary}
        decision={decision}
        onDecisionChange={setDecision}
        isSubmitting={isSubmitting}
        hasError={hasSubmitError}
        onSubmit={submit}
      />
    </PageBody>
  );
}

function ReviewRail({ t, marks, canFinish, note, onFinish, onPick }: { t: ReviewStrings; marks: Mark[]; canFinish: boolean; note: ReactNode; onFinish: () => void; onPick: (mark: Mark) => void }) {
  return (
    <>
      <div className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-subhead text-foreground">{t.yourReview}</h2>
        <p className="mt-1 text-ui text-muted-foreground" aria-live="polite">
          {t.marked(marks.length)}
        </p>
        {marks.length > 0 && (
          <ul className="mt-3 max-h-64 divide-y divide-border overflow-y-auto border-y border-border">
            {marks.map((mark) => (
              <li key={mark.id}>
                <button type="button" onClick={() => onPick(mark)} className="flex min-h-10 w-full cursor-pointer items-center gap-2 px-1 py-1.5 text-left transition-colors duration-150 hover:bg-item-hover focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none">
                  <CategorySwatch category={mark.category} />
                  <span className="shrink-0 font-mono text-meta text-foreground">
                    {mark.file.split("/").pop()}:{mark.from === mark.to ? mark.from : `${mark.from}–${mark.to}`}
                  </span>
                  <span className="min-w-0 truncate text-meta text-muted-foreground">{mark.note || t.categories[mark.category]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button onClick={onFinish} disabled={!canFinish} className="mt-4 h-12 w-full text-lead">
          {t.finishReview}
        </Button>
        <p className="mt-2 text-meta text-muted-foreground">{t.submitHint}</p>
        {note && <div className="mt-2">{note}</div>}
      </div>
      <div className="border border-border p-4">
        <p className="text-desc text-muted-foreground">{t.howTo}</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
          {t.keys.map(([key, label]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-border-strong bg-background px-1.5 font-mono text-meta whitespace-nowrap text-foreground">{key}</kbd>
              </dt>
              <dd className="text-meta text-muted-foreground">{label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}

function ResultActions({ t, locale, onRetry, className }: { t: ReviewStrings; locale: Locale; onRetry: () => void; className?: string }) {
  return (
    <div className={className}>
      <Button onClick={onRetry} className="h-12 w-full text-lead">
        <RotateCcw className="size-4" aria-hidden="true" />
        {t.retry}
      </Button>
      <Button asChild variant="outline" className="mt-2 h-10 w-full">
        <Link href={reviewPrListHref(locale)}>{t.backToList}</Link>
      </Button>
    </div>
  );
}

function loadFailure(error: unknown): "missing" | "locked" | "error" {
  if (error instanceof ApiError && error.status === 404) return "missing";
  if (error instanceof ApiError && error.status === 403) return "locked";
  return "error";
}

function LoadState({ load, t, locale, access, maxLaunched, onRetry }: { load: Exclude<Load, { status: "ready" }>; t: ReviewStrings; locale: Locale; access: FeatureAccess | null; maxLaunched: boolean; onRetry: () => void }) {
  if (load.status === "locked") {
    return (
      <PageBody className="max-w-[1440px]">
        <FeatureLockCard locale={locale} access={access} maxLaunched={maxLaunched} backHref={reviewPrListHref(locale)} backLabel={t.backToList} />
      </PageBody>
    );
  }
  if (load.status === "loading") {
    return (
      <PageBody className="max-w-[1440px]">
        <p className="sr-only" role="status">
          {t.loading}
        </p>
        <Skeleton className="h-5 w-28" />
        <Skeleton className="mt-4 h-9 w-full max-w-xl" />
        <Skeleton className="mt-3 h-5 w-full max-w-md" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-4">
            <Skeleton className="h-40" />
            <Skeleton className="h-96" />
          </div>
          <Skeleton className="hidden h-72 lg:block" />
        </div>
      </PageBody>
    );
  }
  return (
    <PageBody className="max-w-xl">
      <h1 className="text-heading text-foreground">{load.status === "missing" ? t.notFound : t.loadError}</h1>
      <div className="mt-6 flex gap-2">
        {load.status === "error" && <Button onClick={onRetry}>{t.retryLoad}</Button>}
        <Button asChild variant="outline">
          <Link href={reviewPrListHref(locale)}>{t.backToList}</Link>
        </Button>
      </div>
    </PageBody>
  );
}
