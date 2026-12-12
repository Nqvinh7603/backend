"use client";

import { Check, Clock, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration, levelLabel, questionLevelLabel, toLevel, type QuestionLevel } from "@/features/level-test/scoring";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { optionLetter, secondsLabel, shownIndex, topicLabel, type LtDetail, type LtMoment, type LtQuestion, type LtStatusFilter, type LtTierFilter, type LtYesNo } from "./level-test-admin";
import { LoadError } from "./list-states";
import { Row, Section } from "./person-detail-sheet";
import { pageHref } from "./sections";
import { errorMessage } from "./use-resource";

const TEXT = {
  vi: {
    search: "Tìm email hoặc tên",
    all: "Tất cả",
    level: "Cấp độ",
    verified: "Đã xác thực",
    flagged: "Có cờ",
    yesNo: { all: "Tất cả", yes: "Có", no: "Không" } satisfies Record<LtYesNo, string>,
    tier: "Gói lúc làm",
    tiers: { all: "Tất cả", free: "Free", pro: "Pro / Max" } satisfies Record<LtTierFilter, string>,
    status: "Trạng thái",
    statuses: { all: "Tất cả", mcq: "Đang làm vòng 1", coding: "Đang làm vòng 2", done: "Đã nộp" } satisfies Record<LtStatusFilter, string>,
    dates: "Ngày bắt đầu",
    count: (n: string) => `${n} bài · mới nhất trước`,
    member: "Thành viên",
    started: "Bắt đầu",
    duration: "Thời gian làm",
    round1: "Vòng 1",
    round2: "Vòng 2 (code)",
    result: "Kết quả",
    correctOf: (correct: number, total: number) => `${correct}/${total} câu đúng`,
    codeOpen: "đang làm",
    tests: (passed: number, total: number) => `${passed}/${total} test`,
    verifiedMark: "Đã xác thực (không có cờ)",
    empty: "Không có bài nào khớp bộ lọc.",
    rowLabel: (who: string) => `Mở bài làm của ${who}`,
    flagNames: { too_fast: "quá nhanh", focus: "rời phòng", large_insert: "chèn lớn", similar: "giống bài khác" } as Record<string, string>,
    sheetTitle: "Bài kiểm tra",
    person: "Người làm",
    openPerson: "Xem người dùng",
    summary: "Kết quả",
    score: "Điểm tổng",
    round1Score: (score: number, level: string) => `${score}/100 · ${level}`,
    tierAt: "Gói lúc làm",
    langLabel: "Ngôn ngữ",
    verifiedLabel: "Xác thực",
    verifiedYes: "Có (vào được bảng xếp hạng nếu là Pro)",
    verifiedNo: "Không",
    flags: "Cờ",
    signals: "Tín hiệu",
    signalText: (s: LtDetail["attempt"]["signals"]) => `rời phòng ${s.focusLosses} · thoát toàn màn hình ${s.fullscreenExits} · dán ${s.pasteAttempts} · lần chèn lớn nhất ${s.maxInsert} ký tự`,
    topics: "Theo chủ đề",
    questions: "Từng câu",
    questionsNote: "Lựa chọn theo thứ tự thành viên đã thấy.",
    picked: "Chọn",
    right: "Đúng",
    timedOut: "Hết giờ",
    skipped: "Chưa trả lời",
    noText: "Không còn chữ câu này trong nội dung.",
    code: "Vòng 2 (code)",
    problem: "Bài",
    testsLabel: "Test qua",
    submissions: "Lần nộp",
    source: "Code cuối cùng",
    noCode: "Chưa tới vòng 2 (bài Free chỉ có vòng 1).",
    timeline: "Diễn biến",
    moments: { started: "Bắt đầu", mcqFinished: "Xong vòng 1", codeStarted: "Mở bài code", finished: "Nộp bài", shared: "Chia sẻ kết quả" } satisfies Record<LtMoment["kind"], string>,
    signalsNote: "Tín hiệu chỉ lưu số đếm cuối cùng, không có giờ từng lần.",
    prizes: "Giải tuần",
    prizeRow: (rank: number, week: string) => `Hạng ${rank} tuần ${week}`,
    revoked: "đã thu hồi",
    audited: "Lượt xem này được ghi vào nhật ký quản trị.",
  },
  en: {
    search: "Search email or name",
    all: "All",
    level: "Level",
    verified: "Verified",
    flagged: "Flagged",
    yesNo: { all: "All", yes: "Yes", no: "No" } satisfies Record<LtYesNo, string>,
    tier: "Plan at the time",
    tiers: { all: "All", free: "Free", pro: "Pro / Max" } satisfies Record<LtTierFilter, string>,
    status: "Status",
    statuses: { all: "All", mcq: "In round 1", coding: "In round 2", done: "Finished" } satisfies Record<LtStatusFilter, string>,
    dates: "Start date",
    count: (n: string) => `${n} attempts · newest first`,
    member: "Member",
    started: "Started",
    duration: "Time taken",
    round1: "Round 1",
    round2: "Round 2 (code)",
    result: "Result",
    correctOf: (correct: number, total: number) => `${correct}/${total} right`,
    codeOpen: "in progress",
    tests: (passed: number, total: number) => `${passed}/${total} tests`,
    verifiedMark: "Verified (no flags)",
    empty: "No attempt matches the filters.",
    rowLabel: (who: string) => `Open the attempt of ${who}`,
    flagNames: { too_fast: "too fast", focus: "left the room", large_insert: "large insert", similar: "similar code" } as Record<string, string>,
    sheetTitle: "Level test attempt",
    person: "Member",
    openPerson: "View person",
    summary: "Result",
    score: "Total score",
    round1Score: (score: number, level: string) => `${score}/100 · ${level}`,
    tierAt: "Plan at the time",
    langLabel: "Language",
    verifiedLabel: "Verified",
    verifiedYes: "Yes (on the board if Pro)",
    verifiedNo: "No",
    flags: "Flags",
    signals: "Signals",
    signalText: (s: LtDetail["attempt"]["signals"]) => `left the room ${s.focusLosses} · fullscreen exits ${s.fullscreenExits} · pastes ${s.pasteAttempts} · largest insert ${s.maxInsert} chars`,
    topics: "By topic",
    questions: "Each question",
    questionsNote: "Options in the order the member saw them.",
    picked: "Picked",
    right: "Right",
    timedOut: "Timed out",
    skipped: "Not answered",
    noText: "This question is no longer in the content.",
    code: "Round 2 (code)",
    problem: "Problem",
    testsLabel: "Tests passed",
    submissions: "Submissions",
    source: "Last code",
    noCode: "No round 2 (Free attempts have round 1 only).",
    timeline: "Timeline",
    moments: { started: "Started", mcqFinished: "Round 1 done", codeStarted: "Opened the problem", finished: "Finished", shared: "Shared the result" } satisfies Record<LtMoment["kind"], string>,
    signalsNote: "Signals keep the final counts only, not when each happened.",
    prizes: "Weekly prize",
    prizeRow: (rank: number, week: string) => `Rank ${rank}, week of ${week}`,
    revoked: "revoked",
    audited: "This view is kept in the admin audit log.",
  },
} satisfies Record<Locale, unknown>;

export type LtText = (typeof TEXT)["vi"];

export function ltText(locale: Locale): LtText {
  return TEXT[locale];
}

export function levelName(level: string): string {
  const value = toLevel(level);
  return value ? levelLabel(value) : level;
}

type Loaded = { id: number; data?: LtDetail; error?: string };

// Ngăn chi tiết một bài (11/12/2026), cùng khuôn ngăn Đơn hàng: ~28rem bên phải, không chặn bảng. Dữ liệu qua route web
// /admin/level-test/detail/<id>/ (API kiểm quyền và ghi nhật ký; route thêm chữ câu hỏi theo thứ tự đã hiện).
export function LevelTestAttemptSheet({ locale, attemptId, canOpenPerson, onClose }: { locale: Locale; attemptId: number | null; canOpenPerson: boolean; onClose: () => void }) {
  const t = TEXT[locale];
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (attemptId === null) return;
    let isCancelled = false;
    fetch(localePath(locale, `/admin/level-test/detail/${attemptId}/`), { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as LtDetail;
      })
      .then(
        (data) => !isCancelled && setLoaded({ id: attemptId, data }),
        (cause: unknown) => !isCancelled && setLoaded({ id: attemptId, error: errorMessage(cause) }),
      );
    return () => {
      isCancelled = true;
    };
  }, [attemptId, locale, version]);

  const current = loaded && loaded.id === attemptId ? loaded : null;
  const detail = current?.data;
  return (
    <Sheet open={attemptId !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[30rem]"
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-attempt-row]")) event.preventDefault();
        }}
      >
        <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
          <SheetTitle className="text-item">{detail ? detail.attempt.name || detail.attempt.email : t.sheetTitle}</SheetTitle>
          <SheetDescription className="text-meta">
            {t.sheetTitle}
            {detail && <span className="font-mono"> · {detail.attempt.publicId}</span>}
          </SheetDescription>
        </div>
        <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
          {current?.error && <LoadError locale={locale} message={current.error} onRetry={() => setVersion((value) => value + 1)} />}
          {!current && (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {detail && <Body locale={locale} t={t} detail={detail} canOpenPerson={canOpenPerson} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Body({ locale, t, detail, canOpenPerson }: { locale: Locale; t: LtText; detail: LtDetail; canOpenPerson: boolean }) {
  const a = detail.attempt;
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });
  const day = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
  return (
    <>
      <Section title={t.person}>
        <p className="text-ui text-foreground">
          {a.name && <span className="font-medium">{a.name} · </span>}
          <span className="break-all">{a.email}</span>
        </p>
        {canOpenPerson && (
          <Link href={pageHref(locale, "people", { user: String(a.userId) })} className="inline-flex min-h-8 w-fit items-center gap-1.5 border border-border bg-card px-3 text-meta font-semibold text-foreground transition-colors hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <UserRound className="size-3.5" aria-hidden />
            {t.openPerson}
          </Link>
        )}
      </Section>

      <Section title={t.summary}>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-ui">
          <Row label={t.status}>{t.statuses[a.status]}</Row>
          {a.score !== null && (
            <Row label={t.score}>
              <span className="font-semibold tabular-nums">{a.score}/100</span>
              {a.level && <span className="text-muted-foreground"> · {levelName(a.level)}</span>}
            </Row>
          )}
          {a.mcqScore !== null && (
            <Row label={t.round1}>
              <span className="tabular-nums">{t.round1Score(a.mcqScore, a.mcqLevel ? levelName(a.mcqLevel) : "")}</span>
              <span className="block text-meta text-muted-foreground">{t.correctOf(a.mcqCorrect ?? 0, a.total)}</span>
            </Row>
          )}
          {a.seconds !== null && <Row label={t.duration}><span className="tabular-nums">{formatDuration(a.seconds)}</span></Row>}
          <Row label={t.tierAt}><span className="uppercase">{a.tier}</span></Row>
          <Row label={t.langLabel}><span className="uppercase">{detail.lang}</span></Row>
          {a.status === "done" && <Row label={t.verifiedLabel}>{a.verified ? t.verifiedYes : t.verifiedNo}</Row>}
          {a.flags.length > 0 && <Row label={t.flags}><span className="text-destructive">{a.flags.map((flag) => t.flagNames[flag] ?? flag).join(", ")}</span></Row>}
          <Row label={t.signals}><span className="text-meta tabular-nums">{t.signalText(a.signals)}</span></Row>
        </dl>
      </Section>

      {detail.topics.length > 0 && (
        <Section title={t.topics}>
          <ul className="flex flex-col gap-2">
            {detail.topics.map((topic) => (
              <li key={topic.topic} className="flex items-center gap-3 text-ui">
                <span className="w-36 shrink-0 truncate text-foreground" title={topic.topic}>{topicLabel(topic.topic)}</span>
                <div className="h-2 flex-1 bg-muted" aria-hidden>
                  <div className={cn("h-full", topic.percent < 40 ? "bg-destructive" : topic.percent < 65 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.max(2, topic.percent)}%` }} />
                </div>
                <span className="w-12 text-right tabular-nums text-muted-foreground">{topic.correct}/{topic.total}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {detail.questions.length > 0 && (
        <Section title={t.questions} aside={t.questionsNote}>
          <ol className="flex flex-col divide-y divide-border border border-border">
            {detail.questions.map((question) => (
              <QuestionItem key={question.position} t={t} locale={locale} question={question} />
            ))}
          </ol>
        </Section>
      )}

      <Section title={t.code}>
        {detail.code ? (
          <>
            <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-ui">
              <Row label={t.problem}><span className="font-mono text-meta">{detail.code.problem}</span></Row>
              <Row label={t.testsLabel}>
                {detail.code.total !== null ? (
                  <span className={cn("tabular-nums", detail.code.total > 0 && detail.code.passed === detail.code.total && "font-semibold text-success")}>
                    {t.tests(detail.code.passed ?? 0, detail.code.total)}
                    {detail.code.score !== null && <span className="text-muted-foreground"> · {detail.code.score}/100</span>}
                  </span>
                ) : (
                  t.codeOpen
                )}
              </Row>
              <Row label={t.submissions}><span className="tabular-nums">{detail.code.submissions}</span></Row>
            </dl>
            {detail.code.source && (
              <details className="border border-border">
                <summary className="cursor-pointer px-3 py-2 text-meta font-semibold text-foreground">{t.source}</summary>
                <pre className="max-h-80 overflow-auto border-t border-border bg-muted/40 p-3 font-mono text-meta whitespace-pre text-foreground">{detail.code.source}</pre>
              </details>
            )}
          </>
        ) : (
          <p className="text-ui text-muted-foreground">{t.noCode}</p>
        )}
      </Section>

      <Section title={t.timeline} aside={t.signalsNote}>
        <ol className="flex flex-col gap-1.5 border-l border-border pl-4 text-ui">
          {detail.timeline.map((moment) => (
            <li key={moment.kind} className="flex flex-wrap justify-between gap-x-3">
              <span className="text-foreground">{t.moments[moment.kind]}</span>
              <span className="tabular-nums text-muted-foreground">{time.format(new Date(moment.at))}</span>
            </li>
          ))}
        </ol>
      </Section>

      {detail.prizes.length > 0 && (
        <Section title={t.prizes}>
          <ul className="flex flex-col gap-1 text-ui">
            {detail.prizes.map((prize) => (
              <li key={prize.id} className={cn(prize.revokedAt && "text-muted-foreground line-through")} title={prize.revokeReason ?? undefined}>
                {t.prizeRow(prize.rank, day.format(new Date(prize.weekStart)))}
                {prize.revokedAt && <span className="ml-1 no-underline">({t.revoked})</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <p className="text-meta text-muted-foreground">{t.audited}</p>
    </>
  );
}

function QuestionItem({ t, locale, question }: { t: LtText; locale: Locale; question: LtQuestion }) {
  const picked = shownIndex(question.options, question.pick);
  const right = shownIndex(question.options, question.answer);
  const isRight = question.correct === true;
  const isOpen = question.answeredAt === null;
  return (
    <li className="flex flex-col gap-2 px-3 py-3 text-ui">
      <div className="flex items-start gap-2">
        <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center", isRight ? "bg-success-bg text-success" : isOpen ? "bg-muted text-muted-foreground" : "bg-destructive/10 text-destructive")} aria-hidden>
          {isRight ? <Check className="size-3.5" /> : isOpen ? <span className="text-meta">·</span> : <X className="size-3.5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-meta text-muted-foreground">
            #{question.position + 1} · {topicLabel(question.topic)} · {questionLevelLabel(question.level as QuestionLevel)}
          </p>
          <p className="font-medium text-foreground">{question.title ?? question.slug}</p>
          {question.question && <p className="mt-0.5 text-meta whitespace-pre-line text-muted-foreground">{question.question}</p>}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-meta tabular-nums text-muted-foreground">
          <Clock className="size-3" aria-hidden />
          {secondsLabel(question.millis, locale)}
        </span>
      </div>
      {question.texts ? (
        <ul className="flex flex-col gap-1 pl-7">
          {question.texts.map((text, index) => (
            <li key={index} className={cn("flex gap-2 px-2 py-1 text-meta", index === right ? "bg-success-bg text-foreground" : index === picked ? "bg-destructive/10 text-foreground" : "text-muted-foreground")}>
              <span className="font-mono font-semibold">{optionLetter(index)}</span>
              <span className="min-w-0 flex-1 break-words">{text}</span>
              {index === picked && <span className="shrink-0 font-semibold">{t.picked}</span>}
              {index === right && index !== picked && <span className="shrink-0 font-semibold text-success">{t.right}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pl-7 text-meta text-muted-foreground">{t.noText}</p>
      )}
      <p className="pl-7 text-meta text-muted-foreground">
        {t.picked}: <span className="font-mono font-semibold text-foreground">{optionLetter(picked)}</span> · {t.right}: <span className="font-mono font-semibold text-foreground">{optionLetter(right)}</span>
        {question.timedOut && <span className="ml-1 text-warning">· {t.timedOut}</span>}
        {isOpen && <span className="ml-1">· {t.skipped}</span>}
      </p>
    </li>
  );
}
