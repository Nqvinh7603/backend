"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { reportFunnel } from "@/features/activation/funnel";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { ResultShareDialog } from "@/features/share/result-share-dialog";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AnswerBox, GradeView } from "./ai-interview-screen";
import { answersLeft, cardState, hasUpsell } from "./card";
import { AI_CARD_ID, setAiCardReady } from "./card-signal";
import type { Item, Session, Status } from "./model";
import { aiInterviewStrings, type AiInterviewStrings } from "./strings";

const ROWS = 4;

// "Thử AI chấm câu này" (13/12/2026): AI chấm chưa ai dùng vì không ai tìm ra tab riêng, nên khung nằm ngay trang câu hỏi,
// sau thẻ chốt và trước phần giải thích sâu. Gửi là chấm đúng câu này (POST /api/ai-interview/questions/<slug>/answer, một
// lượt phỏng vấn một câu), kết quả như màn AI chấm (điểm, diff ý đã nói / còn thiếu, câu nối tiếp). Lượt còn lại luôn hiện;
// hết lượt thì mời gói cao hơn. Khách (bản xem trước): mời đăng nhập rồi quay lại đúng câu.
// Không xô trang: tiêu đề + lời dẫn là chữ tĩnh, phần dưới giữ đúng chiều cao ô gõ trong lúc chờ /api/me và trạng thái.
// Chỉ biến mất khi cờ chưa mở cho người xem hoặc AI tạm dừng (hiếm).
export function AiGradeCard({ locale, slug, access, variant, backHref, className }: { locale: Locale; slug: string; access: "free" | "pro" | "pro_only"; variant: "guest" | "member"; backHref: string; className?: string }) {
  const t = aiInterviewStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const flagOn = user?.features?.aiInterview === true;
  const [status, setStatus] = useState<Status | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [launched, setLaunched] = useState<boolean | undefined>(undefined);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    api<Status>("/ai-interview/status").then(
      (next) => {
        setStatus(next);
        setStatusFailed(false);
      },
      () => setStatusFailed(true),
    );
  }, []);

  useEffect(() => {
    if (variant === "member" && flagOn) refresh();
  }, [variant, flagOn, refresh]);

  useEffect(() => {
    if (variant !== "guest") return;
    let isCancelled = false;
    fetch("/api/features/launched", { headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<{ members?: string[] }>) : null))
      .catch(() => null)
      .then((body) => {
        if (!isCancelled) setLaunched(body?.members?.includes("aiInterview") === true);
      });
    return () => {
      isCancelled = true;
    };
  }, [variant]);

  const state = cardState({ variant, launchedForMembers: launched, isLoading, isSignedIn: Boolean(user), flagOn, status, statusFailed, access });
  const item = session?.items[0];
  const tier = status?.tier;

  // Otto chỉ gợi ý khi ô gõ đang chờ và chưa có bài chấm.
  const isReady = state === "ready" && !item;
  useEffect(() => {
    setAiCardReady(isReady);
    return () => setAiCardReady(false);
  }, [isReady]);

  // ai_card_viewed: khung thành viên lọt vào màn hình lần đầu (không tính khi chỉ nằm dưới trang).
  const ref = useRef<HTMLElement>(null);
  const isMemberCard = state === "ready" || state === "proQuestion" || state === "exhausted";
  useEffect(() => {
    const node = ref.current;
    if (!node || !isMemberCard || !tier) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        reportFunnel("ai_card_viewed", tier.toLowerCase());
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [isMemberCard, tier]);

  if (state === "hidden") return null;

  async function submit(answer: string) {
    if (tier) reportFunnel("ai_card_submitted", tier.toLowerCase());
    try {
      setSession(await api<Session>(`/ai-interview/questions/${slug}/answer`, { method: "POST", body: { lang: locale, answer } }));
    } catch (cause) {
      // Mã pro_required của API mặc định nói về câu nối tiếp; ở đây là câu Pro.
      if (cause instanceof ApiError && cause.code === "pro_required") setError(t.card.proQuestion);
      else throw cause;
    } finally {
      refresh();
    }
  }

  function updateItem(next: Item) {
    setSession((current) => (current ? { ...current, items: [next] } : current));
    refresh();
  }

  const upsellHref = `${localePath(locale, "/pro/")}?ref=ai-card`;
  const left = status ? answersLeft(status) : 0;

  return (
    <section id={AI_CARD_ID} ref={ref} aria-labelledby="ai-grade-title" className={cn("scroll-mt-32 rounded-2xl border border-border bg-card p-5 sm:p-6", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="ai-grade-title" className="text-subhead text-foreground">
          {t.card.title}
        </h2>
        {variant === "member" && (
          <span className="min-h-5 text-meta text-muted-foreground tabular-nums">{status && state !== "proQuestion" ? t.remaining(left, status.answersLimit) : null}</span>
        )}
      </div>
      <p className="mt-1.5 max-w-prose text-ui text-muted-foreground">{state === "guest" ? t.card.guest : t.card.lead}</p>
      <div className="mt-4">
        {state === "loading" && <Placeholder t={t} guest={variant === "guest"} />}
        {state === "guest" && (
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild>
              <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(backHref)}`} prefetch={false}>
                {t.signInAction}
              </Link>
            </Button>
          </div>
        )}
        {state === "proQuestion" && <UpsellLine text={t.card.proQuestion} action={t.upsellAction} href={upsellHref} reason="question" />}
        {state === "exhausted" && !item && (hasUpsell(state, tier) ? <UpsellLine text={tier === "FREE" ? t.upsellFree : t.upsellPro} action={t.upsellAction} href={upsellHref} reason="quota" /> : <p className="text-ui text-foreground">{t.card.exhaustedMax}</p>)}
        {state === "ready" && !item && (
          <>
            <AnswerBox t={t} maxChars={status?.maxAnswerChars ?? 1500} rows={ROWS} onSubmit={submit} onError={setError} />
            <p className="mt-2 text-meta text-muted-foreground">{t.privacy}</p>
          </>
        )}
        {item?.grade && <Result locale={locale} t={t} session={session} item={item} tier={tier ?? "FREE"} maxChars={status?.maxAnswerChars ?? 1500} upsellHref={upsellHref} onItem={updateItem} onError={setError} />}
        {error && (
          <p role="alert" className="mt-3 text-ui text-destructive">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function Result({ locale, t, session, item, tier, maxChars, upsellHref, onItem, onError }: { locale: Locale; t: AiInterviewStrings; session: Session | null; item: Item; tier: string; maxChars: number; upsellHref: string; onItem: (item: Item) => void; onError: (message: string | null) => void }) {
  if (!item.grade || !session) return null;
  return (
    <div className="grid gap-4">
      <p className="whitespace-pre-wrap border-l-2 border-border pl-3 text-ui text-muted-foreground wrap-anywhere">{item.answer}</p>
      <GradeView t={t} grade={item.grade} />
      {item.grade.followUp && (
        <div className="grid gap-3 border border-border p-4">
          <p className="text-ui font-semibold text-foreground">
            {t.followUp}: <span className="font-normal">{item.grade.followUp}</span>
          </p>
          {item.followGrade ? (
            <>
              <p className="whitespace-pre-wrap border-l-2 border-border pl-3 text-ui text-muted-foreground wrap-anywhere">{item.followAnswer}</p>
              <GradeView t={t} grade={item.followGrade} compact />
            </>
          ) : tier === "FREE" ? (
            <UpsellLine text={t.followUpPro} action={t.upsellAction} href={upsellHref} reason="follow_up" outline />
          ) : (
            <AnswerBox t={t} maxChars={maxChars} rows={ROWS} label={t.followUpAnswer} onSubmit={async (answer) => onItem(await api<Item>(`/ai-interview/sessions/${session.id}/items/${item.position}/follow-up`, { method: "POST", body: { answer } }))} onError={onError} />
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ResultShareDialog locale={locale} source={{ kind: "ai_grade", session: session.id, position: item.position }} />
        <Link href={localePath(locale, "/interview/ai/")} className="text-ui font-semibold text-primary hover:underline">
          {t.card.fullInterview}
        </Link>
      </div>
    </div>
  );
}

function UpsellLine({ text, action, href, reason, outline }: { text: string; action: string; href: string; reason: "quota" | "question" | "follow_up"; outline?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="min-w-0 text-ui text-foreground">{text}</p>
      <Button asChild size="sm" variant={outline ? "outline" : "default"}>
        <Link href={href} onClick={() => reportFunnel("ai_card_upsell_clicked", reason, { keepalive: true })}>
          {action}
        </Link>
      </Button>
    </div>
  );
}

// Giữ đúng chỗ của ô gõ (cùng số dòng, cùng hàng đếm ký tự + nút) hoặc nút đăng nhập, để khung không đổi cao khi dữ liệu về.
function Placeholder({ t, guest }: { t: AiInterviewStrings; guest: boolean }) {
  if (guest) return <Skeleton className="h-9 w-28" />;
  return (
    <div role="status" aria-label={t.loading} className="grid gap-2">
      <Textarea aria-hidden="true" tabIndex={-1} rows={ROWS} disabled placeholder={t.placeholder} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-32" />
      </div>
      <p className="text-meta text-muted-foreground">{t.privacy}</p>
    </div>
  );
}
