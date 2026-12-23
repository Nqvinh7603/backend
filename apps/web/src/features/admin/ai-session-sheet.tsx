"use client";

import { UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/features/api/client";
import { GradeDiff } from "@/features/ai-interview/grade-diff";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { answeredLabel, tokensLabel, usd, vnd, type AiCall, type AiGrade, type AiItem, type AiSessionDetail } from "./ai-usage-admin";
import { aiText, type AiText } from "./ai-usage-strings";
import { LoadError } from "./list-states";
import { Row, Section } from "./person-detail-sheet";
import { pageHref } from "./sections";
import { errorMessage } from "./use-resource";

type Loaded = { id: number; data?: AiSessionDetail; error?: string };

// Ngăn chi tiết một phiên phỏng vấn AI chấm (13/12/2026), cùng khuôn ngăn Bài làm của Kiểm tra trình độ: bên phải, không chặn
// bảng. Từng câu: câu trả lời của thành viên, điểm, ý đã nói / còn thiếu (GradeDiff), lỗi sai, câu hỏi nối tiếp, token và chi
// phí từng lượt gọi Claude. Phiên thành viên đã xoá: không còn nội dung, chỉ còn chi phí. Mỗi lần mở API ghi nhật ký.
export function AiSessionSheet({ locale, sessionId, canOpenPerson, onClose }: { locale: Locale; sessionId: number | null; canOpenPerson: boolean; onClose: () => void }) {
  const t = aiText(locale);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (sessionId === null) return;
    let isCancelled = false;
    api<AiSessionDetail>(`/admin/ai-interview/sessions/${sessionId}`).then(
      (data) => !isCancelled && setLoaded({ id: sessionId, data }),
      (cause: unknown) => !isCancelled && setLoaded({ id: sessionId, error: errorMessage(cause) }),
    );
    return () => {
      isCancelled = true;
    };
  }, [sessionId, version]);

  const current = loaded && loaded.id === sessionId ? loaded : null;
  const detail = current?.data;
  return (
    <Sheet open={sessionId !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[34rem]"
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-ai-session-row]")) event.preventDefault();
        }}
      >
        <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
          <SheetTitle className="text-item wrap-anywhere">{detail ? detail.session.name || detail.session.email : t.sheetTitle}</SheetTitle>
          <SheetDescription className="text-meta">
            {t.sheetTitle}
            {detail && <span className="tabular-nums"> · #{detail.session.id}</span>}
          </SheetDescription>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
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

function Body({ locale, t, detail, canOpenPerson }: { locale: Locale; t: AiText; detail: AiSessionDetail; canOpenPerson: boolean }) {
  const s = detail.session;
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });
  const isDeleted = s.status === "DELETED";
  return (
    <>
      <Section title={t.member}>
        <p className="text-ui text-foreground">
          {s.name && <span className="font-medium">{s.name} · </span>}
          <span className="wrap-anywhere">{s.email}</span>
        </p>
        {canOpenPerson && (
          <Link href={pageHref(locale, "people", { user: String(s.userId) })} className="inline-flex min-h-8 w-fit items-center gap-1.5 border border-border bg-card px-3 text-meta font-semibold text-foreground transition-colors hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <UserRound className="size-3.5" aria-hidden />
            {t.openPerson}
          </Link>
        )}
      </Section>

      <Section title={t.summary}>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-ui">
          <Row label={t.status}>{t.statuses[s.status]}</Row>
          <Row label={t.started}><span className="tabular-nums">{time.format(new Date(s.createdAt))}</span></Row>
          {s.finishedAt && <Row label={t.finished}><span className="tabular-nums">{time.format(new Date(s.finishedAt))}</span></Row>}
          <Row label={t.tierAt}>{s.tier}</Row>
          <Row label={t.levelTopic}>{[s.level, s.topic].filter(Boolean).join(" · ") || "—"} <span className="text-muted-foreground">· {s.lang}</span></Row>
          <Row label={t.answered}><span className="tabular-nums">{answeredLabel(s)}</span></Row>
          {s.average != null && <Row label={t.average}><span className="tabular-nums">{s.average.toFixed(1)}/10</span></Row>}
          <Row label={t.cost}>
            <span className="tabular-nums">{usd(s.costUsd, 4)}</span> <span className="text-muted-foreground tabular-nums">≈ {vnd(s.costUsd, locale)} · {t.callsCount(s.calls)}</span>
          </Row>
        </dl>
      </Section>

      {isDeleted ? (
        <Section title={t.questions}>
          <p className="border border-border bg-muted/40 px-3 py-3 text-ui text-muted-foreground">{t.deletedNote}</p>
          {detail.calls.length > 0 && (
            <ul className="flex flex-col divide-y divide-border border border-border">
              {detail.calls.map(({ position, call }) => (
                <li key={call.id} className="px-3 py-2">
                  <CallLine locale={locale} t={t} call={call} prefix={position != null ? `#${position + 1}` : undefined} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : (
        <Section title={t.questions}>
          <ol className="flex flex-col divide-y divide-border border border-border">
            {detail.items.map((item) => (
              <QuestionItem key={item.position} locale={locale} t={t} item={item} />
            ))}
          </ol>
        </Section>
      )}

      <p className="text-meta text-muted-foreground">{t.audited}</p>
    </>
  );
}

function QuestionItem({ locale, t, item }: { locale: Locale; t: AiText; item: AiItem }) {
  return (
    <li className="flex min-w-0 flex-col gap-3 px-3 py-3 text-ui">
      <div className="min-w-0">
        <p className="text-meta text-muted-foreground">
          #{item.position + 1} · {item.topic}
        </p>
        <p className="font-medium text-foreground wrap-anywhere">{item.title}</p>
      </div>
      {item.answer == null ? (
        <p className="text-meta text-muted-foreground">{t.notAnswered}</p>
      ) : (
        <Answer t={t} label={t.answer} text={item.answer} grade={item.grade} />
      )}
      {item.grade?.followUp && (
        <div className="flex flex-col gap-2 border-l-2 border-border pl-3">
          <p className="text-meta text-muted-foreground">{t.followUp}</p>
          <p className="text-foreground wrap-anywhere">{item.grade.followUp}</p>
          {item.followAnswer != null ? <Answer t={t} label={t.followAnswer} text={item.followAnswer} grade={item.followGrade} /> : <p className="text-meta text-muted-foreground">{t.notAnswered}</p>}
        </div>
      )}
      {item.calls.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-border pt-2">
          {item.calls.map((call) => (
            <li key={call.id}>
              <CallLine locale={locale} t={t} call={call} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Answer({ t, label, text, grade }: { t: AiText; label: string; text: string; grade?: AiGrade | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-meta text-muted-foreground">{label}</span>
        {grade && (
          <span className={cn("text-meta font-semibold tabular-nums", grade.passed ? "text-success" : "text-destructive")}>
            {grade.score}/10 · {grade.passed ? t.passed : t.notPassed}
          </span>
        )}
      </div>
      <p className="rounded-lg bg-muted/40 px-3 py-2 whitespace-pre-wrap text-foreground wrap-anywhere">{text}</p>
      {grade && <GradeDiff covered={grade.covered} missing={grade.missing} labels={{ covered: t.covered, missing: t.missing }} />}
      {grade && grade.mistakes.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-meta text-muted-foreground">{t.mistakes}</span>
          <ul className="list-disc pl-5 text-meta text-foreground">
            {grade.mistakes.map((mistake) => (
              <li key={mistake} className="wrap-anywhere">{mistake}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function CallLine({ locale, t, call, prefix }: { locale: Locale; t: AiText; call: AiCall; prefix?: string }) {
  return (
    <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-meta text-muted-foreground">
      <span className="min-w-0">
        {prefix && <span className="font-semibold text-foreground">{prefix} · </span>}
        {t.kinds[call.kind]} · <span className={call.outcome === "OK" ? undefined : "text-destructive"}>{call.outcome}</span> · <span className="tabular-nums">{tokensLabel(call, locale)}</span>
      </span>
      <span className="shrink-0 tabular-nums text-foreground">
        {usd(call.costUsd, 4)} <span className="text-muted-foreground">≈ {vnd(call.costUsd, locale)}</span>
      </span>
    </p>
  );
}
