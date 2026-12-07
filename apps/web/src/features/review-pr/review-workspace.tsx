"use client";

import { ArrowLeft, Bot, GitCommitHorizontal, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/features/api/client";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale } from "@/lib/i18n";
import { DiffView, lineId } from "./diff-view";
import { MarkComposer, type ComposerDraft } from "./mark-composer";
import { CategorySwatch, RichText, useIsDesktop } from "./parts";
import { categoryForKey, lineTargets, loadDraft, revealVertically, saveDraft, selectRange, stepTarget, targetKey, toSubmission, type LineTarget } from "./review-model";
import { IssueCards, ScoreSummary } from "./review-results";
import { reviewStrings, type ReviewStrings } from "./strings";
import { REVIEW_CATEGORIES, type GradedIssue, type GradedReview, type IssueLocation, type Mark, type ReviewCategory, type ReviewExercise } from "./types";

type Load = { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "ready"; exercise: ReviewExercise };
type Range = { file: string; from: number; to: number };

function isTextField(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Màn làm bài: PR như trên GitHub (mô tả của agent, diff từng file), người học bấm dòng để gắn loại lỗi + ghi chú, nộp để
// API chấm. Trước khi nộp không có gì về đáp án trên trình duyệt (kể cả số lỗi). Desktop: diff trái, rail phải dính;
// điện thoại: diff cuộn ngang trong khung, nhận xét bằng bottom sheet, thanh nộp dính đáy (trên thanh menu).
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
  const [isConfirmOpen, setConfirmOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const lineRefs = useRef(new Map<string, HTMLButtonElement>());
  const isDesktop = useIsDesktop();
  const exercise = load.status === "ready" ? load.exercise : null;
  const targets = exercise ? lineTargets(exercise.files) : [];
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    api<ReviewExercise>(`/review-pr/${encodeURIComponent(slug)}`)
      .then((data) => {
        if (!isCurrent) return;
        setLoad({ status: "ready", exercise: data });
        // Nháp còn lại từ lần trước (cùng trình duyệt): chỉ giữ nhận xét còn trỏ đúng file / dòng.
        setMarks(loadDraft(slug).filter((m) => data.files.some((f) => f.path === m.file && m.from >= 1 && m.to <= f.lineCount && m.from <= m.to) && REVIEW_CATEGORIES.includes(m.category)));
      })
      .catch((error: unknown) => isCurrent && setLoad({ status: error instanceof ApiError && error.status === 404 ? "missing" : "error" }));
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
  // Enter mở nhận xét cho khoảng đang chọn, 1–4 mở luôn với loại lỗi đó.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || isTextField(event.target)) return;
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
  const isListening = Boolean(exercise) && !result && !draft && !isConfirmOpen;
  useEffect(() => {
    if (!isListening) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isListening]);

  async function submit(confirmed = false) {
    if (!exercise || isSubmitting) return;
    if (!marks.length && !confirmed) {
      setConfirmOpen(true);
      return;
    }
    setConfirmOpen(false);
    setSubmitting(true);
    setSubmitError(false);
    try {
      const graded = await api<GradedReview>(`/review-pr/${encodeURIComponent(slug)}/submissions`, { method: "POST", body: toSubmission(marks) });
      setDraft(null);
      setPending(null);
      setResult(graded);
      saveDraft(slug, []);
      requestAnimationFrame(() => document.getElementById("review-top")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" }));
    } catch {
      setSubmitError(true);
    } finally {
      setSubmitting(false);
    }
  }

  function retry() {
    setResult(null);
    setMarks([]);
    setCursor(null);
    setAnchor(null);
    if (exercise) setLoad({ status: "ready", exercise: { ...exercise, attempts: result?.attempts ?? exercise.attempts, best: result?.best ?? exercise.best } });
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }

  function locate(location: IssueLocation) {
    revealVertically(document.getElementById(lineId(location.file, location.from)), { center: true, smooth: !prefersReducedMotion() });
    const key = `${location.file}:${location.from}`;
    setFlash(key);
    window.setTimeout(() => setFlash((current) => (current === key ? null : current)), 1600);
  }

  function showIssue(issue: GradedIssue) {
    document.getElementById(`issue-${issue.id}`)?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }

  if (load.status !== "ready") return <LoadState load={load} t={t} locale={locale} onRetry={fetchExercise} />;
  const { pr } = load.exercise;
  const selection: Range | null = draft ? { file: draft.file, from: draft.from, to: draft.to } : pending;
  const tabStop = cursor ?? targets[0] ?? null;
  const additions = load.exercise.files.reduce((sum, f) => sum + f.additions, 0);
  const deletions = load.exercise.files.reduce((sum, f) => sum + f.deletions, 0);

  return (
    <PageBody className="max-w-[1320px] pb-28 lg:pb-0 min-[1700px]:ml-0">
      <div id="review-top" className="scroll-mt-20" />
      <Link href={localePath(locale, "/review-pr/")} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t.back}
      </Link>
      <h1 className="mt-3 max-w-4xl text-title-sm text-balance text-foreground sm:text-title">
        {load.exercise.title[locale]} <span className="font-normal text-muted-foreground">#{pr.number}</span>
      </h1>
      <p className="mt-3 text-desc text-muted-foreground">
        {t.wantsToMerge(pr.author, pr.base, pr.branch).map((part, i) =>
          i === 0 ? (
            <span key={i} className="font-semibold text-foreground">
              {part}
            </span>
          ) : i === 2 || i === 4 ? (
            <code key={i} className="bg-muted px-1.5 py-0.5 font-mono text-meta text-foreground">
              {part}
            </code>
          ) : (
            <span key={i}>{part}</span>
          ),
        )}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
        <LevelMeter level={load.exercise.level.toLowerCase() as "junior" | "mid" | "senior"} label={t.levels[load.exercise.level]} />
        <span>{t.topics[load.exercise.topic] ?? load.exercise.topic}</span>
        <span>{t.minutes(load.exercise.minutes)}</span>
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
          {result && (
            <div className="border border-border bg-card p-4 lg:hidden">
              <ScoreSummary result={result} t={t} />
            </div>
          )}
          {result && <IssueCards result={result} t={t} locale={locale} onLocate={locate} />}

          <article className="border border-border bg-card">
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
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="files-title" className="text-subhead text-foreground">
                {t.filesChanged} <span className="font-normal text-muted-foreground tabular-nums">{load.exercise.files.length}</span>
              </h2>
              <span className="font-mono text-meta tabular-nums">
                <span className="text-diff-add-fg">+{additions}</span> <span className="text-diff-del-fg">−{deletions}</span>
              </span>
            </div>
            {!result && <p className="text-desc text-muted-foreground lg:hidden">{t.howTo}</p>}
            {load.exercise.files.map((file) => (
              <DiffView
                key={file.path}
                file={file}
                t={t}
                locale={locale}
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
                onShowIssue={showIssue}
              />
            ))}
          </section>
        </div>

        <aside className="hidden lg:sticky lg:top-20 lg:block" aria-label={t.yourReview}>
          {result ? (
            <div className="border border-border bg-card p-4">
              <ScoreSummary result={result} t={t} />
              <ResultActions t={t} locale={locale} onRetry={retry} className="mt-5" />
            </div>
          ) : (
            <ReviewRail t={t} marks={marks} isSubmitting={isSubmitting} hasError={hasSubmitError} onSubmit={() => submit()} onPick={(mark) => focusLine({ file: mark.file, line: mark.to })} />
          )}
        </aside>
      </div>

      {/* Điện thoại: thanh nộp dính đáy, ngay trên thanh menu dưới (h-16). */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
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
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-ui text-muted-foreground" aria-live="polite">
              {t.marked(marks.length)}
            </p>
            <Button onClick={() => submit()} disabled={isSubmitting} className="h-11">
              {isSubmitting ? t.submitting : t.submit}
            </Button>
          </div>
        )}
        {hasSubmitError && !result && (
          <p role="alert" className="mt-2 text-meta text-destructive">
            {t.submitError}
          </p>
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

      <Dialog open={isConfirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.confirmEmptyTitle}</DialogTitle>
            <DialogDescription>{t.confirmEmptyBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              {t.cancel}
            </Button>
            <Button onClick={() => submit(true)}>{t.confirmEmptyOk}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageBody>
  );
}

function ReviewRail({ t, marks, isSubmitting, hasError, onSubmit, onPick }: { t: ReviewStrings; marks: Mark[]; isSubmitting: boolean; hasError: boolean; onSubmit: () => void; onPick: (mark: Mark) => void }) {
  return (
    <div className="space-y-4">
      <div className="border border-border bg-card p-4">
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
        <Button onClick={onSubmit} disabled={isSubmitting} className="mt-4 h-12 w-full text-lead">
          {isSubmitting ? t.submitting : t.submit}
        </Button>
        {hasError && (
          <p role="alert" className="mt-2 text-meta text-destructive">
            {t.submitError}
          </p>
        )}
        <p className="mt-2 text-meta text-muted-foreground">{t.submitHint}</p>
      </div>
      <div className="border border-border p-4">
        <p className="text-desc text-muted-foreground">{t.howTo}</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
          {t.keys.map(([key, label]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="inline-flex h-6 min-w-6 items-center justify-center border border-border-strong bg-background px-1.5 font-mono text-meta text-foreground">{key}</kbd>
              </dt>
              <dd className="text-meta text-muted-foreground">{label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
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
        <Link href={localePath(locale, "/review-pr/")}>{t.backToList}</Link>
      </Button>
    </div>
  );
}

function LoadState({ load, t, locale, onRetry }: { load: Exclude<Load, { status: "ready" }>; t: ReviewStrings; locale: Locale; onRetry: () => void }) {
  if (load.status === "loading") {
    return (
      <PageBody className="max-w-[1320px]">
        <p className="sr-only" role="status">
          {t.loading}
        </p>
        <Skeleton className="h-5 w-28 rounded-none" />
        <Skeleton className="mt-4 h-9 w-full max-w-xl rounded-none" />
        <Skeleton className="mt-3 h-5 w-full max-w-md rounded-none" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-4">
            <Skeleton className="h-40 rounded-none" />
            <Skeleton className="h-96 rounded-none" />
          </div>
          <Skeleton className="hidden h-72 rounded-none lg:block" />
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
          <Link href={localePath(locale, "/review-pr/")}>{t.backToList}</Link>
        </Button>
      </div>
    </PageBody>
  );
}
