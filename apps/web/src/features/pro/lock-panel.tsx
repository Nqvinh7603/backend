"use client";

import { OfferOptIn } from "@/features/account/offer-opt-in";
import { ArrowRight, Check, Gift, LockKeyhole, QrCode } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useUpsellSlot } from "./upsell-slot";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { withNextHref } from "@/features/auth/post-auth";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { PriceTag } from "./price-tag";
import { ProRequestForm } from "./request-form";
import { useQuestionTotal } from "./site-counts";
import { offerLockLine } from "./offer";
import { proStrings } from "./strings";
import { planOrder, proPlansOnly, type ProPlan, type TrialAllowance } from "./types";
import { checkoutHref, preferredPlan, upsellState, type TrialKind } from "./upsell";
import { upsellStrings } from "./upsell-strings";
import { useLaunchOffer } from "./use-launch-offer";
import { useProStatus } from "./use-pro-status";

export const CHECKOUT_PATH = "/me/pro/";
export const INVITE_PATH = "/me/invite/";

type Variant = "question" | "mock" | "review" | "runner" | "sql" | "lab" | "post";

// Lượt dùng thử ứng với từng chỗ khoá (chấm SQL pro và bài dự án pro dùng chung lượt chạy code Pro với bài Java; bài viết Pro có lượt đọc riêng).
const TRIAL_OF: Record<Variant, TrialKind | null> = { question: "answers", mock: "mock", review: "answers", runner: "code", sql: "code", lab: "code", post: "posts" };
// Tên chỗ mời trong phễu (upsell_shown): bài viết là post_paywall (cả bài pro_only).
const SURFACE: Record<Variant, string> = { question: "question", mock: "mock", review: "review", runner: "runner", sql: "sql", lab: "lab", post: "post_paywall" };

// Bài Pro (variant "post"): mức truy cập, phút đọc còn lại, mục lục khoá của phần sau chỗ cắt, và link đọc bằng lượt thử.
export type PostPaywall = { access: "pro" | "pro_only"; minutes: number; outline?: ReactNode; trialHref: string };

// Bảng mời Pro đúng lúc cần, ở chỗ lẽ ra là nội dung (câu pro, Phỏng vấn thử, thẻ Ôn lại, nút chạy code, chấm SQL):
//   khách          (07/12/2026: khách chạm bảng mời 612 lần/tuần) "Đọc trọn bài này miễn phí" + số lượt thật của tài khoản
//                  miễn phí (GET /api/pro/plans → trial), nút chính "Đăng ký miễn phí — mở thử bài Pro" ngay dưới tiêu đề,
//                  nút phụ "Xem gói Pro", rồi "Đã có tài khoản? Đăng nhập". Đăng ký xong quay về đúng URL (?next= / cookie
//                  sob_next) và proxy tự mở bằng 1 lượt thử. Khách không thấy bảng giá (đã có ở /pro).
//   hết lượt thử   "Bạn đã dùng hết 3 lượt thử … hôm nay" (lượt mới lúc 0 giờ giờ Việt Nam)
// rồi giá trị cụ thể của Pro, giá các gói từ API (kèm ưu đãi và số suất còn lại), nút chính "Mở Pro bằng QR" sang trang
// thanh toán mở sẵn gói ưu đãi, nút phụ "Mời bạn bè nhận 7 ngày Pro". Thành viên còn thấy lối "Xin mở Pro miễn phí" ở chân.
// proOnly: mục pro_only (khó nhất), không có lượt dùng thử: không nhắc tới lượt thử, chỉ mời Pro (khách: mời tạo tài khoản).
// post: bài viết Pro (variant "post"); access "pro_only" của bài cũng là proOnly.
// proactive (09/12/2026): bảng hiện ở chỗ người dùng KHÔNG tự mở nội dung Pro (thẻ Pro giữa bộ Ôn lại / Phỏng vấn thử): qua
// trần (upsell-slot.ts: không trong 3 ngày đầu, tối đa một chỗ mỗi ngày); bị chặn thì chỉ một dòng trung tính, không giá,
// không nút. Không proactive (mặc định): khoá trên nội dung Pro người dùng tự mở, luôn hiện. upsell_shown đếm ở API, chỉ
// khi bảng thật sự vẽ.
export function ProLockPanel({ locale, variant, proOnly = false, post, proactive = false }: { locale: Locale; variant: Variant; proOnly?: boolean; post?: PostPaywall; proactive?: boolean }) {
  const text = proStrings(locale);
  const up = upsellStrings(locale);
  const { user, isLoading } = useCurrentUser();
  // Khách đăng ký / đăng nhập từ bảng này: xong việc quay lại đúng câu, đúng bài đang xem.
  const pathname = usePathname();
  const isSignedIn = Boolean(user);
  const { status, setStatus } = useProStatus(locale, isSignedIn);
  const guest = useGuestPlans(locale, !isSignedIn && !isLoading);
  const guestPlans = guest?.plans ?? null;
  const questionTotal = useQuestionTotal();
  const [isRequestOpen, setRequestOpen] = useState(false);
  const isProOnly = proOnly || post?.access === "pro_only";
  const trialKind = isProOnly ? null : TRIAL_OF[variant];
  const state = upsellState({ isSignedIn, status, kind: trialKind ?? "answers", allowance: guest?.trial });
  const isGuest = state.kind === "guest";
  const guestTry = isGuest && trialKind ? up.guestTry[trialKind] : null;

  const slot = useUpsellSlot(variant === "post" || !isProOnly ? SURFACE[variant] : `${variant}_pro_only`, { proactive, enabled: isSignedIn });

  const fallback = {
    question: { title: text.locked.title, body: text.locked.body },
    mock: { title: text.locked.mockTitle, body: text.locked.mockBody },
    review: { title: text.locked.reviewTitle, body: text.locked.reviewBody },
    runner: { title: text.locked.runnerTitle, body: text.locked.runnerBody },
    sql: { title: text.locked.sqlTitle, body: text.locked.sqlBody },
    lab: { title: text.locked.labTitle, body: text.locked.labBody },
    post: isProOnly ? { title: up.post.proOnlyTitle, body: up.post.proOnlyBody } : { title: up.post.title, body: up.post.body(post?.minutes ?? 1) },
  }[variant];
  const proOnlyCopy = variant === "post" ? fallback : { title: text.locked.proOnlyTitle, body: text.locked.proOnlyBody };
  const copy = isProOnly
    ? proOnlyCopy
    : guestTry && state.kind === "guest"
      ? { title: guestTry.title, body: guestTry.body(state.perDay) }
      : state.kind === "guest" && variant === "post"
      ? { title: up.post.guestTitle(state.perDay), body: up.post.guestBody }
      : state.kind === "guest"
      ? { title: up.guestTitle(state.perDay), body: up.guestBody }
      : state.kind === "exhausted" && state.limit > 0 && trialKind
        ? { title: up.exhaustedTitle(state.limit, up.what[trialKind]), body: up.exhaustedBody }
        : fallback;
  // Thành viên còn lượt đọc thử hôm nay (bài pro, không phải pro_only): nút chính là đọc toàn bài bằng 1 lượt.
  const trialLeft = variant === "post" && !isProOnly && state.kind === "trial" ? state : null;
  const perks = variant === "post" ? up.post.value(questionTotal) : up.value(questionTotal);
  // Bảng mời Pro chỉ bán Pro: gói Max (nếu đã ra mắt) có chỗ riêng ở /pro và /me/pro.
  const plans = proPlansOnly((isSignedIn ? status?.plans : guestPlans) ?? []);
  const plan = plans.length ? preferredPlan(plans) : undefined;
  const isCompact = variant === "review";
  const request = status?.request;
  // Ưu đãi có hạn đang chạy (mã trong banner hoặc ưu đãi ra mắt): thêm "còn N ngày" dưới bảng giá cho thành viên.
  const offerLine = offerLockLine(locale, useLaunchOffer(isSignedIn && !isCompact && (!proactive || slot === true)));

  if (proactive && isSignedIn && slot !== true) return <p className="border border-border bg-card px-5 py-4 text-ui text-muted-foreground">{up.quietPro}</p>;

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
        {isGuest && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button asChild variant={guestTry ? "default" : "outline"}>
              <Link href={withNextHref(localePath(locale, "/signup/"), pathname)} prefetch={false}>
                {guestTry ? guestTry.cta : up.signUp}
                {guestTry && <ArrowRight />}
              </Link>
            </Button>
            <Button asChild variant={guestTry ? "outline" : "default"}>
              <Link href={localePath(locale, "/pro/")} prefetch={false}>
                {up.seePlans}
              </Link>
            </Button>
            <Link href={withNextHref(localePath(locale, "/login/"), pathname)} prefetch={false} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {up.signIn}
            </Link>
          </div>
        )}
        {post?.outline}
        {!isCompact && (
          <ul className="mt-4 grid gap-1.5">
            {perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2 text-ui text-foreground">
                <Check className="mt-1 size-3.5 shrink-0 text-success" strokeWidth={2.5} aria-hidden="true" />
                {perk}
              </li>
            ))}
          </ul>
        )}
        {!isCompact && !isGuest && plans.length > 0 && <PlanList locale={locale} label={up.plansLabel} plans={plans} highlighted={plan?.code} />}
        {offerLine && <p className="mt-2 text-meta font-semibold text-primary tabular-nums">{offerLine}</p>}
        {!isGuest && (
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            {trialLeft && post && (
              <>
                {/* Link thường (tải lại cả trang): proxy chỉ trừ lượt khi người đọc tự mở trang, không khi prefetch. */}
                <Button asChild>
                  <a href={post.trialHref}>
                    {up.post.readWithTrial}
                    <ArrowRight />
                  </a>
                </Button>
                <span className="text-meta font-medium text-muted-foreground tabular-nums">{up.post.trialLeft(trialLeft.remaining, trialLeft.limit)}</span>
              </>
            )}
            <Button asChild variant={trialLeft ? "outline" : "default"}>
              <Link href={localePath(locale, checkoutHref(plan))} prefetch={false}>
                <QrCode />
                {status?.autoConfirm === false ? up.payQrManual : up.payQr}
              </Link>
            </Button>
            <Link href={localePath(locale, INVITE_PATH)} prefetch={false} className="inline-flex items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
              <Gift className="size-4" aria-hidden="true" />
              {up.invite}
            </Link>
          </div>
        )}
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
          <OfferOptIn locale={locale} source="paywall" className="mt-3 border-t border-border pt-3" />
        </div>
      )}
    </section>
  );
}

function PlanList({ locale, label, plans, highlighted }: { locale: Locale; label: string; plans: ProPlan[]; highlighted?: string }) {
  return (
    <div className="mt-5">
      <h3 className="text-label text-muted-foreground">{label}</h3>
      <ul className={cn("mt-2 grid gap-px border border-border bg-border", plans.length === 2 && "sm:grid-cols-2", plans.length > 2 && "sm:grid-cols-3")}>
        {[...plans].sort(planOrder).map((plan) => (
          <li key={plan.code} className={cn("bg-card px-4 py-3", plan.code === highlighted && "bg-primary-light")}>
            <span className="block text-meta font-semibold text-muted-foreground">{plan.name}</span>
            <PriceTag locale={locale} plan={plan} className="mt-0.5 block text-ui" />
          </li>
        ))}
      </ul>
    </div>
  );
}

// Khách không có /pro/status: giá và lượt thử mỗi ngày của tài khoản miễn phí lấy ở GET /api/pro/plans (công khai).
function useGuestPlans(locale: Locale, enabled: boolean) {
  const [plans, setPlans] = useState<{ plans: ProPlan[]; trial?: TrialAllowance | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let isCancelled = false;
    api<{ plans: ProPlan[]; trial?: TrialAllowance | null }>(`/pro/plans?locale=${locale}`)
      .then((body) => !isCancelled && setPlans({ plans: body?.plans ?? [], trial: body?.trial }))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [enabled, locale]);
  return plans;
}
