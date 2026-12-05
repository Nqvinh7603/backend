"use client";

import { ArrowRight, Check, Gift, LockKeyhole, QrCode } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { reportFunnel } from "@/features/activation/funnel";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { PriceTag } from "./price-tag";
import { ProRequestForm } from "./request-form";
import { useQuestionTotal } from "./site-counts";
import { proStrings } from "./strings";
import type { ProPlan } from "./types";
import { checkoutHref, preferredPlan, upsellState, type TrialKind } from "./upsell";
import { upsellStrings } from "./upsell-strings";
import { useProStatus } from "./use-pro-status";

export const CHECKOUT_PATH = "/me/pro/";
export const INVITE_PATH = "/me/invite/";

type Variant = "question" | "mock" | "review" | "runner" | "sql" | "lab";

// Lượt dùng thử ứng với từng chỗ khoá (chấm SQL pro và bài dự án pro dùng chung lượt chạy code Pro với bài Java).
const TRIAL_OF: Record<Variant, TrialKind | null> = { question: "answers", mock: "mock", review: "answers", runner: "code", sql: "code", lab: "code" };

// Bảng mời Pro đúng lúc cần, ở chỗ lẽ ra là nội dung (câu pro, Phỏng vấn thử, thẻ Ôn lại, nút chạy code, chấm SQL):
//   khách          "Đăng ký miễn phí để dùng thử Pro 3 lượt/ngày" + đăng ký / đăng nhập
//   hết lượt thử   "Bạn đã dùng hết 3 lượt thử … hôm nay" (lượt mới lúc 0 giờ giờ Việt Nam)
// rồi giá trị cụ thể của Pro, giá các gói từ API (kèm ưu đãi và số suất còn lại), nút chính "Mở Pro bằng QR" sang trang
// thanh toán mở sẵn gói ưu đãi, nút phụ "Mời bạn bè nhận 7 ngày Pro". Thành viên còn thấy lối "Xin mở Pro miễn phí" ở chân.
// proOnly: bài pro_only (khó nhất), không có lượt dùng thử: không nhắc tới lượt thử, chỉ mời Pro (khách: mời tạo tài khoản).
export function ProLockPanel({ locale, variant, proOnly = false }: { locale: Locale; variant: Variant; proOnly?: boolean }) {
  const text = proStrings(locale);
  const up = upsellStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const isSignedIn = Boolean(user);
  const { status, setStatus } = useProStatus(locale, isSignedIn);
  const guestPlans = useGuestPlans(locale, !isSignedIn && !isLoading);
  const questionTotal = useQuestionTotal();
  const [isRequestOpen, setRequestOpen] = useState(false);
  const trialKind = proOnly ? null : TRIAL_OF[variant];
  const state = upsellState({ isSignedIn, status, kind: trialKind ?? "answers" });

  useEffect(() => {
    if (isSignedIn) reportFunnel("upsell_shown", proOnly ? `${variant}_pro_only` : variant);
  }, [isSignedIn, variant, proOnly]);

  const fallback = {
    question: { title: text.locked.title, body: text.locked.body },
    mock: { title: text.locked.mockTitle, body: text.locked.mockBody },
    review: { title: text.locked.reviewTitle, body: text.locked.reviewBody },
    runner: { title: text.locked.runnerTitle, body: text.locked.runnerBody },
    sql: { title: text.locked.sqlTitle, body: text.locked.sqlBody },
    lab: { title: text.locked.labTitle, body: text.locked.labBody },
  }[variant];
  const proOnlyCopy = { title: text.locked.proOnlyTitle, body: text.locked.proOnlyBody };
  const copy = proOnly
    ? proOnlyCopy
    : state.kind === "guest"
      ? { title: up.guestTitle(state.perDay), body: up.guestBody }
      : state.kind === "exhausted" && state.limit > 0 && trialKind
        ? { title: up.exhaustedTitle(state.limit, up.what[trialKind]), body: up.exhaustedBody }
        : fallback;
  const plans = (isSignedIn ? status?.plans : guestPlans) ?? [];
  const plan = plans.length ? preferredPlan(plans) : undefined;
  const isCompact = variant === "review";
  const request = status?.request;

  return (
    <section aria-labelledby={`pro-lock-${variant}`} className="border border-border bg-card">
      <div className="p-5 sm:p-6">
        <p className="flex items-center gap-2 text-label text-primary">
          <LockKeyhole className="size-4" aria-hidden="true" />
          {text.badge}
        </p>
        <h2 id={`pro-lock-${variant}`} className="mt-2 text-subhead text-foreground">
          {copy.title}
        </h2>
        <p className="mt-1.5 max-w-prose text-ui text-muted-foreground">{copy.body}</p>
        {!isCompact && (
          <ul className="mt-4 grid gap-1.5">
            {up.value(questionTotal).map((perk) => (
              <li key={perk} className="flex items-start gap-2 text-ui text-foreground">
                <Check className="mt-1 size-3.5 shrink-0 text-success" strokeWidth={2.5} aria-hidden="true" />
                {perk}
              </li>
            ))}
          </ul>
        )}
        {!isCompact && plans.length > 0 && <PlanList locale={locale} label={up.plansLabel} plans={plans} highlighted={plan?.code} />}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          {state.kind === "guest" ? (
            <>
              <Button asChild>
                <Link href={localePath(locale, "/signup/")} prefetch={false}>
                  {up.signUp}
                  <ArrowRight />
                </Link>
              </Button>
              <Link href={localePath(locale, "/login/")} prefetch={false} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {up.signIn}
              </Link>
            </>
          ) : (
            <>
              <Button asChild>
                <Link href={localePath(locale, checkoutHref(plan))} prefetch={false}>
                  <QrCode />
                  {status?.autoConfirm === false ? up.payQrManual : up.payQr}
                </Link>
              </Button>
              <Link href={localePath(locale, INVITE_PATH)} prefetch={false} className="inline-flex items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
                <Gift className="size-4" aria-hidden="true" />
                {up.invite}
              </Link>
            </>
          )}
        </div>
      </div>
      {isSignedIn && !isCompact && (
        <div className="border-t border-border bg-muted/40 px-5 py-4 sm:px-6">
          {isRequestOpen || request?.status === "PENDING" ? (
            <ProRequestForm locale={locale} request={request} onChanged={(next) => setStatus((current) => (current ? { ...current, request: next } : current))} />
          ) : (
            <p className="text-ui text-muted-foreground">
              {text.locked.requestHint}{" "}
              <button type="button" onClick={() => setRequestOpen(true)} className="cursor-pointer font-semibold text-primary underline-offset-4 hover:underline">
                {text.locked.request}
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function PlanList({ locale, label, plans, highlighted }: { locale: Locale; label: string; plans: ProPlan[]; highlighted?: string }) {
  return (
    <div className="mt-5">
      <h3 className="text-label text-muted-foreground">{label}</h3>
      <ul className={cn("mt-2 grid gap-px border border-border bg-border", plans.length > 1 && "sm:grid-cols-2")}>
        {plans.map((plan) => (
          <li key={plan.code} className={cn("bg-card px-4 py-3", plan.code === highlighted && "bg-primary-light")}>
            <span className="block text-meta font-semibold text-muted-foreground">{plan.name}</span>
            <PriceTag locale={locale} plan={plan} className="mt-0.5 block text-ui" />
          </li>
        ))}
      </ul>
    </div>
  );
}

// Khách không có /pro/status: giá lấy ở GET /api/pro/plans (công khai).
function useGuestPlans(locale: Locale, enabled: boolean) {
  const [plans, setPlans] = useState<ProPlan[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let isCancelled = false;
    api<{ plans: ProPlan[] }>(`/pro/plans?locale=${locale}`)
      .then((body) => !isCancelled && setPlans(body?.plans ?? []))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [enabled, locale]);
  return plans;
}
