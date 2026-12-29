"use client";

import { ArrowLeft, BellRing, Check, CircleCheck, Clock, Flag, Lightbulb, LoaderCircle, Play, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { JavaEditorHandle } from "@/features/coderun/java-editor";
import { pollDelay } from "@/features/coderun/poll";
import { QuizText } from "@/features/interview/quiz-text";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { accessNote, canWork, type FeatureAccess } from "@/features/pro/entitlements";
import { FeatureAccessNote, FeatureLockCard } from "@/features/pro/feature-access-note";
import { useFeatureAccess } from "@/features/pro/use-feature-access";
import { useMaxLaunched } from "@/features/pro/use-max-launched";
import { type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { abandonAttempt, answerRootCause, fetchLab, fetchResult, fetchTelemetry, fetchVerification, isVerificationDone, resolveAttempt, revealHint, startAttempt, startVerification } from "./api";
import { CodeView } from "./code-view";
import { draftKey, draftToSave, elapsedSeconds, formatClock, nextHintCost, parseDraft, verifyFiles } from "./console-model";
import { ScoringRules } from "./lab-list";
import { LogsView } from "./logs-view";
import { MetricsView } from "./metrics-view";
import { levelKey, SeverityTag } from "./parts";
import { ResultView } from "./result-view";
import { incidentStrings, type IncidentStrings } from "./strings";
import type { Attempt, LabDetail, LabDiagnostic, LabResult, Telemetry, Verification } from "./types";
import { VerifyPanel, type VerifyNotice } from "./verify-panel";
import { incidentLabsListHref } from "./gate";

// locked: 403 max_required (hết lượt thử, chưa từng mở lab này): API không gửi lab.
type Load = { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "locked" } | { status: "ready"; lab: LabDetail };
type Tab = "metrics" | "logs" | "code" | "verify";
type Held = { attempt: Attempt; receivedAt: number };
type TelemetryLoad = { status: "idle" | "loading" | "error" } | { status: "ready"; data: Telemetry };

function readDraft(attemptId: string) {
  try {
    return window.localStorage.getItem(draftKey(attemptId));
  } catch {
    return null;
  }
}

function writeDraft(attemptId: string, edits: Record<string, string> | null) {
  try {
    if (!edits || !Object.keys(edits).length) window.localStorage.removeItem(draftKey(attemptId));
    else window.localStorage.setItem(draftKey(attemptId), JSON.stringify(edits));
  } catch {
    // Trình duyệt chặn bộ nhớ (chế độ riêng tư…): bản sửa chỉ sống tới khi đóng trang.
  }
}

// Bàn trực sự cố: alert → metrics → log → code → sửa → kiểm chứng trong sandbox → trả lời nguyên nhân gốc → đóng sự cố,
// điểm và postmortem. Ba trạng thái theo lượt của người xem: chưa nhận alert (thẻ alert + "Nhận alert và bắt đầu"),
// đang trực (thanh lệnh dính + cột alert / nguyên nhân gốc / gợi ý + tab Metrics / Log / Code / Kiểm chứng), đã xong
// (điểm + postmortem). Mọi quyết định (gợi ý, đáp án, đã sửa chưa, điểm) nằm ở API; trang chỉ hiện.
export function LabConsole({ slug, locale }: { slug: string; locale: Locale }) {
  const t = incidentStrings(locale);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [reload, setReload] = useState(0);
  const [held, setHeld] = useState<Held | null>(null);
  const [result, setResult] = useState<LabResult | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryLoad>({ status: "idle" });
  const [tab, setTab] = useState<Tab>("metrics");
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set(["metrics"]));
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState("");
  const [run, setRun] = useState<Verification | null>(null);
  const [notice, setNotice] = useState<VerifyNotice>(null);
  const [busy, setBusy] = useState<null | "start" | "hint" | "answer" | "verify" | "resolve" | "abandon">(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "hint" | "abandon">(null);
  const [pendingLine, setPendingLine] = useState<{ path: string; line: number } | null>(null);
  const editor = useRef<JavaEditorHandle>(null);
  const alive = useRef(true);
  const lab = load.status === "ready" ? load.lab : null;
  const attempt = held?.attempt ?? null;
  const isActive = attempt?.status === "ACTIVE";
  // Lượt thử Pro Max (Free 1 lab, Pro 3): dòng cạnh nút nhận alert; lượt trừ ở API khi bắt đầu lượt trực đầu tiên.
  const { user } = useCurrentUser();
  const { access, reload: reloadAccess } = useFeatureAccess("incident-lab", slug, Boolean(user));
  const maxLaunched = useMaxLaunched();
  const isReadOnly = Boolean(access && access.allowed && !canWork(access));

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const hold = useCallback((next: Attempt) => setHeld({ attempt: next, receivedAt: Date.now() }), []);

  useEffect(() => {
    let isCurrent = true;
    fetchLab(slug)
      .then(async (data) => {
        if (!isCurrent) return;
        setLoad({ status: "ready", lab: data });
        setSelected(data.files.find((f) => f.editable)?.path ?? data.files[0]?.path ?? "");
        if (data.attempt) hold(data.attempt);
        // Lượt gần nhất đã xong: mở thẳng màn kết quả.
        if (data.attempt && data.attempt.status !== "ACTIVE") {
          const finished = await fetchResult(data.attempt.id).catch(() => null);
          if (isCurrent) setResult(finished);
        }
      })
      .catch((error: unknown) => isCurrent && setLoad({ status: loadFailure(error) }));
    return () => {
      isCurrent = false;
    };
  }, [slug, reload, hold]);

  // Log và metrics (~300 KB, API cho trình duyệt giữ 1 giờ): tải khi bắt đầu trực.
  useEffect(() => {
    if (!isActive || telemetry.status !== "idle") return;
    Promise.resolve()
      .then(() => {
        if (alive.current) setTelemetry({ status: "loading" });
        return fetchTelemetry(slug);
      })
      .then((data) => alive.current && setTelemetry({ status: "ready", data }))
      .catch(() => alive.current && setTelemetry({ status: "error" }));
  }, [isActive, slug, telemetry.status]);

  // Bản sửa theo lượt: đọc khi đổi lượt, ghi (bỏ các file đã về bản gốc) sau khi ngừng gõ.
  const attemptId = attempt?.id ?? null;
  // Đổi lượt: nạp bản nháp của lượt đó ngay trong lúc render (mẫu "điều chỉnh state khi prop đổi" của React).
  const [draftFor, setDraftFor] = useState<string | null>(null);
  if (attemptId && lab && draftFor !== attemptId) {
    setDraftFor(attemptId);
    setEdits(parseDraft(readDraft(attemptId), lab.files));
  }
  useEffect(() => {
    if (!attemptId || !lab || !isActive) return;
    const timer = window.setTimeout(() => writeDraft(attemptId, draftToSave(edits, lab.files)), 500);
    return () => window.clearTimeout(timer);
  }, [attemptId, edits, isActive, lab]);

  // Bấm lỗi biên dịch: mở tab Code ở đúng file rồi nhảy tới dòng (editor tải lười và dựng lại theo file, nên đợi nó sẵn sàng).
  useEffect(() => {
    if (!pendingLine || tab !== "code" || selected !== pendingLine.path) return;
    let tries = 0;
    let timer = 0;
    const attemptFocus = () => {
      if (editor.current) {
        editor.current.focusLine(pendingLine.line);
        setPendingLine(null);
      } else if (tries++ < 40) timer = window.setTimeout(attemptFocus, 50);
    };
    attemptFocus();
    return () => window.clearTimeout(timer);
  }, [pendingLine, tab, selected]);

  function openTab(next: Tab) {
    setTab(next);
    setVisited((current) => (current.has(next) ? current : new Set(current).add(next)));
  }

  function fail(error: unknown) {
    setActionError(error instanceof ApiError && error.status === 409 ? error.message || t.actionError : t.actionError);
  }

  async function start() {
    if (busy) return;
    setBusy("start");
    setActionError(null);
    try {
      const next = await startAttempt(slug);
      reloadAccess();
      hold(next);
      setResult(null);
      setRun(null);
      setNotice(null);
      setEdits({});
      openTab("metrics");
      window.scrollTo({ top: 0 });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        // Max đã hết (chỉ xem lại): báo tại chỗ; hết lượt thử (vd. vừa bắt đầu lab khác ở tab khác): khoá cả trang.
        reloadAccess();
        if (access?.readOnly) setActionError(accessNote(locale, access, maxLaunched) ?? t.actionError);
        else setLoad({ status: "locked" });
      } else fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function takeHint() {
    if (!attempt || busy) return;
    setDialog(null);
    setBusy("hint");
    setActionError(null);
    try {
      hold(await revealHint(attempt.id));
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function answer(option: string) {
    if (!attempt || busy) return;
    setBusy("answer");
    setActionError(null);
    try {
      hold(await answerRootCause(attempt.id, option));
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function verify() {
    if (!attempt || !lab || !isActive || busy === "verify") return;
    setBusy("verify");
    setNotice(null);
    setRun(null);
    openTab("verify");
    try {
      let current = await startVerification(attempt.id, verifyFiles(lab.files, edits));
      if (!alive.current) return;
      setRun(current);
      for (let i = 0; !isVerificationDone(current) && alive.current; i++) {
        await new Promise((resolve) => window.setTimeout(resolve, pollDelay(i)));
        current = await fetchVerification(attempt.id, current.id);
        if (alive.current) setRun(current);
      }
      if (alive.current) hold(current.attempt);
      if (current.status === "FAILED" && !current.result) setNotice({ tone: "error", text: t.runFailed });
    } catch (error) {
      const seconds = error instanceof ApiError ? (error.retryAfter ?? 10) : 0;
      const text = error instanceof ApiError && error.status === 429 ? t.rateLimited(seconds) : error instanceof ApiError && error.status === 503 ? t.offline : error instanceof ApiError && error.status === 409 ? error.message || t.actionError : t.actionError;
      if (alive.current) setNotice({ tone: error instanceof ApiError && error.status === 429 ? "info" : "error", text });
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  async function finish(kind: "resolve" | "abandon") {
    if (!attempt || busy) return;
    setDialog(null);
    setBusy(kind);
    setActionError(null);
    try {
      const finished = kind === "resolve" ? await resolveAttempt(attempt.id) : await abandonAttempt(attempt.id);
      hold(finished.attempt);
      setResult(finished);
      writeDraft(attempt.id, null);
      window.scrollTo({ top: 0 });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  function locate(diagnostic: LabDiagnostic) {
    setSelected(diagnostic.path);
    openTab("code");
    setPendingLine({ path: diagnostic.path, line: diagnostic.line });
  }

  if (!lab) return <LoadState load={load as Exclude<Load, { status: "ready" }>} t={t} locale={locale} access={access} maxLaunched={maxLaunched} onRetry={() => (setLoad({ status: "loading" }), setReload((n) => n + 1))} />;

  const header = <LabHeader lab={lab} t={t} locale={locale} />;

  // Chưa nhận alert (hoặc lượt xong mà chưa tải được kết quả): thẻ alert + bắt đầu.
  if (!attempt || (!isActive && !result)) {
    return (
      <Frame>
        {header}
        <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,44rem)_20rem]">
          <div className="min-w-0">
            <AlertCard lab={lab} t={t} locale={locale} isFiring />
            <p className="mt-5 max-w-[65ch] text-lead text-foreground/85">{lab.summary[locale]}</p>
            <Button onClick={start} disabled={busy === "start" || isReadOnly} className="mt-6 h-12 px-6 text-lead">
              {busy === "start" ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <BellRing className="size-4" aria-hidden="true" />}
              {busy === "start" ? t.acknowledging : t.acknowledge}
            </Button>
            <p className="mt-2 text-meta text-muted-foreground">{t.startNote(lab.minutes)}</p>
            <FeatureAccessNote locale={locale} access={access} isGuest={!user} maxLaunched={maxLaunched} className="mt-1" />
            {actionError && (
              <p role="alert" className="mt-3 text-desc text-destructive">
                {actionError}
              </p>
            )}
            <section aria-labelledby="steps-title" className="mt-8">
              <h2 id="steps-title" className="text-subhead text-foreground">
                {t.stepsTitle}
              </h2>
              <ol className="mt-2 max-w-[65ch] list-decimal space-y-1.5 pl-6 text-lead text-foreground/85 marker:text-muted-foreground">
                {t.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          </div>
          <ScoringRules t={t} />
        </div>
      </Frame>
    );
  }

  if (result && !isActive) {
    return (
      <Frame>
        {header}
        <div className="mt-6">
          <ResultView lab={lab} result={result} t={t} locale={locale} onRetry={start} isStarting={busy === "start"} />
        </div>
      </Frame>
    );
  }

  const isFixed = Boolean(attempt.fixedAt);
  const isAnswered = Boolean(attempt.rootCause);
  const canResolve = isFixed && isAnswered;
  const hintsLeft = Math.max(0, lab.hintsTotal - attempt.hintsUsed);
  const diagnostics = run?.result?.diagnostics ?? [];
  const tabs: { id: Tab; label: string; badge?: ReactNode }[] = [
    { id: "metrics", label: t.tabs.metrics, badge: telemetry.status === "ready" ? <Count n={telemetry.data.metrics.panels.length} /> : null },
    { id: "logs", label: t.tabs.logs, badge: telemetry.status === "ready" ? <Count n={telemetry.data.logs.entries.length} /> : null },
    { id: "code", label: t.tabs.code, badge: <Count n={lab.files.length} /> },
    {
      id: "verify",
      label: t.tabs.verify,
      badge:
        busy === "verify" ? (
          <LoaderCircle className="size-3.5 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
        ) : run?.result ? (
          run.result.fixed ? (
            <Check className="size-3.5 text-success" aria-label={t.passed} />
          ) : (
            <X className="size-3.5 text-destructive" aria-label={t.failed} />
          )
        ) : null,
    },
  ];

  return (
    <Frame>
      {header}

      {/* Thanh lệnh: dính dưới header của app; điện thoại hai hàng (đồng hồ, gợi ý, bỏ cuộc | kiểm chứng, đóng sự cố). */}
      <div className="sticky top-14 z-20 -mx-4 mt-4 border-y border-border bg-background px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex min-h-14 flex-wrap items-center gap-2 py-2 sm:flex-nowrap sm:gap-3 sm:overflow-x-auto">
          <Timer held={held!} minutes={lab.minutes} t={t} />
          <span className="mx-1 hidden h-8 w-px shrink-0 bg-border sm:block" aria-hidden="true" />
          <Button variant="outline" onClick={() => setDialog("hint")} disabled={!hintsLeft || busy !== null} className="shrink-0">
            <Lightbulb className="size-4" aria-hidden="true" />
            {hintsLeft ? t.hintsLeft(hintsLeft) : t.noHintsLeft}
          </Button>
          <Button variant={isFixed ? "outline" : "default"} onClick={verify} disabled={busy !== null} className="order-2 shrink-0 sm:order-none">
            {busy === "verify" ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
            {busy === "verify" ? t.verifying : t.verify}
          </Button>
          <Button variant={isFixed ? "default" : "outline"} onClick={() => finish("resolve")} disabled={!canResolve || busy !== null} title={canResolve ? undefined : t.resolveNeeds} className="order-2 shrink-0 sm:order-none">
            {busy === "resolve" ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CircleCheck className="size-4" aria-hidden="true" />}
            {busy === "resolve" ? t.resolving : t.resolve}
          </Button>
          <Button variant="ghost" onClick={() => setDialog("abandon")} disabled={busy !== null} className="order-1 ml-auto shrink-0 text-muted-foreground sm:order-none">
            <Flag className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t.giveUp}</span>
          </Button>
        </div>
        {actionError && (
          <p role="alert" className="pb-2 text-meta text-destructive">
            {actionError}
          </p>
        )}
      </div>

      <p className="mt-4 min-h-5.5 text-desc text-muted-foreground">{canResolve ? null : t.resolveNeeds}</p>

      {/* Điện thoại: alert, gợi ý, số liệu / log / code rồi mới tới câu hỏi nguyên nhân gốc (đúng thứ tự làm). Từ lg: hai cột. */}
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] 2xl:grid-cols-[23rem_minmax(0,1fr)]">
        <div className="contents lg:block lg:min-w-0 lg:space-y-4">
          <div className="min-w-0">
            <AlertCard lab={lab} t={t} locale={locale} isFiring={!isFixed} />
          </div>
          <div className="order-2 min-w-0 lg:order-none">
            <RootCausePanel lab={lab} attempt={attempt} t={t} locale={locale} isBusy={busy === "answer"} onAnswer={answer} />
          </div>
          {attempt.hints.length > 0 && (
            <section aria-labelledby="hints-title" className="min-w-0 rounded-2xl border border-border bg-card p-4">
              <h2 id="hints-title" className="flex items-center gap-2 text-ui font-semibold text-foreground">
                <Lightbulb className="size-4 text-warning" aria-hidden="true" />
                {t.hints}
              </h2>
              <ol className="mt-2 space-y-3">
                {attempt.hints.map((hint, i) => (
                  <li key={i}>
                    <p className="text-label text-muted-foreground">{t.hint(i + 1)}</p>
                    <p className="mt-0.5 text-desc text-foreground">{hint[locale]}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <div className="order-1 min-w-0 lg:order-none">
          <div role="tablist" aria-label={t.incident} className="incident-tabs flex overflow-x-auto border-b border-border">
            {tabs.map((item) => (
              <button
                key={item.id}
                id={`tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                aria-controls={`panel-${item.id}`}
                onClick={() => openTab(item.id)}
                className={cn(
                  "-mb-px inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 text-ui transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
                  tab === item.id ? "border-primary font-semibold text-foreground" : "border-transparent font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
                {item.badge}
              </button>
            ))}
          </div>
          <div className="pt-4">
            <TabPanel id="metrics" current={tab}>
              <TelemetryGate telemetry={telemetry} t={t} onRetry={() => setTelemetry({ status: "idle" })}>
                {(data) => <MetricsView metrics={data.metrics} t={t} locale={locale} />}
              </TelemetryGate>
            </TabPanel>
            <TabPanel id="logs" current={tab}>
              {visited.has("logs") && (
                <TelemetryGate telemetry={telemetry} t={t} onRetry={() => setTelemetry({ status: "idle" })}>
                  {(data) => <LogsView entries={data.logs.entries} metrics={data.metrics} t={t} />}
                </TelemetryGate>
              )}
            </TabPanel>
            <TabPanel id="code" current={tab}>
              {visited.has("code") && (
                <>
                  <CodeView
                    files={lab.files}
                    edits={edits}
                    selected={selected}
                    onSelect={setSelected}
                    onEdit={(path, content) => setEdits((current) => ({ ...current, [path]: content }))}
                    onReset={(path) => {
                      setEdits((current) => {
                        const next = { ...current };
                        delete next[path];
                        return next;
                      });
                    }}
                    diagnostics={diagnostics}
                    editorRef={editor}
                    onVerify={verify}
                    isActive={isActive}
                    t={t}
                  />
                  <p className="mt-2 text-meta text-muted-foreground">{t.editHelp}</p>
                </>
              )}
            </TabPanel>
            <TabPanel id="verify" current={tab}>
              <VerifyPanel lab={lab} run={run} notice={notice} isBusy={busy === "verify"} t={t} locale={locale} onLocate={locate} />
            </TabPanel>
          </div>
        </div>
      </div>

      <Dialog open={dialog === "hint"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.hintConfirmTitle}</DialogTitle>
            <DialogDescription>{t.hintConfirmBody(nextHintCost(attempt.hintsUsed))}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              {t.cancel}
            </Button>
            <Button onClick={takeHint}>{t.hintConfirmOk}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "abandon"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.giveUpTitle}</DialogTitle>
            <DialogDescription>{t.giveUpBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              {t.cancel}
            </Button>
            <Button variant="destructive" onClick={() => finish("abandon")}>
              {t.giveUpOk}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Frame>
  );
}

// Khung màn: neo trái, dùng hết bề ngang tới 150rem (sidebar thu gọn ở màn 1920 vẫn không có lề trống lớn).
function Frame({ children }: { children: ReactNode }) {
  return <div className="max-w-[150rem] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">{children}</div>;
}

function Count({ n }: { n: number }) {
  return <span className="rounded-md bg-muted px-1.5 text-meta font-medium text-muted-foreground tabular-nums">{n}</span>;
}

function TabPanel({ id, current, children }: { id: Tab; current: Tab; children: ReactNode }) {
  return (
    <div id={`panel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={current !== id}>
      {children}
    </div>
  );
}

function TelemetryGate({ telemetry, t, onRetry, children }: { telemetry: TelemetryLoad; t: IncidentStrings; onRetry: () => void; children: (data: Telemetry) => ReactNode }) {
  if (telemetry.status === "ready") return <>{children(telemetry.data)}</>;
  if (telemetry.status === "error") {
    return (
      <div className="rounded-2xl border border-border bg-card px-4 py-8">
        <p className="text-desc text-foreground">{t.telemetryError}</p>
        <Button variant="outline" onClick={onRetry} className="mt-3">
          {t.retryLoad}
        </Button>
      </div>
    );
  }
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">
        {t.logsLoading}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-56" />
        ))}
      </div>
    </div>
  );
}

function LabHeader({ lab, t, locale }: { lab: LabDetail; t: IncidentStrings; locale: Locale }) {
  return (
    <header>
      <Link href={incidentLabsListHref(locale)} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t.back}
      </Link>
      <h1 className="mt-3 max-w-5xl text-title-sm text-balance text-foreground sm:text-title">{lab.title[locale]}</h1>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
        <SeverityTag severity={lab.alert.severity} t={t} />
        <LevelMeter level={levelKey(lab.level)} label={t.levels[lab.level]} />
        <span>{t.minutes(lab.minutes)}</span>
        <span className="font-mono">{lab.service}</span>
      </div>
    </header>
  );
}

// Đồng hồ riêng một component: chỉ nó vẽ lại mỗi giây. Quá số phút của bài thì chữ cam, quá 3 lần thì đỏ (hết điểm thời gian).
function Timer({ held, minutes, t }: { held: Held; minutes: number; t: IncidentStrings }) {
  const [now, setNow] = useState(() => Date.now());
  const isRunning = !held.attempt.finishedAt && !held.attempt.fixedAt;
  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);
  // Thời gian tính điểm dừng ở lần kiểm chứng qua đầu tiên (fixedAt): đồng hồ đứng ở đó.
  const frozenAt = held.attempt.finishedAt ?? held.attempt.fixedAt;
  const seconds = elapsedSeconds({ ...held.attempt, finishedAt: frozenAt }, held.receivedAt, now);
  const tone = seconds > minutes * 180 ? "text-destructive" : seconds > minutes * 60 ? "text-warning" : "text-foreground";
  return (
    <div className="flex shrink-0 items-center gap-2" title={t.timer}>
      <Clock className={cn("size-4", tone)} aria-hidden="true" />
      <span className="sr-only">{t.timer}</span>
      <span className={cn("font-mono text-subhead font-bold tabular-nums", tone)} role="timer" aria-live="off">
        {formatClock(seconds)}
      </span>
      <span className="hidden text-meta text-muted-foreground sm:inline">{t.target(minutes)}</span>
    </div>
  );
}

function AlertCard({ lab, t, locale, isFiring }: { lab: LabDetail; t: IncidentStrings; locale: Locale; isFiring: boolean }) {
  const started = new Date(lab.alert.startedAt);
  const when = `${started.toISOString().slice(0, 10)} ${started.toISOString().slice(11, 16)} ${t.utc}`;
  return (
    <section aria-labelledby="alert-title" className="overflow-clip rounded-2xl border border-border bg-card">
      <div className="flex h-10 items-center gap-2 border-b border-border px-4">
        <span className={cn("size-2 rounded-full", isFiring ? "bg-destructive" : "bg-success")} aria-hidden="true" />
        <span className="text-ui font-semibold text-foreground">{t.alert}</span>
        <SeverityTag severity={lab.alert.severity} t={t} className="ml-auto" />
      </div>
      <div className="px-4 py-3">
        <h2 id="alert-title" className="font-mono text-desc font-semibold break-words text-foreground">
          {lab.alert.title[locale]}
        </h2>
        <dl className="mt-3 space-y-2.5 text-desc">
          <div className="flex gap-3">
            <dt className="w-20 shrink-0 text-muted-foreground">{t.firedAt}</dt>
            <dd className="font-mono text-meta leading-[22px] text-foreground tabular-nums">{when}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-20 shrink-0 text-muted-foreground">{t.service}</dt>
            <dd className="font-mono text-meta leading-[22px] text-foreground">{lab.service}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t.symptom}</dt>
            <dd className="mt-0.5 text-foreground">{lab.alert.symptom[locale]}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t.impact}</dt>
            <dd className="mt-0.5 text-foreground">{lab.alert.impact[locale]}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function RootCausePanel({ lab, attempt, t, locale, isBusy, onAnswer }: { lab: LabDetail; attempt: Attempt; t: IncidentStrings; locale: Locale; isBusy: boolean; onAnswer: (option: string) => void }) {
  const [choice, setChoice] = useState<string | null>(null);
  const answer = attempt.rootCause;
  return (
    <section aria-labelledby="root-cause-title" className="rounded-2xl border border-border bg-card p-4">
      <h2 id="root-cause-title" className="text-ui font-semibold text-foreground">
        {t.rootCauseTitle}
      </h2>
      <p className="mt-1 text-desc text-foreground">{lab.rootCause.question[locale]}</p>
      {answer ? (
        <>
          <ul className="mt-3 space-y-2">
            {lab.rootCause.options.map((option) => {
              const isCorrect = option.id === answer.correctOption;
              const isChosen = option.id === answer.chosen;
              return (
                <li key={option.id} className={cn("flex gap-2 border px-3 py-2 text-desc", isCorrect ? "border-success bg-success-bg/60 text-foreground" : isChosen ? "border-destructive text-foreground" : "border-border text-muted-foreground")}>
                  {isCorrect ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" /> : isChosen ? <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" /> : <span className="size-4 shrink-0" aria-hidden="true" />}
                  <span className="min-w-0 wrap-anywhere">
                    {option.text[locale]}
                    {isChosen && <span className="sr-only"> ({t.yourAnswer})</span>}
                    {isCorrect && <span className="sr-only"> ({t.correctAnswer})</span>}
                    {answer.wrong?.[option.id] && (
                      <span className="mt-1 block text-meta text-muted-foreground" data-option-reason>
                        <QuizText text={answer.wrong[option.id][locale]} />
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className={cn("mt-3 text-ui font-semibold", answer.correct ? "text-success" : "text-destructive")} role="status">
            {answer.correct ? t.correct : t.incorrect}
          </p>
          <p className="mt-1 text-desc text-foreground/85">{answer.explanation[locale]}</p>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (choice) onAnswer(choice);
          }}
        >
          <fieldset className="mt-3 space-y-2" disabled={isBusy}>
            <legend className="sr-only">{lab.rootCause.question[locale]}</legend>
            {lab.rootCause.options.map((option) => (
              <label key={option.id} className={cn("flex cursor-pointer gap-2.5 border px-3 py-2 text-desc transition-colors motion-reduce:transition-none", choice === option.id ? "border-primary bg-primary-light text-foreground" : "border-border text-foreground hover:bg-item-hover")}>
                <input type="radio" name="root-cause" value={option.id} checked={choice === option.id} onChange={() => setChoice(option.id)} className="mt-1 size-4 shrink-0 accent-primary" />
                <span>{option.text[locale]}</span>
              </label>
            ))}
          </fieldset>
          <Button type="submit" variant="outline" disabled={!choice || isBusy} className="mt-3 w-full">
            {isBusy ? t.submittingAnswer : t.submitAnswer}
          </Button>
          <p className="mt-2 text-meta text-muted-foreground">{t.rootCauseOnce}</p>
        </form>
      )}
    </section>
  );
}

function loadFailure(error: unknown): "missing" | "locked" | "error" {
  if (error instanceof ApiError && error.status === 404) return "missing";
  if (error instanceof ApiError && error.status === 403) return "locked";
  return "error";
}

function LoadState({ load, t, locale, access, maxLaunched, onRetry }: { load: Exclude<Load, { status: "ready" }>; t: IncidentStrings; locale: Locale; access: FeatureAccess | null; maxLaunched: boolean; onRetry: () => void }) {
  if (load.status === "locked") {
    return (
      <Frame>
        <FeatureLockCard locale={locale} access={access} maxLaunched={maxLaunched} backHref={incidentLabsListHref(locale)} backLabel={t.backToList} />
      </Frame>
    );
  }
  if (load.status === "loading") {
    return (
      <Frame>
        <p className="sr-only" role="status">
          {t.loading}
        </p>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-4 h-9 w-full max-w-2xl" />
        <Skeleton className="mt-3 h-5 w-full max-w-sm" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <Skeleton className="h-80" />
          <Skeleton className="h-96" />
        </div>
      </Frame>
    );
  }
  return (
    <Frame>
      <h1 className="text-heading text-foreground">{load.status === "missing" ? t.notFound : t.loadError}</h1>
      <div className="mt-6 flex gap-2">
        {load.status === "error" && <Button onClick={onRetry}>{t.retryLoad}</Button>}
        <Button asChild variant="outline">
          <Link href={incidentLabsListHref(locale)}>{t.backToList}</Link>
        </Button>
      </div>
    </Frame>
  );
}
