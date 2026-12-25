"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AiUsageTables } from "./ai-usage-tables";
import { api } from "@/features/api/client";
import { can, type CurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { pageHref } from "./sections";
import { errorMessage, useResource } from "./use-resource";

// Phỏng vấn thử với AI chấm (12/12/2026): chi tiêu Claude tháng này so với trần (analytics.read) và công tắc tạm dừng
// (features.manage). Tạm dừng: không chấm câu mới, lịch sử vẫn xem được. Trần tháng / ngày nằm trong cấu hình API.
type TopUser = { userId: number; email?: string | null; name?: string | null; calls: number; costUsd: number };
// chat: phần "Hỏi Otto" (Claude Haiku) trong tổng trên, có trần ngày riêng để không lấn phần chấm bài.
type ChatSpend = { model: string; calls: number; refusals: number; costUsd: number; todayUsd: number; dailyCapUsd: number };
export type AiSpend = { month: string; costUsd: number; capUsd: number; todayUsd: number; dailyCapUsd: number; calls: number; averageUsd: number; refusals: number; paused: boolean; configured: boolean; model: string; topUsers: TopUser[]; chat?: ChatSpend };
// GET /api/admin/ai-interview/otto-samples: hỏi đáp gần đây (giữ 30 ngày). userId, name: chỉ có ở câu gửi từ khung chat có ghi là
// quản trị viên xem được tên (từ 25/12/2026) và khi người xem có users.read; câu cũ hỏi lúc còn hứa ẩn danh nên để trống.
type OttoSample = { id: number; lang: string; tier: string; question: string; answer?: string | null; sources: string; outcome: string; createdAt: string; userId?: number | null; name?: string | null; remindable?: boolean; remindedAt?: string | null };

const TEXT = {
  vi: {
    month: "Tháng này",
    today: "Hôm nay",
    of: "trên trần",
    calls: "Lượt gọi",
    average: "Trung bình / lượt",
    refusals: "Bị từ chối",
    model: "Mô hình",
    status: "Trạng thái",
    running: "Đang chấm",
    paused: "Đang tạm dừng",
    noKey: "Chưa đặt ANTHROPIC_API_KEY trên API: chưa chấm được.",
    pause: "Tạm dừng chấm",
    resume: "Chấm lại",
    pauseNote: "Tạm dừng có hiệu lực ngay cho mọi người; lịch sử vẫn xem được. Cần quyền features.manage.",
    top: "Ai đã dùng AI",
    user: "Thành viên",
    cost: "Chi phí",
    empty: "Chưa có lượt gọi nào tháng này.",
    error: "Chưa tải được số liệu.",
    chat: "Hỏi Otto",
    chatNote: "Nằm trong tổng ở trên; trần ngày riêng của chat",
    samples: "Hỏi đáp gần đây (giữ 30 ngày)",
    anonymous: "Ẩn danh",
    member: (id: number) => `Thành viên #${id}`,
    samplesEmpty: "Chưa có câu hỏi nào.",
    remind: "Gửi thư nhắc không chửi thề",
    remindConfirm: "Bấm lần nữa để gửi",
    reminded: "Đã gửi thư nhắc",
    question: "Câu hỏi",
    answer: "Trả lời",
    outcome: "Kết quả",
  },
  en: {
    month: "This month",
    today: "Today",
    of: "of the cap",
    calls: "Calls",
    average: "Average / call",
    refusals: "Refused",
    model: "Model",
    status: "Status",
    running: "Grading",
    paused: "Paused",
    noKey: "ANTHROPIC_API_KEY is not set on the API: grading cannot run.",
    pause: "Pause grading",
    resume: "Resume grading",
    pauseNote: "Pausing applies to everyone at once; history stays readable. Needs features.manage.",
    top: "Who used AI",
    user: "Member",
    cost: "Cost",
    empty: "No calls this month yet.",
    error: "Could not load the numbers.",
    chat: "Ask Otto",
    chatNote: "Included in the totals above; chat's own daily cap",
    samples: "Recent questions (kept 30 days)",
    anonymous: "Anonymous",
    member: (id: number) => `Member #${id}`,
    samplesEmpty: "No questions yet.",
    remind: "Email a reminder not to swear",
    remindConfirm: "Press again to send",
    reminded: "Reminder sent",
    question: "Question",
    answer: "Answer",
    outcome: "Outcome",
  },
} satisfies Record<Locale, unknown>;

const usd = (value: number, digits = 2) => `$${Number(value ?? 0).toFixed(digits)}`;

export function AiSpendPanel({ locale, actor }: { locale: Locale; actor: CurrentUser }) {
  const t = TEXT[locale];
  const { data, error, reload } = useResource<AiSpend>("/admin/ai-interview/spend");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function toggle(paused: boolean) {
    setSaving(true);
    setSaveError(null);
    try {
      await api<AiSpend>("/admin/ai-interview/paused", { method: "PUT", body: { paused } });
      reload();
    } catch (cause) {
      setSaveError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <p className="text-ui text-muted-foreground">{error ? t.error : "…"}</p>;
  const share = data.capUsd > 0 ? Math.min(100, (data.costUsd / data.capUsd) * 100) : 0;
  return (
    <div className="grid min-w-0 gap-8 [&>*:not(:last-child)]:max-w-[60rem]">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t.month} value={usd(data.costUsd)} note={`${t.of} ${usd(data.capUsd, 0)}`} />
        <Stat label={t.today} value={usd(data.todayUsd)} note={`${t.of} ${usd(data.dailyCapUsd, 0)}`} />
        <Stat label={t.calls} value={String(data.calls)} note={`${t.average} ${usd(data.averageUsd, 3)}`} />
        <Stat label={t.refusals} value={String(data.refusals)} note={`${t.model}: ${data.model}`} />
      </div>
      <div className="h-2 w-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)} aria-label={t.month}>
        <div className={share >= 90 ? "h-2 bg-destructive" : "h-2 bg-primary"} style={{ width: `${share}%` }} />
      </div>
      <section className="grid gap-3 border border-border bg-card p-5">
        <p className="text-ui font-semibold text-foreground">
          {t.status}: {data.paused ? t.paused : t.running}
        </p>
        {!data.configured && <p className="text-ui text-destructive">{t.noKey}</p>}
        {can(actor, "features.manage") && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant={data.paused ? "default" : "destructive"} disabled={saving} onClick={() => void toggle(!data.paused)}>
              {data.paused ? t.resume : t.pause}
            </Button>
            <span className="text-meta text-muted-foreground">{t.pauseNote}</span>
          </div>
        )}
        {saveError && <p className="text-ui text-destructive">{saveError}</p>}
      </section>
      {data.chat && (
        <section className="grid gap-3">
          <h2 className="text-ui font-semibold text-foreground">
            {t.chat} <span className="font-normal text-muted-foreground">· {data.chat.model}</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label={t.month} value={usd(data.chat.costUsd, 3)} note={t.chatNote} />
            <Stat label={t.today} value={usd(data.chat.todayUsd, 3)} note={`${t.of} ${usd(data.chat.dailyCapUsd, 0)}`} />
            <Stat label={t.calls} value={String(data.chat.calls)} note={`${t.refusals}: ${data.chat.refusals}`} />
          </div>
          <OttoSamples locale={locale} canRemind={can(actor, "users.manage")} />
        </section>
      )}
      <section className="grid min-w-0 gap-3">
        <h2 className="text-ui font-semibold text-foreground">{t.top}</h2>
        <AiUsageTables locale={locale} actor={actor} />
      </section>
    </div>
  );
}

function OttoSamples({ locale, canRemind }: { locale: Locale; canRemind: boolean }) {
  const t = TEXT[locale];
  const { data } = useResource<OttoSample[]>("/admin/ai-interview/otto-samples?limit=20");
  return (
    <details className="border border-border bg-card">
      <summary className="cursor-pointer px-5 py-3 text-ui text-foreground">{t.samples}</summary>
      <div className="grid gap-3 border-t border-border p-5">
        {data && data.length === 0 && <p className="text-ui text-muted-foreground">{t.samplesEmpty}</p>}
        {data?.map((sample) => (
          <article key={sample.id} className="grid gap-1 border-b border-border pb-3 last:border-b-0 last:pb-0">
            <p className="text-meta wrap-anywhere text-muted-foreground">
              {sample.userId ? (
                <Link href={pageHref(locale, "people", { user: String(sample.userId) })} className="font-medium text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                  {sample.name || t.member(sample.userId)}
                </Link>
              ) : (
                t.anonymous
              )}{" "}
              · {new Date(sample.createdAt).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB")} · {sample.lang} · {sample.tier} · {t.outcome}: {sample.outcome}
            </p>
            <p className="text-ui text-foreground">
              <span className="font-medium">{t.question}:</span> {sample.question}
            </p>
            {sample.answer && (
              <p className="text-ui whitespace-pre-wrap text-muted-foreground">
                <span className="font-medium text-foreground">{t.answer}:</span> {sample.answer}
              </p>
            )}
            {sample.remindable && <Remind sample={sample} locale={locale} canRemind={canRemind} />}
            {sample.sources && <p className="text-meta break-all text-muted-foreground">{sample.sources}</p>}
          </article>
        ))}
      </div>
    </details>
  );
}

/** Thư nhắc quy tắc cho người viết câu chửi thề (mỗi câu một lần). Câu ẩn danh vẫn gửi được mà không lộ tên. */
function Remind({ sample, locale, canRemind }: { sample: OttoSample; locale: Locale; canRemind: boolean }) {
  const t = TEXT[locale];
  const [step, setStep] = useState<"idle" | "confirm" | "sending" | "sent">(sample.remindedAt ? "sent" : "idle");
  const [error, setError] = useState<string | null>(null);

  async function press() {
    if (step === "idle") return setStep("confirm");
    setStep("sending");
    setError(null);
    try {
      await api<void>(`/admin/ai-interview/otto-samples/${sample.id}/remind`, { method: "POST" });
      setStep("sent");
    } catch (cause) {
      setError(errorMessage(cause));
      setStep("idle");
    }
  }

  if (step === "sent") return <p className="text-meta text-muted-foreground">{t.reminded}</p>;
  if (!canRemind) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" size="sm" variant="outline" disabled={step === "sending"} onClick={() => void press()}>
        {step === "idle" ? t.remind : t.remindConfirm}
      </Button>
      {error && <span className="text-meta text-destructive">{error}</span>}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="grid gap-1 border border-border bg-card p-4">
      <span className="text-meta text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tabular-nums text-foreground">{value}</span>
      <span className="text-meta text-muted-foreground">{note}</span>
    </div>
  );
}
