"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { CheckDraw } from "@/components/ui/check-draw";
import { Mascot } from "@/features/companion/mascot";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { cn } from "@/lib/utils";
import { claimWaitMs, formatCountdown, furtherStage, hasActivePro, isOpenOrder, isPaidNow, payView, planDetail, proEndAfter, remainingMs, shouldAutoCreate, shouldRepriceForVoucher, waitSeconds, type CheckoutStage } from "./checkout-flow";
import { interviewBadge, paidThisWeekLine } from "./checkout-hints";
import { cheaperFallback, fallbackCopy, type Fallback } from "./checkout-fallback";
import { maxSteer, maxSteerCopy, renewalEnd } from "./checkout-max-steer";
import { apartLine, comboDeal, type ComboDeal } from "./combo";
import type { UnlockCounts } from "./checkout-unlocks";
import { UnlockNote } from "./unlock-note";
import { ClaimDialog } from "./claim-dialog";
import { CopyField } from "./copy-field";
import { planNote, POPULAR_PLAN } from "./plan-note";
import { PlanNoteLines, PopularBadge } from "./plan-note-view";
import { expiryCopy, expiryStrings } from "./expiry-offer";
import { ExpiryOfferNote } from "./expiry-offer-note";
import { timedPromoUntil } from "./deal";
import { PlanChangeNote } from "./deal-countdown";
import { PriceTag } from "./price-tag";
import { orderStrings } from "./order-strings";
import { QrCode, saveQrImage } from "./qr-code";
import { ProRequestForm } from "./request-form";
import { CheckoutFaq, ExitSurvey, PaymentFacts, ProofLine } from "./checkout-trust";
import type { ExitReason } from "./trust";
import { weekCreditLine, weekHighlight } from "./trust";
import { policyPath } from "./policy";
import { proStrings } from "./strings";
import { addedLine, ownedPlan } from "./owned-plan";
import { defaultPlan, keepLine, maxPlansOnly, maxStatusLines, maxStrings, oldCreditLine } from "./max";
import { pickerTiers, planForTier, plansOfTier, tierOf } from "./tier-picker";
import { courseCopy, courseIncludedLine, includesCourse, isCourseOrder, isCoursePaid, regularLine } from "./course-offer";
import { comboAsPlan, courseAsPlan, formatThousands, formatVnd, planOrder, type CourseOffer, type PlanTier, type ProCombo, type ProOrder, type ProPlan } from "./types";
import { useProStatus } from "./use-pro-status";
import { LEGAL_PATHS, legalLabels } from "@/features/legal/content";
import { useLiveEvent } from "@/features/realtime/live-events";
import { autoVoucher, codeElsewhere, isVoucherError, normalizeVoucher, orderNote, percentOff, planPrice, voucherCheckError, voucherForPlan, type VoucherQuote } from "./voucher";
import { reportFunnel } from "@/features/activation/funnel";
import { profile } from "@/features/about/profile";

function requestedPlan() {
  if (typeof window === "undefined") return null;
  const plan = new URLSearchParams(window.location.search).get("plan");
  return plan && /^[A-Z0-9_]{2,16}$/.test(plan) ? plan : null;
}

// ?voucher=TET20 (link trong email, banner): điền sẵn ô mã giảm giá.
function linkVoucher() {
  if (typeof window === "undefined") return "";
  return (new URLSearchParams(window.location.search).get("voucher") ?? "").replace(/\s+/g, "").toUpperCase().slice(0, 16);
}

// Không có ?voucher= mà đang có mã tự áp (cùng danh sách PaymentService.AUTO_VOUCHERS): điền sẵn luôn, khỏi đi tìm mã.
// Lúc prerender (không có window) trả "" như linkVoucher: Next chặn đọc Date.now() khi dựng sẵn trang.
function dropPlanFromUrl() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("plan")) return;
  url.searchParams.delete("plan");
  window.history.replaceState(window.history.state, "", url);
}

function requestedVoucher() {
  if (typeof window === "undefined") return "";
  return linkVoucher() || autoVoucher() || "";
}

const formatDate = (locale: Locale, iso: string) => new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

// Đếm ngược hiệu lực mã, mỗi giây một lần; về 0 thì báo onExpired một lần.
function useCountdown(expiresAt: string | undefined) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt && now !== null ? remainingMs(expiresAt, now) : null;
}

// Giờ máy, đo sau lần vẽ đầu (khung dựng trên server không có giờ máy) và mỗi phút một lần: đủ cho dòng hạn Pro theo ngày.
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// Còn bao lâu mới bấm được "Tôi đã chuyển khoản" cho đơn đang hiện QR (30 giây từ lúc QR hiện, xem claimWaitMs).
// null trước lần đo đầu (khung dựng trên server) thì nút vẫn khoá; hết chờ thì thôi đếm.
function useClaimWait(code: string | null, createdAt: string | undefined) {
  const [wait, setWait] = useState<{ code: string; ms: number } | null>(null);
  useEffect(() => {
    if (!code) return;
    const shownAt = Date.now();
    const tick = () => {
      const ms = claimWaitMs(createdAt, shownAt, Date.now());
      setWait({ code, ms });
      return ms;
    };
    if (tick() === 0) return;
    const timer = setInterval(() => tick() === 0 && clearInterval(timer), 1000);
    return () => clearInterval(timer);
  }, [code, createdAt]);
  return code && wait?.code === code ? wait.ms : null;
}

// Trang /me/pro, một màn (07/12/2026; trước đó 22 người mở trang chỉ 6 người bấm "Tạo mã thanh toán"):
// chọn gói → bấm "Thanh toán" (từ 29/12/2026; đến bằng nút mua ?plan= thì khỏi bấm) → QR (API trả lại đơn cũ nếu cùng gói còn hạn) → chép số tiền / nội dung → "Tôi đã
// chuyển khoản" → trang tự hỏi lại tới khi SePay báo tiền về → màn thành công. Chuỗi VietQR chỉ có trong câu trả lời của
// API cho chính chủ đơn (đã đăng nhập), không nằm trong HTML dựng sẵn.
// Phễu: checkout_opened, checkout_plan_selected (bấm đổi gói), checkout_qr_shown, checkout_copied (memo | amount | account),
// checkout_left (bỏ trang khi đơn chưa trả, chi tiết = bước xa nhất: plan | qr | copied | claimed).
// Pro trả phí còn hơn 30 ngày (21/12/2026): mời Pro Max trước, gia hạn Pro vẫn mua được (checkout-max-steer.ts);
// checkout_max_steer_shown / checkout_max_steer_clicked, chi tiết primary | secondary. maxQuestions: số câu chỉ có ở Max.
export function ProCheckout({ locale, maxQuestions = 0, unlocks }: { locale: Locale; maxQuestions?: number; unlocks?: UnlockCounts }) {
  const o = orderStrings(locale);
  const courseText = courseCopy(locale);
  const { status, error, setStatus, reload } = useProStatus(locale);
  // Đơn khoá học: những câu "Pro tự mở…" thành "Khoá học tự mở…" (course-offer.ts).
  const t = { ...proStrings(locale).checkout, ...(isOpenOrder(status?.order) && isCourseOrder(status.order) ? courseText.checkout : {}) };
  const now = useNow();
  const [qrSaveFailed, setQrSaveFailed] = useState(false);
  const order = status?.order;
  const hasOpenOrder = isOpenOrder(order);
  const isWaiting = !!status?.autoConfirm && hasOpenOrder;
  // Đơn đang mở và ngân hàng báo tự động: hỏi lại trạng thái 5 giây một lần (tối đa 30 phút) để mở Pro ngay khi tiền về.
  const hadOpenOrder = useRef(false);
  const [isPaid, setPaid] = useState(false);
  // Tab ẩn thì thôi hỏi (không tốn pin, không gọi API vô ích); quay lại tab là hỏi ngay một lần.
  useEffect(() => {
    if (!isWaiting) return;
    hadOpenOrder.current = true;
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > 30 * 60_000) clearInterval(timer);
      else if (document.visibilityState === "visible") reload();
    }, 5000);
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isWaiting, reload]);
  useEffect(() => {
    if (hasOpenOrder) hadOpenOrder.current = true;
  }, [hasOpenOrder]);
  // Webhook SePay xác nhận → API đẩy "order.paid" qua SSE: đọc lại ngay thay vì chờ nhịp 5 giây (nhịp vẫn giữ làm dự phòng).
  useLiveEvent(["order.paid", "pro.granted"], () => reload());
  // Đã trả khi đơn vừa thấy mở nay không còn mở mà có Pro. Trước 09/12/2026 chỉ xét "có Pro": người đang có Pro mở trang
  // để gia hạn thấy ngay màn "Pro đã mở" dù chưa trả gì.
  // Đơn khoá học có dấu hiệu riêng: không mở Pro, nên không xét "có Pro".
  const seenCourse = useRef<CourseOffer | null>(null);
  const [paidCourse, setPaidCourse] = useState<string | null>(null);
  useEffect(() => {
    if (!status) return;
    if (isOpenOrder(status.order)) {
      seenCourse.current = isCourseOrder(status.order) ? (status.course ?? null) : null;
      return;
    }
    if (seenCourse.current) {
      if (isCoursePaid(seenCourse.current, false, status.course)) {
        setPaidCourse(seenCourse.current.slug);
        setPaid(true);
      }
      return;
    }
    if (isPaidNow(hadOpenOrder.current, status)) setPaid(true);
  }, [status]);
  // Đến từ bảng mời Pro: ?plan=<mã> mở sẵn gói đó (thường là gói đang ưu đãi). Lần vẽ đầu là khung chờ (chưa có status),
  // nên đọc URL ngay trong hàm khởi tạo không lệch với bản dựng trên server.
  // Giữ trong state: tạo đơn xong thì bỏ ?plan= khỏi URL, để trả tiền rồi tải lại trang không sinh thêm đơn.
  const [requested] = useState<string | null>(requestedPlan);
  const [selected, setSelected] = useState<string | null>(requested);
  // Đang có đơn mở mà xem gói khác: chưa đụng tới đơn cũ, bấm "Thanh toán" mới thay.
  const [draft, setDraft] = useState<string | null>(null);
  // Tầng đang xem ở công tắc "Pro | Max" (null = theo gói đang chọn) và gói chọn gần nhất của mỗi tầng (quay lại thì giữ).
  const [viewTier, setViewTier] = useState<PlanTier | null>(null);
  const lastPick = useRef<Partial<Record<PlanTier, string>>>({});
  useEffect(() => {
    reportFunnel("checkout_opened", requested ? "upsell" : "");
  }, [requested]);
  const [state, setState] = useState<{ isBusy: boolean; error?: string }>({ isBusy: false });
  // Đã thử tạo đơn (tự động hay bấm): sau đó không còn "sắp tự tạo", nên không vẽ khung chờ nữa (payView).
  const [hasTried, setTried] = useState(false);
  const [voucherInput, setVoucherInput] = useState(requestedVoucher);
  const [voucher, setVoucher] = useState<{ quote?: VoucherQuote; error?: string; isChecking?: boolean }>({});
  const [isVoucherOpen, setVoucherOpen] = useState(() => Boolean(requestedVoucher()));
  // Có ?voucher= thì chờ kiểm mã xong rồi mới tự tạo đơn, để đơn đầu tiên đã mang mã (không tạo rồi thay).
  const [isVoucherPending, setVoucherPending] = useState(() => Boolean(requestedVoucher()));
  const v = t.voucher;

  // Bước xa nhất (cho checkout_left). Ref để trình nghe pagehide đọc được giá trị mới nhất.
  const stage = useRef<CheckoutStage>("plan");
  const reach = (next: CheckoutStage) => (stage.current = furtherStage(stage.current, next));
  const isPaidRef = useRef(false);
  useEffect(() => {
    isPaidRef.current = isPaid;
  }, [isPaid]);
  useEffect(() => {
    const leave = () => {
      if (!isPaidRef.current) reportFunnel("checkout_left", stage.current, { keepalive: true });
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  const plans = status ? [...status.plans].sort(planOrder) : [];
  const openPlan = hasOpenOrder ? order.plan : null;
  const ownsLifetime = status?.lifetime === true && !status.bypass;
  // Chọn sẵn gói "Phổ biến nhất" (3 tháng, như trước 13/12), không phải gói rẻ nhất xếp đầu (Pro 7 ngày). Pro trọn đời:
  // gói Pro không mua được nữa, chọn sẵn gói Max đầu tiên.
  const combo = status?.combo ?? null;
  // Combo Pro + sổ tay chọn được như một gói (thẻ riêng dưới lưới), nhưng không vào lưới gói, giá mỗi tháng hay công tắc tầng.
  // Khoá học: cũng một thẻ riêng, mua được cả khi đang có Pro trọn đời hay Max.
  const course = status?.course ?? null;
  const buyable = [...plans, ...(combo ? [comboAsPlan(combo)] : []), ...(course ? [courseAsPlan(course)] : [])];
  // Phần trăm giảm thật của một gói (đã tính giá server tự áp): mời gói đang giảm trước, cả ở thẻ mời Max lẫn lúc đổi tầng.
  const discountOf = (item: ProPlan) => {
    const { price, regular } = planPrice(item, voucher.quote);
    return percentOff(price, regular);
  };
  // Mời Pro Max (Pro trả phí còn > 30 ngày): primary thì gói Max được chọn sẵn (chưa tạo đơn), gói Pro nằm dưới để gia hạn.
  const steer = status && now !== null ? maxSteer({ status, now, requested, discount: discountOf }) : null;
  const isSteerPrimary = steer?.mode === "primary";
  // Pro trọn đời mở link ?plan= của gói Pro: gói đó không mua được nữa, bỏ qua link và chọn sẵn Max.
  const plan = (hasOpenOrder ? draft : null) ?? openPlan ?? (selected && buyable.some((item) => item.code === selected && (!ownsLifetime || tierOf(item) === "MAX" || item.course)) ? selected : null) ?? (isSteerPrimary ? steer.upgrade.plan.code : ownsLifetime && course && maxPlansOnly(plans).length === 0 ? course.code : defaultPlan(plans, POPULAR_PLAN, ownsLifetime));

  async function createOrder(code: string, voucherCode?: string) {
    setTried(true);
    setState({ isBusy: true });
    try {
      // Combo và khoá học không bao giờ áp mã (API từ chối voucher_plan): không gửi mã đang nhập theo.
      const withVoucher = voucherCode && code !== combo?.code && code !== course?.code;
      const created = await api<ProOrder>("/pro/orders", { method: "POST", body: { plan: code, locale, ...(withVoucher ? { voucher: voucherCode } : {}) } });
      setStatus((previous) => (previous ? { ...previous, order: created } : previous));
      setDraft(null);
      setState({ isBusy: false });
      dropPlanFromUrl();
    } catch (cause) {
      const errorCode = cause instanceof ApiError ? cause.code : undefined;
      if (isVoucherError(errorCode)) {
        // Mã không dùng được nữa: bỏ mã, nút thử lại tạo đơn theo giá đang hiện.
        setVoucher({});
        setVoucherInput("");
        return setState({ isBusy: false, error: t.voucher.errors[errorCode] });
      }
      // Trạng thái trên trang đã cũ (đơn khác đã báo chuyển khoản, đã có Pro trọn đời): đọc lại để thấy đúng.
      if (errorCode === "order_open" || errorCode === "already_lifetime" || errorCode === "course_owned") reload();
      if (errorCode === "course_owned") return setState({ isBusy: false, error: courseText.owned });
      setState({ isBusy: false, error: errorCode && errorCode in t.errors ? t.errors[errorCode as keyof typeof t.errors] : t.errors.generic });
    }
  }

  // Đến từ nút mua của trang khác (?plan=): tạo (hoặc lấy lại) đơn ngay, không bắt bấm mua hai lần.
  const autoCreated = useRef(false);
  const canAutoCreate = (voucherPending: boolean) => !!status && !isSteerPrimary && shouldAutoCreate({ ...status, plans: buyable }, plan, { requested: requested !== null, isVoucherPending: voucherPending });
  const autoCreate = useEffectEvent(() => {
    if (autoCreated.current || !status || !canAutoCreate(isVoucherPending)) return;
    // Quay lại trang khi đơn đang mở rồi tiền về: người mua vừa trả xong, không tự tạo thêm đơn khác (29/12/2026: trả Pro trọn đời
    // xong có ngay đơn Max không ai bấm).
    if (seenCourse.current || isPaidNow(hadOpenOrder.current, status)) return;
    autoCreated.current = true;
    void createOrder(plan!, voucherForPlan(voucher.quote, plan!));
  });
  useEffect(() => {
    autoCreate();
  }, [status, isVoucherPending]);

  // Thẻ mời Max hiện: báo một lần mỗi kiểu (primary | secondary).
  const steerMode = steer?.mode ?? null;
  useEffect(() => {
    if (steerMode) reportFunnel("checkout_max_steer_shown", steerMode);
  }, [steerMode]);

  // QR của một đơn hiện trên màn: báo một lần mỗi mã đơn.
  const qrCode = hasOpenOrder && order.qrPayload ? order.code : null;
  useEffect(() => {
    if (!qrCode || !openPlan) return;
    stage.current = furtherStage(stage.current, "qr");
    reportFunnel("checkout_qr_shown", planDetail(openPlan));
  }, [qrCode, openPlan]);

  async function checkVoucher(raw: string) {
    const code = normalizeVoucher(raw);
    if (!code) return setVoucher({ error: v.format });
    setVoucher({ isChecking: true });
    try {
      const quote = await api<VoucherQuote>(`/pro/vouchers/${code}?locale=${locale}`);
      setVoucher({ quote });
      // Mã hợp lệ: đơn đang chờ chuyển đổi sang giá có mã (API thay đơn khi giá khác), QR cập nhật luôn. Chưa có đơn
      // thì lần tạo tự động sau đó mang mã luôn.
      if (plan && plan !== course?.code && !draft && shouldRepriceForVoucher(order)) await createOrder(plan, voucherForPlan(quote, plan));
    } catch (cause) {
      // Mã tự áp mà người này không dùng được (đã dùng, hết suất): lặng lẽ bỏ, giá thường như chưa có mã.
      if (!linkVoucher() && code === autoVoucher()) {
        setVoucherInput("");
        setVoucherOpen(false);
        return setVoucher({});
      }
      setVoucher({ error: v.errors[voucherCheckError(cause instanceof ApiError ? cause.code : undefined)] });
    }
  }
  const autoChecked = useRef(false);
  useEffect(() => {
    if (autoChecked.current || !status || !requestedVoucher()) return;
    autoChecked.current = true;
    void checkVoucher(requestedVoucher()).finally(() => setVoucherPending(false));
  });

  const countdown = useCountdown(hasOpenOrder && order.status === "PENDING" ? order.expiresAt : undefined);
  const claimWait = useClaimWait(hasOpenOrder && order.status === "PENDING" ? order.code : null, hasOpenOrder ? order.createdAt : undefined);
  const [isAsking, setAsking] = useState(false);
  // Hộp "vì sao chưa trả" đã đóng: hiện gợi ý gói rẻ hơn dưới QR (nếu đơn từ 99k, xem checkout-fallback).
  const [isFallbackOpen, setFallbackOpen] = useState(false);

  if (error)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 border border-border bg-card px-4 py-3">
        <p className="text-ui text-foreground">{o.loadFailed}</p>
        <Button size="sm" variant="outline" onClick={reload}>
          {o.retry}
        </Button>
      </div>
    );
  // Chờ cả giờ máy (đo ngay sau lần gắn đầu): thẻ mời Max tính theo hạn Pro, vẽ cùng lúc với phần còn lại, không xô bố cục. Khung chờ
  // cao một màn để lịch sử đơn và chân trang không nhảy khi nội dung về; key: thay hẳn phần tử, không tính là xê dịch.
  // Có thẻ mời Max thì chờ cả báo giá: gói mời và số tiền trên thẻ không đổi sau khi đã hiện.
  if (!status || now === null || (steer && isVoucherPending)) return <div key="loading" className="h-dvh animate-pulse border border-border bg-card" />;

  if (isPaid && paidCourse) return <CoursePaidPanel locale={locale} slug={paidCourse} />;
  if (isPaid) return <PaidPanel locale={locale} expiresAt={status.entitlement?.expiresAt ?? null} maxLines={maxStatusLines(locale, status.max)} />;

  const hasLifetime = ownsLifetime;
  const m = maxStrings(locale);
  const maxPlans = maxPlansOnly(plans);
  // Đang có gói của tầng này: mỗi thẻ nói mua thêm thì cộng từ ngày nào; gói đã mua thì thẻ mờ đi (vẫn bấm được để gia hạn).
  const ownedTier = (item: ProPlan) => (now === null ? null : ownedPlan(status, tierOf(item), now));
  const extraLines = (item: ProPlan) => {
    const owned = ownedTier(item);
    const keep = tierOf(item) === "MAX" ? keepLine(locale, item.keep) : weekCreditLine(item.weekCreditVnd, locale);
    return [includesCourse(item) ? courseIncludedLine(locale) : null, owned && now !== null ? addedLine(locale, owned, item, now) : null, keep].filter((line) => line !== null);
  };
  const tiers = pickerTiers(plans);
  const planTier = tierOf(plans.find((item) => item.code === plan) ?? {});
  // Mời Max kiểu primary: Max nằm ở thẻ mời phía trên, lưới bên dưới mở sẵn tầng Pro (gia hạn), không giấu.
  const activeTier = viewTier ?? (isSteerPrimary ? "PRO" : planTier);
  // Max đang chạy: dòng trạng thái nói rõ Max tới đâu rồi Pro chạy tiếp bao lâu.
  const maxLines = maxStatusLines(locale, status.max);
  // Thẻ mời Max đã nói "Bạn còn Pro tới …": không lặp dòng hạn Pro ở đầu trang.
  const header = steer ? null : maxLines.length ? maxLines.join(" ") : hasLifetime ? null : status.bypass ? t.bypass : status.entitlement ? (status.entitlement.expiresAt ? t.current(formatProLastDay(locale, status.entitlement.expiresAt)) : t.unlimited) : null;
  const orderPlan = hasOpenOrder ? plans.find((item) => item.code === order.plan) : undefined;
  const isShown = hasOpenOrder && draft === null;
  const isClaimed = hasOpenOrder && order.status === "PAID_CLAIMED";
  const isExpired = countdown === 0;
  // "Pro hiện tới X → sau khi mua tới Y": chỉ cho gói có hạn, khi đã biết giờ máy (sau lần vẽ đầu).
  const entitlementEnd = status.entitlement?.expiresAt;
  const isMaxOrder = hasOpenOrder && order.tier === "MAX";
  const isCourse = hasOpenOrder && isCourseOrder(order);
  const afterPurchase = hasOpenOrder && !isMaxOrder && !isCourse && !order.lifetime && now !== null && !(status.entitlement && !entitlementEnd) ? proEndAfter(entitlementEnd, now, order.months, order.days ?? 0) : null;
  // Đơn Max: Max nối sau Max đang chạy (hoặc từ bây giờ); Pro (nếu có) được giữ và chạy tiếp sau đó.
  const maxEndAfter = isMaxOrder && now !== null ? (orderPlan?.keep?.resumesAt ?? proEndAfter(status.max?.until, now, order.months, order.days ?? 0)) : null;
  const saveQr = async () => {
    if (!hasOpenOrder || !order.qrPayload) return;
    try {
      setQrSaveFailed(false);
      await saveQrImage(order.qrPayload, `steelreed-${order.code}.png`);
    } catch {
      setQrSaveFailed(true);
    }
  };
  const pick = (code: string) => {
    if ((code === plan && hasOpenOrder) || state.isBusy) return;
    setSelected(code);
    lastPick.current[tierOf(plans.find((item) => item.code === code) ?? {})] = code;
    reportFunnel("checkout_plan_selected", planDetail(code));
    // Mã QR nằm trên danh sách gói: đưa về đó để thấy mã của gói vừa chọn.
    if (isCourseFirst) document.getElementById("pro-pay")?.scrollIntoView({ block: "start" });
    // Chọn gói chỉ là chọn: thấy giá và hạn mới trước, bấm "Thanh toán" mới có đơn. Chọn lại đúng gói của đơn đang mở thì QR hiện lại.
    setDraft(hasOpenOrder && code !== openPlan ? code : null);
    setState({ isBusy: false });
  };
  const steerText = steer ? maxSteerCopy(locale, steer, planPrice(steer.upgrade.plan, voucher.quote).price, status.earlyBuyer ? 0 : maxQuestions) : null;
  // Tạo đơn xong thì đưa mã QR vào tầm mắt: nút bấm nằm dưới (hoặc trên) danh sách gói, mã hiện ở khối kế.
  const pay = async (code: string) => {
    await createOrder(code, voucherForPlan(voucher.quote, code));
    requestAnimationFrame(() => document.getElementById("pro-pay")?.scrollIntoView({ block: "start" }));
  };
  // Bấm thẻ mời Max: tạo (hoặc đổi sang) đơn Max ngay, như chọn gói rồi tạo mã.
  const takeSteer = () => {
    if (!steer || state.isBusy) return;
    const code = steer.upgrade.plan.code;
    reportFunnel("checkout_max_steer_clicked", steer.mode);
    reportFunnel("checkout_plan_selected", planDetail(code));
    setViewTier(null);
    setSelected(code);
    lastPick.current.MAX = code;
    void pay(code);
  };
  const pickedPlan = buyable.find((item) => item.code === plan);
  // Mã trong ô là của gói khác (NOEL69K chỉ cho Pro 3 tháng, đang xem Max): nói đúng như vậy, không ghi "giá đã tính mã".
  const elsewhere = codeElsewhere(voucher.quote, plan);
  const codePlans = elsewhere?.plans.flatMap((code) => buyable.find((item) => item.code === code)?.name ?? []) ?? [];
  const codeNote = voucher.quote && elsewhere ? v.elsewhere(voucher.quote.code, codePlans.length <= 2 ? codePlans.join(", ") : "", elsewhere.isDiscounted) : null;
  // "Gói này mở gì cho bạn" trên mã QR: chỉ cho người chưa có Pro (đang có Pro thì đây là gia hạn, thẻ mời Max nói phần thêm).
  // Khoá học là món khác, không mở câu hỏi nào.
  const showsUnlocks = !hasActivePro(status.entitlement, now) && !ownsLifetime && !status.max && !isClaimed && !pickedPlan?.course;
  // Hạn mới nếu mua gói đang chọn (chưa tạo đơn): Pro nối tiếp sau hạn hiện tại, Max nối sau Max đang chạy hoặc từ bây giờ.
  const pickedIsMax = !!pickedPlan && tierOf(pickedPlan) === "MAX";
  const proTo = pickedPlan && !pickedIsMax && !pickedPlan.course ? renewalEnd(entitlementEnd, now, pickedPlan) : null;
  const maxTo = pickedPlan && pickedIsMax ? (pickedPlan.keep?.resumesAt ?? proEndAfter(status.max?.until, now, pickedPlan.months, pickedPlan.days ?? 0)) : null;
  const pickedEnd = !pickedPlan
    ? null
    : pickedPlan.course
    ? courseText.kept
    : maxTo
      ? [m.maxUntilAfter(formatProLastDay(locale, maxTo)), keepLine(locale, pickedPlan.keep)].filter(Boolean).join(" ")
      : !proTo
        ? t.oneTime
        : entitlementEnd && Date.parse(entitlementEnd) > now
          ? o.extend(formatProLastDay(locale, entitlementEnd), formatProLastDay(locale, proTo))
          : o.firstUntil(formatProLastDay(locale, proTo));
  const view = payView({ hasOpenOrder: isShown, isExpired, willAutoCreate: canAutoCreate(false), hasTried, isBusy: state.isBusy, hasError: Boolean(state.error) });
  // Đổi tầng: chọn luôn gói hợp lý của tầng đó (gói đã chọn lần trước, gói đang giảm giá, gói cùng độ dài, gói 3 tháng) để QR khớp với
  // thứ đang thấy. Người có Pro trọn đời xem tầng Pro chỉ thấy dòng giải thích, không có gói nào để chọn.
  const switchTier = (tier: PlanTier) => {
    if (tier === activeTier) return;
    if (plan) lastPick.current[planTier] = plan;
    setViewTier(tier);
    if (tier === "PRO" && hasLifetime) return;
    const next = planForTier(plans, tier, plan, lastPick.current[tier], discountOf);
    if (next) pick(next);
  };
  const copied = (field: "memo" | "amount" | "account") => {
    reach("copied");
    reportFunnel("checkout_copied", field);
  };
  const claim = async () => {
    if (!hasOpenOrder) return;
    reach("claimed");
    setState({ isBusy: true });
    try {
      const claimed = await api<ProOrder>(`/pro/orders/${order.code}/claim?locale=${locale}`, { method: "POST" });
      setStatus({ ...status, order: claimed });
      setState({ isBusy: false });
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : undefined;
      setState({ isBusy: false, error: code && code in t.errors ? t.errors[code as keyof typeof t.errors] : t.errors.generic });
    }
  };

  // Ưu đãi riêng khi Pro dùng thử hết hạn: nhắc 2 ngày trước, rồi 48 giờ giá 79k (API chốt giá khi tạo đơn).
  const expiry = status.expiryOffer && !hasLifetime ? status.expiryOffer : null;
  const expiryPlan = expiry ? plans.find((item) => item.code === expiry.planCode) : undefined;
  // Chưa từng trả tiền: gói 7 ngày có nhãn "Thử trước" và một dòng "thích thì nâng cấp" (19k được trừ khi nâng cấp).
  const week = hasLifetime ? null : weekHighlight(plans, status.neverPaid, locale);
  const badgeOf = (code: string) => interviewBadge(code, status.interviewSoon, locale) ?? (week?.code === code ? week.badge : null);
  // Đã thấy QR mà rời trang (bấm link khác, chuột ra mép trên): hỏi một chạm vì sao chưa trả.
  const isSurveyActive = isShown && !isExpired && order.status === "PENDING" && Boolean(order.qrPayload);
  // Gợi ý gói rẻ hơn: chỉ tính sau khi hộp hỏi đã đóng (bấm, nên chèn khối không tính là xê dịch bố cục) và đã có giờ máy.
  const fallbackFor = () => (isSurveyActive && now !== null ? cheaperFallback({ order, plans, entitlement: status.entitlement, lifetime: ownsLifetime, bypass: status.bypass, quote: voucher.quote, now }) : null);
  const fallback = isFallbackOpen ? fallbackFor() : null;
  // Đóng hộp hỏi (trả lời hay bỏ qua): có gói rẻ hơn thì hiện, báo checkout_fallback_shown; chọn "Đắt" thì ở lại trang để thấy.
  const onSurveyClosed = (reason: ExitReason | null) => {
    const offer = reason === "payment_error" ? null : fallbackFor();
    if (!offer) return false;
    setFallbackOpen(true);
    reportFunnel("checkout_fallback_shown", planDetail(offer.primary.code));
    return reason === "expensive";
  };
  const pickFallback = (code: string) => {
    reportFunnel("checkout_fallback_clicked", planDetail(code));
    setFallbackOpen(false);
    setViewTier(null);
    setSelected(code);
    reportFunnel("checkout_plan_selected", planDetail(code));
    void createOrder(code, voucherForPlan(voucher.quote, code));
  };
  // Đến từ nút mua khoá học (25/12/2026): mã QR lên đầu, các gói Pro vẫn còn, nằm dưới. Trước đó QR nằm dưới cả dàn gói, sâu hơn
  // một màn. Đọc theo URL chứ không theo gói đang chọn, để bấm đổi gói thì hai khối không đổi chỗ.
  const isCourseFirst = course !== null && course !== undefined && requested === course.code;
  const planBlock = (
    <div className={cn("p-5 sm:p-6", isCourseFirst && "border-t border-border")}>
      <h2 id="pro-plans" className="text-item text-foreground">
        {isCourseFirst ? courseText.otherPlans : t.stepPlan}
      </h2>
      <ProofLine locale={locale} proof={status.proof} className="mt-1" />
      {steer && steerText && (steer.mode === "primary" ? (
        <MaxSteerCard
          text={steerText}
          keep={keepLine(locale, steer.upgrade.plan.keep)}
          isActive={plan === steer.upgrade.plan.code}
          disabled={state.isBusy || isClaimed}
          onTake={takeSteer}
        />
      ) : (
        <div className="mt-3 flex flex-col gap-3 border border-border bg-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-ui font-medium text-foreground tabular-nums wrap-anywhere">{steerText.compact}</p>
            <p className="mt-0.5 text-meta text-muted-foreground">{steerText.why}</p>
          </div>
          <Button size="sm" variant="outline" className="shrink-0 self-start sm:self-auto" disabled={state.isBusy || isClaimed} onClick={takeSteer}>
            {steerText.switchAction}
          </Button>
        </div>
      ))}
      {tiers.length === 1 && hasLifetime ? (
        <p className="mt-3 border border-border bg-muted px-4 py-3 text-ui text-muted-foreground">{t.lifetimeOwnedBody}</p>
      ) : tiers.length === 1 ? (
        <div role="radiogroup" aria-labelledby="pro-plans" className={cn("mt-3 grid gap-2 sm:grid-cols-2", plans.length > 2 && "lg:grid-cols-3")}>
          {plans.map((item) => (
            <PlanOption key={item.code} locale={locale} plan={item} quote={voucher.quote} isActive={item.code === plan} disabled={isClaimed} onPick={pick} badge={badgeOf(item.code)} extra={extraLines(item)} isOwned={ownedTier(item)?.state === "owned"} />
          ))}
          {combo && <ComboOption locale={locale} combo={combo} deal={comboDeal(combo, plans, voucher.quote)} isActive={combo.code === plan} disabled={isClaimed} onPick={pick} />}
        </div>
      ) : (
        // Có Max (09/12/2026, làm lại sau khi chủ dự án thấy hai cột lệch nhau): một công tắc tầng, dưới là một lưới gói
        // cùng kiểu thẻ. Max không bán thì không có công tắc, trang y như chỉ có Pro.
        <>
          <div role="tablist" aria-label={m.tiers} className="mt-3 grid grid-cols-2 border border-border bg-muted p-1 sm:inline-grid">
            {tiers.map((tier) => (
              <button
                key={tier}
                type="button"
                role="tab"
                id={`tier-${tier}`}
                aria-selected={tier === activeTier}
                aria-controls="tier-panel"
                disabled={isClaimed || state.isBusy}
                onClick={() => switchTier(tier)}
                className={cn(
                  "h-9 cursor-pointer rounded-md px-4 text-ui whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
                  tier === activeTier ? "bg-card font-semibold text-foreground ring-1 ring-border-strong" : "font-medium text-muted-foreground hover:text-foreground disabled:opacity-60",
                )}
              >
                {tier === "MAX" ? m.tab : m.pro}
              </button>
            ))}
          </div>
          <div id="tier-panel" role="tabpanel" aria-labelledby={`tier-${activeTier}`}>
            {isSteerPrimary && activeTier === "PRO" && steerText ? (
              <p className="mt-3 text-ui font-medium text-foreground">{steerText.renewal}</p>
            ) : (
              <p className="mt-3 text-ui text-muted-foreground">{activeTier === "MAX" ? m.tagline : m.proTagline}</p>
            )}
            {activeTier === "PRO" && hasLifetime ? (
              <p className="mt-3 border border-border bg-muted px-4 py-3 text-ui text-muted-foreground">{m.lifetimeProOnly}</p>
            ) : (
              <div role="radiogroup" aria-labelledby="pro-plans" className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {plansOfTier(plans, activeTier).map((item) => (
                  <PlanOption key={item.code} locale={locale} plan={item} quote={voucher.quote} isActive={item.code === plan} disabled={isClaimed} onPick={pick} badge={badgeOf(item.code)} extra={extraLines(item)} isOwned={ownedTier(item)?.state === "owned"} />
                ))}
                {combo && activeTier === "PRO" && <ComboOption locale={locale} combo={combo} deal={comboDeal(combo, plans, voucher.quote)} isActive={combo.code === plan} disabled={isClaimed} onPick={pick} />}
              </div>
            )}
            <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-meta text-muted-foreground">
              {activeTier === "MAX" && <span>{m.noRefund}</span>}
              <Link href={`${localePath(locale, "/pro/")}#compare-title`} className="font-semibold text-primary underline-offset-4 hover:underline">
                {m.compare}
              </Link>
            </p>
          </div>
        </>
      )}
      {course && (
        <div role="radiogroup" aria-label={courseText.group} className="mt-2 grid">
          <CourseOption locale={locale} course={course} isActive={course.code === plan} disabled={isClaimed} onPick={pick} />
        </div>
      )}
      {week && activeTier === "PRO" && <p className="mt-2 text-meta text-muted-foreground">{week.line}</p>}
      {isClaimed ? (
        <p className="mt-2 text-meta text-muted-foreground">{t.planLocked}</p>
      ) : plan === course?.code ? null : isVoucherOpen ? (
        <VoucherForm
          text={v}
          value={voucherInput}
          quote={voucher.quote}
          elsewhere={codeNote}
          error={voucher.error}
          isChecking={voucher.isChecking}
          onChange={setVoucherInput}
          onApply={() => void checkVoucher(voucherInput)}
          onRemove={() => {
            setVoucher({});
            setVoucherInput("");
          }}
        />
      ) : (
        <button type="button" onClick={() => setVoucherOpen(true)} className="mt-3 cursor-pointer text-ui font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:underline">
          {t.haveVoucher}
        </button>
      )}
    </div>
  );
  // Chưa có đơn của gói này (vừa chọn, gia hạn, mời Max, quản trị, tạo đơn lỗi): gói đang chọn, giá, hạn mới, rồi nút thanh
  // toán. Lỗi hiện ngay trên nút và nút thành "Thử lại".
  const payRow = pickedPlan && (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-3 text-ui font-medium text-foreground">
          {pickedPlan.name}
          {pickedPlan.code === combo?.code || pickedPlan.course ? <span className="font-bold tabular-nums">{formatVnd(pickedPlan.priceVnd)}</span> : <PriceTag locale={locale} plan={pickedPlan} quote={voucher.quote} />}
        </p>
        <p className="mt-0.5 max-w-prose text-meta text-muted-foreground tabular-nums">{pickedEnd}</p>
        {state.error && (
          <p role="alert" className="mt-1 text-ui text-destructive">
            {state.error}
          </p>
        )}
      </div>
      <Button size="lg" className="shrink-0" disabled={state.isBusy || isVoucherPending} onClick={() => void pay(pickedPlan.code)}>
        {state.isBusy ? t.creating : state.error ? o.retry : o.createQr}
      </Button>
    </div>
  );
  // Đang chọn gói: hàng thanh toán bám mép dưới màn hình suốt danh sách gói, không phải cuộn đi tìm nút.
  const isPicking = view === "ready" && !isCourseFirst && !!pickedPlan;
  const pickingBlock = (
    <>
      {unlocks && showsUnlocks && pickedPlan && (
        <div className="border-t border-border px-5 pb-5 sm:px-6">
          <UnlockNote locale={locale} tier={tierOf(pickedPlan)} counts={unlocks} />
        </div>
      )}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t border-border bg-card px-5 py-3 sm:px-6 lg:bottom-0">{payRow}</div>
    </>
  );
  const payBlock = (
    <>
      <div className={cn("p-5 sm:p-6", !isCourseFirst && "border-t border-border")} aria-labelledby="pro-pay">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="pro-pay" className="scroll-mt-24 text-item text-foreground">
            {isCourseFirst ? courseText.payTitle : t.stepPay}
          </h2>
          {isShown && order.status === "PENDING" && countdown !== null && !isExpired && (
            <p className="text-meta text-muted-foreground tabular-nums" aria-label={t.validForLabel(formatCountdown(countdown))}>
              {t.validFor} <span className="font-semibold text-foreground">{formatCountdown(countdown)}</span>
            </p>
          )}
        </div>
        {unlocks && showsUnlocks && pickedPlan && <UnlockNote locale={locale} tier={tierOf(pickedPlan)} counts={unlocks} />}
        {isShown && view === "qr" ? (
          <>
            <div className="mt-4 grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
              <div className="flex flex-col items-center gap-2">
                {order.qrPayload && <QrCode payload={order.qrPayload} label={t.qrAlt(formatVnd(order.amountVnd), order.memo ?? order.code)} size={216} />}
                <p className="text-meta text-muted-foreground max-sm:hidden pointer-coarse:hidden">{t.scanHint}</p>
                {order.qrPayload && (
                  <div className="flex flex-col items-center gap-2 sm:hidden pointer-coarse:flex">
                    <Button variant="outline" onClick={() => void saveQr()}>
                      <Download aria-hidden />
                      {o.saveQr}
                    </Button>
                    {qrSaveFailed && <p role="alert" className="text-meta text-destructive">{o.saveQrFailed}</p>}
                    <div className="w-full max-w-64">
                      <p className="text-meta font-semibold text-foreground">{o.mobileStepsTitle}</p>
                      <ol className="mt-1 grid gap-0.5 text-meta text-muted-foreground">
                        {o.mobileSteps.map((step, index) => (
                          <li key={step} className="flex gap-2">
                            <span className="font-semibold text-foreground tabular-nums">{index + 1}.</span>
                            {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-ui text-muted-foreground">
                  {order.planName ?? order.plan}
                </p>
                {!isCourse && paidThisWeekLine(status.paidThisWeek, locale) && <p className="mt-0.5 text-meta text-muted-foreground">{paidThisWeekLine(status.paidThisWeek, locale)}</p>}
                {isCourse && <p className="mt-0.5 text-meta font-medium text-foreground">{courseText.kept}</p>}
                {maxEndAfter && (
                  <p className="mt-0.5 text-meta font-medium text-foreground">
                    {m.maxUntilAfter(formatProLastDay(locale, maxEndAfter))} {keepLine(locale, orderPlan?.keep)}
                  </p>
                )}
                {oldCreditLine(locale, order) && <p className="mt-0.5 text-meta text-muted-foreground tabular-nums">{oldCreditLine(locale, order)}</p>}
                {order.weekCredit && weekCreditLine(order.creditVnd, locale) && <p className="mt-0.5 text-meta font-medium text-primary">{weekCreditLine(order.creditVnd, locale)}</p>}
                {afterPurchase && (
                  <p className="mt-0.5 text-meta font-medium text-foreground">
                    {entitlementEnd && Date.parse(entitlementEnd) > (now ?? 0) ? o.extend(formatProLastDay(locale, entitlementEnd), formatProLastDay(locale, afterPurchase)) : o.firstUntil(formatProLastDay(locale, afterPurchase))}
                  </p>
                )}
                <div className="mt-1">
                  <CopyField label={t.amount} value={formatVnd(order.amountVnd)} copyValue={String(order.amountVnd)} copyLabel={t.copy} copiedLabel={t.copied} onCopy={() => copied("amount")} />
                  <OrderNoteLine note={orderNote(order, voucher.quote?.code)} text={v} />
                  <CopyField label={t.memo} value={order.memo ?? order.code} copyLabel={t.copy} copiedLabel={t.copied} hint={t.memoHint} emphasize onCopy={() => copied("memo")} />
                  {order.accountName && <CopyField label={t.accountName} value={order.accountName} copyLabel={t.copy} copiedLabel={t.copied} onCopy={() => copied("account")} />}
                </div>
                <PaymentFacts locale={locale} autoConfirm={Boolean(status.autoConfirm)} email={profile.links.email} text={isCourse ? courseText.facts : undefined} />
              </div>
            </div>
            {fallback && <CheaperPlanNote locale={locale} fallback={fallback} disabled={state.isBusy} onPick={pickFallback} />}
          </>
        ) : isShown ? (
          <div role="status" className="mt-4 flex flex-wrap items-center gap-3 border border-border bg-muted px-4 py-3">
            <p className="text-ui text-foreground">{t.expired}</p>
            <Button size="sm" disabled={state.isBusy} onClick={() => void createOrder(order.plan, voucherForPlan(voucher.quote, order.plan))}>
              {t.renew}
            </Button>
          </div>
        ) : view === "loading" ? (
          <div className={cn("mt-4 grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)]", isCourseFirst && "min-h-dvh content-start sm:min-h-116")} aria-busy="true">
            <div className="size-[216px] animate-pulse bg-muted max-sm:mx-auto" />
            <p className="text-ui text-muted-foreground">{t.creating}</p>
          </div>
        ) : pickedPlan ? (
          <div className="mt-4">{payRow}</div>
        ) : (
          <p className="mt-4 text-ui text-muted-foreground">{t.errors.invalid_input}</p>
        )}
      </div>

      {isShown && !isExpired && (
        <div className="border-t border-border px-5 py-4 sm:px-6">
          {isClaimed ? (
            <p role="status" className="flex items-start gap-2 text-ui text-foreground">
              {status.autoConfirm && <span className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none" aria-hidden="true" />}
              <span>{status.autoConfirm ? t.claimedAuto : t.claimed}</span>
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button disabled={state.isBusy || claimWait !== 0} aria-describedby="pro-claim-note" onClick={() => setAsking(true)}>
                {state.isBusy ? t.claiming : t.claim}
              </Button>
              <p id="pro-claim-note" className="text-meta text-muted-foreground tabular-nums">{claimWait ? t.claimWait(waitSeconds(claimWait)) : status.autoConfirm ? t.autoNote : t.manualNote}</p>
              <ClaimDialog
                open={isAsking}
                amount={formatVnd(order.amountVnd)}
                memo={order.memo ?? order.code}
                text={t}
                onClose={() => setAsking(false)}
                onConfirm={() => {
                  setAsking(false);
                  void claim();
                }}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
  return (
    <div className="grid gap-6">
      <ExitSurvey locale={locale} isActive={isSurveyActive} onClosed={onSurveyClosed} />
      {header && <p className="border border-border bg-muted px-4 py-3 text-ui text-foreground">{header}</p>}
      {expiry && (
        <ExpiryOfferNote
          locale={locale}
          note={{ ...expiry, months: expiryPlan?.months ?? 3 }}
          action={
            expiry.stage === "OFFER" && expiryPlan && status.paymentsEnabled && !isClaimed && plan !== expiry.planCode ? (
              <Button size="sm" disabled={state.isBusy} onClick={() => pick(expiry.planCode)}>
                {expiryStrings(locale).pick(expiryCopy(locale, { ...expiry, months: expiryPlan.months }).plan)}
              </Button>
            ) : null
          }
        />
      )}
      {hasLifetime && !hasOpenOrder && maxPlans.length === 0 && !course ? (
        <section role="status" className="border border-primary bg-primary/5 p-5">
          <h2 className="text-item text-foreground">{t.lifetimeOwned}</h2>
          <p className="mt-1 text-ui text-muted-foreground">{t.lifetimeOwnedBody}</p>
        </section>
      ) : !status.paymentsEnabled && !hasOpenOrder ? (
        <section className="border border-border bg-card p-5">
          <h2 className="text-item text-foreground">{t.closed}</h2>
          <p className="mt-1 text-ui text-muted-foreground">{t.closedBody}</p>
        </section>
      ) : (
        <section aria-labelledby="pro-plans" className="overflow-clip rounded-2xl border border-border bg-card shadow-card">
          {isCourseFirst ? payBlock : planBlock}
          {isCourseFirst ? planBlock : isPicking ? pickingBlock : payBlock}

          <TrustList
            locale={locale}
            email={profile.links.email}
            links={[
              { href: policyPath(locale), label: t.policy },
              { href: localePath(locale, LEGAL_PATHS.purchase), label: legalLabels(locale).purchase },
              { href: localePath(locale, LEGAL_PATHS.terms), label: t.terms },
            ]}
          />
        </section>
      )}
      {state.error && view !== "ready" && (
        <p role="alert" className="text-ui text-destructive">
          {state.error}
        </p>
      )}
      {!status.bypass && !status.entitlement && (
        <details id="pro-request-toggle" className="border-t border-border pt-4" open={status.request?.status === "PENDING" || window.location.hash === "#pro-request" || undefined}>
          <summary className="cursor-pointer text-ui font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:underline">{t.requestToggle}</summary>
          <div className="mt-4">
            <ProRequestForm locale={locale} request={status.request} onChanged={(request) => setStatus({ ...status, request })} />
          </div>
        </details>
      )}
    </div>
  );
}

// Thẻ mời Pro Max (người có Pro trả phí còn > 30 ngày, chưa có đơn): lựa chọn chính, nền ngả màu tầng Max khi gói Max đang
// được chọn; nút tạo luôn đơn Max. Gói Pro để gia hạn nằm ngay dưới.
function MaxSteerCard({ text, keep, isActive, disabled, onTake }: { text: ReturnType<typeof maxSteerCopy>; keep: string | null; isActive: boolean; disabled: boolean; onTake: () => void }) {
  return (
    <div
      style={tierStyle("MAX")}
      className={cn("mt-3 rounded-xl border px-4 py-4", isActive ? "border-transparent bg-[color-mix(in_srgb,var(--tier)_8%,var(--card))] ring-2 ring-[color-mix(in_srgb,var(--tier)_65%,var(--border))] ring-inset" : "border-border bg-card")}
    >
      <h3 className="text-item text-foreground tabular-nums wrap-anywhere">{text.title}</h3>
      <p className="mt-1 text-ui text-muted-foreground">{text.why}</p>
      {keep && <p className="mt-1 text-meta text-muted-foreground tabular-nums">{keep}</p>}
      <Button className="mt-3" disabled={disabled} onClick={onTake}>
        {text.action}
      </Button>
    </div>
  );
}

// Gợi ý gói rẻ hơn dưới QR (20/12/2026): một khối phẳng, nút viền (nút chính của trang vẫn là "Tôi đã chuyển khoản"),
// gói 7 ngày là link phụ. Bấm là đổi đơn như chọn gói ở trên.
function CheaperPlanNote({ locale, fallback, disabled, onPick }: { locale: Locale; fallback: Fallback; disabled: boolean; onPick: (code: string) => void }) {
  const text = fallbackCopy(locale, fallback);
  return (
    <div role="status" className="mt-5 flex flex-col gap-3 border border-border bg-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-ui font-medium text-foreground wrap-anywhere">{text.title}</p>
        <p className="mt-0.5 text-meta text-muted-foreground">{text.body}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => onPick(fallback.primary.code)}>
          {text.action}
        </Button>
        {fallback.secondary && (
          <button type="button" disabled={disabled} onClick={() => onPick(fallback.secondary!.code)} className="cursor-pointer text-ui font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:underline disabled:cursor-not-allowed disabled:opacity-60">
            {text.secondary}
          </button>
        )}
      </div>
    </div>
  );
}

// maxLines: vừa trả gói Max thì nói Max tới đâu, rồi Pro chạy tiếp bao lâu (thay cho hạn Pro chung).
function PaidPanel({ locale, expiresAt, maxLines = [] }: { locale: Locale; expiresAt: string | null; maxLines?: string[] }) {
  const t = proStrings(locale).checkout;
  return (
    // Vừa trả xong (SSE order.paid hoặc nhịp 5 giây): thẻ lộ ra, vòng tròn xanh với dấu tích tự vẽ, Otto chúc mừng bên cạnh.
    <section role="status" aria-labelledby="pro-paid" className="reveal border border-success bg-card p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <span className="flex size-10 items-center justify-center rounded-full border-2 border-success text-success" aria-hidden="true">
          <CheckDraw className="size-5" delay={160} />
        </span>
        <span className="reveal shrink-0" style={{ animationDelay: "360ms" }}>
          <Mascot mood="cheer" className="size-14 sm:size-16" />
        </span>
      </div>
      <h2 id="pro-paid" className="mt-3 text-subhead text-foreground">
        {t.paidTitle}
      </h2>
      <p className="mt-1 text-ui text-muted-foreground">{maxLines.length ? maxLines.join(" ") : expiresAt ? t.paidUntil(formatDate(locale, expiresAt)) : t.paid}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild>
          <Link href={localePath(locale, "/interview/")}>{t.paidCta}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={localePath(locale, "/")}>{t.paidHome}</Link>
        </Button>
      </div>
    </section>
  );
}

// elsewhere: câu nói mã trong ô dùng cho gói nào, khi gói đang chọn không dùng nó (không phải lỗi, nên chữ xám).
function VoucherForm({ text, value, quote, elsewhere, error, isChecking, onChange, onApply, onRemove }: { text: ReturnType<typeof proStrings>["checkout"]["voucher"]; value: string; quote?: VoucherQuote; elsewhere: string | null; error?: string; isChecking?: boolean; onChange: (value: string) => void; onApply: () => void; onRemove: () => void }) {
  return (
    <form
      className="mt-4 flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onApply();
      }}
    >
      <label htmlFor="pro-voucher" className="text-ui font-medium text-foreground">
        {text.label}
      </label>
      <div className="flex max-w-md gap-2">
        <Input id="pro-voucher" value={value} placeholder={text.placeholder} autoComplete="off" spellCheck={false} maxLength={16} aria-invalid={Boolean(error)} aria-describedby="pro-voucher-status" onChange={(event) => onChange(event.target.value.toUpperCase())} className="h-11 bg-background font-mono tracking-wide uppercase md:h-10" />
        {quote ? (
          <Button type="button" variant="outline" className="h-11 md:h-10" onClick={onRemove}>
            {text.remove}
          </Button>
        ) : (
          <>
            <Button type="submit" variant="outline" className="h-11 md:h-10" disabled={isChecking || !value.trim()}>
              {isChecking ? text.checking : text.apply}
            </Button>
            {error && (
              <Button type="button" variant="ghost" className="h-11 md:h-10" onClick={onRemove}>
                {text.remove}
              </Button>
            )}
          </>
        )}
      </div>
      <p id="pro-voucher-status" role={error ? "alert" : "status"} className={cn("text-meta", error ? "text-destructive" : elsewhere ? "text-muted-foreground" : "text-success")}>
        {error ?? elsewhere ?? (quote ? text.valid(quote.code) : "")}
      </p>
    </form>
  );
}

function OrderNoteLine({ note, text }: { note: ReturnType<typeof orderNote>; text: ReturnType<typeof proStrings>["checkout"]["voucher"] }) {
  if (!note) return null;
  const message = note.kind === "voucher" ? text.applied(note.code, note.percent) : note.kind === "promoBetter" ? text.promoBetter(note.code) : note.kind === "lifetime" ? text.lifetimeApplied(note.percent) : text.promo;
  return <p className="mt-1 text-meta font-medium text-primary">{message}</p>;
}

// Một gói trong ô chọn: tên, giá (kèm ưu đãi / mã), giá mỗi tháng; extra là dòng riêng của gói Max (Pro được giữ).
// badge: nhãn "Hợp cho buổi phỏng vấn sắp tới" (gói 7 ngày, lộ trình ôn có buổi phỏng vấn trong 10 ngày); chỉ để thấy.
// Đang chọn: nền ngả màu + viền trong 2px; chưa chọn: viền tóc, rê lên viền ngả màu. Pro theo xanh của nút, Max theo chàm của tầng.
const tierStyle = (tier: PlanTier) => ({ "--tier": tier === "MAX" ? "var(--kind-project)" : "var(--primary)" }) as CSSProperties;
const optionClass = (isActive: boolean) =>
  cn(
    "flex cursor-pointer flex-col justify-start rounded-xl border px-4 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
    isActive ? "border-transparent bg-[color-mix(in_srgb,var(--tier)_8%,var(--card))] ring-2 ring-[color-mix(in_srgb,var(--tier)_65%,var(--border))] ring-inset" : "border-border bg-card hover:border-[color-mix(in_srgb,var(--tier)_45%,var(--border))] disabled:opacity-60",
  );

function PlanOption({ locale, plan, quote, isActive, disabled, onPick, extra = [], badge, isOwned = false }: { locale: Locale; plan: ProPlan; quote?: VoucherQuote; isActive: boolean; disabled: boolean; onPick: (code: string) => void; extra?: string[]; badge?: string | null; isOwned?: boolean }) {
  const note = planNote(plan, planPrice(plan, quote).price, locale);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isActive}
      disabled={disabled}
      onClick={() => onPick(plan.code)}
      style={tierStyle(tierOf(plan))}
      className={cn(optionClass(isActive), isOwned && !isActive && "bg-muted")}
    >
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-ui font-semibold text-foreground">
        {plan.name}
        {note.popular && <PopularBadge locale={locale} />}
        {badge && <span className="text-meta font-semibold whitespace-nowrap text-(--tier)">{badge}</span>}
      </span>
      <PriceTag locale={locale} plan={plan} quote={quote} className="mt-0.5 block text-ui" />
      <PlanNoteLines lines={note.lines} />
      <PlanChangeNote plan={plan} locale={locale} isStatic={timedPromoUntil(plan) !== null} className="mt-0.5 block text-meta text-muted-foreground tabular-nums" />
      {extra.map((line) => (
        <span key={line} className="mt-1 block text-meta font-medium text-foreground tabular-nums">
          {line}
        </span>
      ))}
    </button>
  );
}

// Combo Pro 3 tháng + trọn bộ 6 sổ tay (11/12/2026): thẻ chọn trải hết hàng dưới các gói Pro, giá cố định (không mã, không
// ưu đãi), so với mua rời PRO_3M + NB_ALL theo giá đang bán (combo.ts): rẻ hơn thì ghi số tiết kiệm, đắt hơn thì nói mua rời rẻ hơn.
export function ComboOption({ locale, combo, deal, isActive, disabled, onPick }: { locale: Locale; combo: ProCombo; deal: ComboDeal | null; isActive: boolean; disabled: boolean; onPick: (code: string) => void }) {
  const text = proStrings(locale).checkout.combo;
  const isCheaper = deal !== null && deal.savingVnd > 0;
  const apart = apartLine(deal, locale);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isActive}
      disabled={disabled}
      onClick={() => onPick(combo.code)}
      style={tierStyle("PRO")}
      className={cn("col-span-full", optionClass(isActive))}
    >
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-ui font-semibold text-foreground">
        {combo.name}
        {isCheaper && <span className="text-meta font-semibold text-success">{text.saving(formatThousands(deal.savingVnd))}</span>}
      </span>
      <span className="mt-0.5 block text-ui">
        <span className="font-bold text-foreground tabular-nums">{formatVnd(combo.priceVnd)}</span>
        {isCheaper && <s className="ml-2 text-muted-foreground tabular-nums" aria-label={text.separate(formatVnd(deal.separateVnd))}>{formatVnd(deal.separateVnd)}</s>}
      </span>
      {apart && <span className="mt-0.5 block text-meta font-medium text-foreground tabular-nums">{apart}</span>}
      <span className="mt-1 block text-meta text-muted-foreground">{text.includes}</span>
      <span className="block text-meta text-muted-foreground">{text.noVoucher}</span>
    </button>
  );
}

// Khoá học (23/12/2026): một hàng riêng dưới các gói, viền xanh thương hiệu, giá cố định. Giá thường chỉ hiện khi đang bán giá sớm.
function CourseOption({ locale, course, isActive, disabled, onPick }: { locale: Locale; course: CourseOffer; isActive: boolean; disabled: boolean; onPick: (code: string) => void }) {
  const text = courseCopy(locale);
  const regular = regularLine(course, locale);
  return (
    <button type="button" role="radio" aria-checked={isActive} disabled={disabled} onClick={() => onPick(course.code)} style={{ "--tier": "var(--primary)" } as CSSProperties} className={optionClass(isActive)}>
      <span className="text-ui font-semibold text-foreground wrap-anywhere">{course.name}</span>
      <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-ui tabular-nums">
        <span className="font-bold text-foreground">{formatVnd(course.priceVnd)}</span>
        {regular && <span className="text-meta text-muted-foreground">{regular}</span>}
      </span>
      <span className="mt-1 block text-meta text-muted-foreground">{text.includes}</span>
      <span className="block text-meta text-muted-foreground">{text.noVoucher}</span>
    </button>
  );
}

function CoursePaidPanel({ locale, slug }: { locale: Locale; slug: string }) {
  const text = courseCopy(locale);
  return (
    <section role="status" aria-labelledby="course-paid" className="reveal border border-success bg-card p-6 sm:p-8">
      <span className="flex size-10 items-center justify-center rounded-full border-2 border-success text-success" aria-hidden="true">
        <CheckDraw className="size-5" delay={160} />
      </span>
      <h2 id="course-paid" className="mt-3 text-subhead text-foreground">
        {text.paidTitle}
      </h2>
      <p className="mt-1 text-ui text-muted-foreground">{text.paidBody}</p>
      <Button asChild className="mt-5">
        <Link href={localePath(locale, `/courses/${slug}/`)}>{text.paidCta}</Link>
      </Button>
    </section>
  );
}

// Cuối khung thanh toán: câu hỏi thường gặp, rồi chính sách gói và điều khoản (chính sách đã nói hoàn tiền xét từng trường hợp).
function TrustList({ locale, email, links }: { locale: Locale; email: string; links: { href: string; label: string }[] }) {
  return (
    <div className="border-t border-border bg-muted/40 px-5 py-4 sm:px-6">
      <CheckoutFaq locale={locale} email={email} />
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
            {link.label}
          </Link>
        ))}
      </p>
    </div>
  );
}
