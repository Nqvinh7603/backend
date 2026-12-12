"use client";

import { Check, Clock, ExternalLink, FileText, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { questionLevelLabel, type QuestionLevel } from "@/features/level-test/scoring";
import { api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { discriminationLabel, OPTION_LETTERS, pickShare, secondsLabel, topicLabel, type LtBankDetail, type LtBankFlag, type LtToggle } from "./level-test-admin";
import { bankText, type LtBankText } from "./level-test-bank-text";
import { LoadError } from "./list-states";
import { Row, Section } from "./person-detail-sheet";
import { pageHref } from "./sections";
import { errorMessage } from "./use-resource";

const NOTE_MAX = 500;

// Nhãn của một câu: màu theo mức cần xem (quá khó đỏ, không phân loại / quá dễ vàng, ổn xanh, chưa đủ dữ liệu xám).
export function FlagBadge({ t, flag }: { t: LtBankText; flag: LtBankFlag }) {
  const tone = flag === "too_hard" ? "bg-destructive/10 text-destructive" : flag === "no_discrimination" || flag === "too_easy" ? "bg-warning-bg text-warning" : flag === "ok" ? "bg-success-bg text-success" : "bg-muted text-muted-foreground";
  return <span className={cn("inline-flex max-w-full items-center px-2 py-0.5 text-meta font-semibold whitespace-nowrap", tone)}>{t.flags[flag]}</span>;
}

// Công tắc dùng / tắt kèm ghi chú (câu vòng 1 và bài code vòng 2): bật / tắt lưu ngay với ghi chú đang có; sửa ghi chú rồi
// bấm Lưu. Không có quyền content.manage thì chỉ đọc.
export function ToggleNoteForm({ t, enabled, note, canManage, placeholder, onSave }: { t: LtBankText; enabled: boolean; note: string | null; canManage: boolean; placeholder: string; onSave: (enabled: boolean, note: string) => Promise<void> }) {
  const id = useId();
  const [draft, setDraft] = useState(note ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const save = async (nextEnabled: boolean, nextNote: string) => {
    setState("saving");
    setError(null);
    try {
      await onSave(nextEnabled, nextNote);
      setState("saved");
    } catch (cause) {
      setError(errorMessage(cause) || t.toggleFailed);
      setState("idle");
    }
  };
  const isDirty = draft.trim() !== (note ?? "").trim();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <Switch id={`${id}-switch`} checked={enabled} disabled={!canManage || state === "saving"} onCheckedChange={(value) => void save(value, draft)} aria-label={t.useTitle} className="mt-0.5" />
        <label htmlFor={`${id}-switch`} className="min-w-0 text-ui">
          <span className={cn("font-semibold", enabled ? "text-foreground" : "text-destructive")}>{enabled ? t.on : t.off}</span>
          <span className="block text-meta text-muted-foreground">{enabled ? t.onExplain : t.offExplain}</span>
        </label>
      </div>
      {canManage ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-note`} className="text-meta font-semibold text-foreground">
            {t.note}
          </label>
          <Textarea id={`${id}-note`} value={draft} maxLength={NOTE_MAX} rows={2} placeholder={placeholder} onChange={(event) => setDraft(event.target.value)} className="min-h-16 resize-y text-ui" />
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline" disabled={!isDirty || state === "saving"} onClick={() => void save(enabled, draft)}>
              {state === "saving" ? t.saving : t.save}
            </Button>
            {state === "saved" && !isDirty && <span className="text-meta text-success">{t.saved}</span>}
            <span className="ml-auto text-meta text-muted-foreground tabular-nums">
              {draft.length}/{NOTE_MAX}
            </span>
          </div>
        </div>
      ) : (
        <>
          {note && <p className="text-ui break-words whitespace-pre-line text-foreground">{note}</p>}
          <p className="text-meta text-muted-foreground">{t.readOnly}</p>
        </>
      )}
      {error && (
        <p role="alert" className="text-meta text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

type Loaded = { key: string; data?: LtBankDetail; error?: string };

// Ngăn chi tiết một câu của tab Đề thi, cùng khuôn ngăn Bài làm / Đơn hàng: ~30rem bên phải, không chặn bảng. Dữ liệu qua
// route web /admin/level-test/questions/<slug>/ (API kiểm quyền; route thêm chữ câu hỏi, 4 lựa chọn, giải thích). Bật / tắt
// gọi thẳng PUT của API rồi giữ chữ đã có. `version` đổi (bật / tắt ở bảng) thì tải lại.
export function LevelTestBankSheet({ locale, slug, range, version, canManage, canOpenContent, onChanged, onClose }: { locale: Locale; slug: string | null; range: string; version: number; canManage: boolean; canOpenContent: boolean; onChanged: () => void; onClose: () => void }) {
  const t = bankText(locale);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [retry, setRetry] = useState(0);
  const key = slug === null ? null : `${slug}?${range}`;

  useEffect(() => {
    if (slug === null || key === null) return;
    let isCancelled = false;
    fetch(localePath(locale, `/admin/level-test/questions/${slug}/${range ? `?${range}` : ""}`), { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as LtBankDetail;
      })
      .then(
        (data) => !isCancelled && setLoaded({ key, data }),
        (cause: unknown) => !isCancelled && setLoaded({ key, error: errorMessage(cause) }),
      );
    return () => {
      isCancelled = true;
    };
  }, [slug, key, range, locale, version, retry]);

  const current = loaded && loaded.key === key ? loaded : null;
  const detail = current?.data;
  const save = async (enabled: boolean, note: string) => {
    if (!detail || slug === null) return;
    const fresh = await api<LtBankDetail>(`/admin/level-test/bank/questions/${slug}${range ? `?${range}` : ""}`, { method: "PUT", body: { enabled, note } });
    setLoaded({ key: key!, data: { ...detail, ...fresh, title: detail.title, text: detail.text, options: detail.options, why: detail.why, question: { ...fresh.question, question: detail.question.question } } });
    onChanged();
  };
  return (
    <Sheet open={slug !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[30rem]"
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-bank-row]")) event.preventDefault();
        }}
      >
        <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
          <SheetTitle className="text-item break-words">{detail ? (detail.title ?? (locale === "vi" ? detail.question.titleVi : detail.question.titleEn)) : t.sheetTitle}</SheetTitle>
          <SheetDescription className="text-meta">
            {detail ? (
              <>
                {topicLabel(detail.question.topic)} · {questionLevelLabel(detail.question.level as QuestionLevel)} · {detail.question.free ? t.free : t.pro}
                <span className="block truncate font-mono" title={detail.question.slug}>
                  {detail.question.slug}
                </span>
              </>
            ) : (
              t.sheetTitle
            )}
          </SheetDescription>
        </div>
        <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
          {current?.error && <LoadError locale={locale} message={current.error} onRetry={() => setRetry((value) => value + 1)} />}
          {!current && (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {detail && <Body key={detail.question.slug} locale={locale} t={t} detail={detail} canManage={canManage} canOpenContent={canOpenContent} onSave={save} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Body({ locale, t, detail, canManage, canOpenContent, onSave }: { locale: Locale; t: LtBankText; detail: LtBankDetail; canManage: boolean; canOpenContent: boolean; onSave: (enabled: boolean, note: string) => Promise<void> }) {
  const q = detail.question;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });
  const linkClass = "inline-flex min-h-8 w-fit items-center gap-1.5 border border-border bg-card px-3 text-meta font-semibold text-foreground transition-colors hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
  return (
    <>
      <Section title={t.useTitle}>
        <ToggleNoteForm t={t} enabled={q.enabled} note={q.note} canManage={canManage} placeholder={t.notePlaceholder} onSave={onSave} />
        {detail.toggle && <ChangedBy t={t} toggle={detail.toggle} time={time} />}
      </Section>

      <Section title={t.question} aside={detail.options ? t.optionsNote : undefined}>
        {detail.text ? <p className="text-ui break-words whitespace-pre-line text-foreground">{detail.text}</p> : <p className="text-ui text-muted-foreground">{t.noText}</p>}
        {detail.options && (
          <ul className="flex flex-col gap-1.5">
            {detail.options.map((option, index) => {
              const isRight = index === detail.answer;
              const share = pickShare(detail.picks, index);
              return (
                <li key={index} className={cn("flex flex-col gap-1.5 border px-3 py-2", isRight ? "border-success/40 bg-success-bg" : "border-border")}>
                  <div className="flex gap-2 text-ui">
                    <span className="font-mono font-semibold text-foreground">{OPTION_LETTERS[index]}</span>
                    <span className="min-w-0 flex-1 break-words text-foreground">{option}</span>
                    {isRight && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-meta font-semibold text-success">
                        <Check className="size-3.5" aria-hidden />
                        {t.rightMark}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 bg-muted" aria-hidden>
                      <div className={cn("h-full", isRight ? "bg-success" : "bg-muted-foreground/50")} style={{ width: `${share}%` }} />
                    </div>
                    <span className="w-20 shrink-0 text-right text-meta text-muted-foreground tabular-nums">{t.picks(number.format(detail.picks[index] ?? 0), share)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-meta text-muted-foreground tabular-nums">{t.skippedTimed(number.format(detail.skipped), number.format(detail.timedOut))}</p>
      </Section>

      {detail.why && (
        <Section title={t.why}>
          <p className="text-ui break-words whitespace-pre-line text-foreground">{detail.why}</p>
        </Section>
      )}

      <Section title={t.stats} aside={t.statsNote}>
        <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-ui">
          <Row label={t.flag}>
            <FlagBadge t={t} flag={q.flag} />
          </Row>
          <Row label={t.asked}>
            <span className="tabular-nums">{number.format(q.asked)}</span>
          </Row>
          <Row label={t.right}>
            <span className="tabular-nums">{q.correctPercent === null ? "—" : `${number.format(q.correctPercent)}% (${number.format(q.correct)}/${number.format(q.asked)})`}</span>
          </Row>
          <Row label={t.averageTime}>
            <span className="tabular-nums">{secondsLabel(q.averageMillis, locale)}</span>
          </Row>
          <Row label={t.timeoutRate}>
            <span className="tabular-nums">{q.timeoutPercent === null ? "—" : `${number.format(q.timeoutPercent)}%`}</span>
          </Row>
          <Row label={t.discrimination}>
            <span className="tabular-nums">{discriminationLabel(q.discrimination, locale)}</span>
            <span className="block text-meta text-muted-foreground">{t.discriminationHint}</span>
          </Row>
          <Row label={t.lastAsked}>
            <span className="tabular-nums">{q.lastAskedAt ? time.format(new Date(q.lastAskedAt)) : t.never}</span>
          </Row>
        </dl>
      </Section>

      <Section title={t.recent} aside={t.recentNote}>
        {detail.recent.length === 0 ? (
          <p className="text-ui text-muted-foreground">{t.recentEmpty}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-border border border-border">
            {detail.recent.map((answer) => {
              const who = answer.name || answer.email;
              const isRight = answer.correct === true;
              const isOpen = answer.correct === null;
              return (
                <li key={answer.attemptId} className="flex items-center gap-3 px-3 py-2 text-ui">
                  <span className={cn("grid size-5 shrink-0 place-items-center", isRight ? "bg-success-bg text-success" : isOpen ? "bg-muted text-muted-foreground" : "bg-destructive/10 text-destructive")} aria-hidden>
                    {isRight ? <Check className="size-3.5" /> : isOpen ? <span className="text-meta">·</span> : <X className="size-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={pageHref(locale, "levelTestAttempts", { attempt: String(answer.attemptId) })} className="block truncate font-medium text-foreground hover:underline" title={answer.email} aria-label={t.openAttempt(who)}>
                      {who}
                    </Link>
                    <p className="truncate text-meta text-muted-foreground tabular-nums">
                      {answer.servedAt ? time.format(new Date(answer.servedAt)) : "—"}
                      {answer.mcqScore !== null && ` · ${answer.mcqScore}/100`}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-meta text-muted-foreground tabular-nums">
                    {answer.timedOut ? (
                      <span className="text-warning">{t.timedOutShort}</span>
                    ) : answer.pick === null ? (
                      isOpen ? "—" : t.skippedShort
                    ) : (
                      <>
                        {t.picked} <span className="font-mono font-semibold text-foreground">{OPTION_LETTERS[answer.pick] ?? "?"}</span>
                      </>
                    )}
                    {answer.millis !== null && (
                      <span className="flex items-center justify-end gap-1">
                        <Clock className="size-3" aria-hidden />
                        {secondsLabel(answer.millis, locale)}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </Section>

      <div className="flex flex-wrap gap-2">
        {canOpenContent && (
          <Link href={pageHref(locale, "contentStatus", { type: "question", q: q.slug })} className={linkClass}>
            <FileText className="size-3.5" aria-hidden />
            {t.openContent}
          </Link>
        )}
        <a href={localePath(locale, `/interview/${q.topic}/${q.slug}/`)} target="_blank" rel="noreferrer" className={linkClass}>
          <ExternalLink className="size-3.5" aria-hidden />
          {t.openPublic}
        </a>
      </div>
    </>
  );
}

function ChangedBy({ t, toggle, time }: { t: LtBankText; toggle: LtToggle; time: Intl.DateTimeFormat }) {
  const who = toggle.updatedByName || toggle.updatedByEmail || "—";
  return <p className="text-meta text-muted-foreground">{t.changedBy(who, time.format(new Date(toggle.updatedAt)))}</p>;
}
