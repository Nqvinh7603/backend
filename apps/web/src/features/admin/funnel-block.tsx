"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { vietnamDate } from "@/features/pro/protected-answer";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { activationLines, communityLine, exitReasonLines, funnelLines, jdLines, levelTestLines, mentorLines, nightShiftLines, quickTestLines, shareLines, type ExitReasonKey, type ExitReasonLine, type ActivationEvent, type ActivationLine, type CommunityLine, type FunnelLine, type FunnelReport, type FunnelStep, type LevelTestLine, type JdLine, type JdStep, type LevelTestStep, type MentorLine, type MentorStep, type NightShiftLine, type NightShiftStep, type QuickTestLine, type QuickTestStep, type ShareLine, type ShareStep } from "./funnel";
import { LoadError } from "./list-states";
import { pageHref } from "./sections";
import { useResource } from "./use-resource";

const TEXT = {
  vi: {
    title: "Phễu chuyển đổi",
    hint: "Số người mỗi bước (thành viên hoặc khách), không tính chủ site và quản trị. % so với bước ngay trên.",
    step: "Bước",
    trend: "30 ngày qua",
    days7: "7 ngày",
    days30: "30 ngày",
    steps: {
      signup: "Đăng ký",
      onboarding_step: "Làm bước “Bắt đầu”",
      pro_trial_used: "Dùng thử Pro",
      upsell_shown: "Thấy bảng mời Pro",
      checkout_opened: "Mở trang thanh toán",
      order_created: "Tạo đơn",
      checkout_qr_shown: "Thấy mã QR",
      checkout_copied: "Chép số tiền / nội dung",
      order_claimed: "Báo đã chuyển khoản",
      order_confirmed: "Đơn được xác nhận",
    } satisfies Record<FunnelStep, string>,
    details: { done: "xong", skipped: "bỏ qua", remembered: "nhớ", again: "chưa", day1: "ngày 1", day3: "ngày 3", offer_card: "thẻ ưu đãi", answer: "câu hỏi", code: "code", simulation: "mô phỏng", answers: "câu", mock: "phỏng vấn thử", question: "câu hỏi", question_guest: "khách", runner: "chạy code", review: "ôn lại", sql: "SQL", promo: "ưu đãi", upsell: "từ bảng mời", memo: "nội dung CK", amount: "số tiền", account: "chủ tài khoản", footer: "chân trang", home: "Hôm nay", pro: "trang Pro", fab: "nút nổi", sidebar: "thanh bên", mentor: "trang Mentor", other: "khác", guest: "khách", member: "thành viên", free: "miễn phí", shared_link: "link khoe", junior: "Junior", middle: "Middle", senior: "Senior" } as Record<string, string>,
    community: "Bấm vào Discord",
    levelTest: "Kiểm tra trình độ",
    levelTestOpen: "Bài làm & giải",
    shares: "Thẻ kết quả (/s/)",
    quickTest: "Thử nhanh 8 câu (khách)",
    quickTestSteps: { quick_test_started: "Trả lời câu đầu", quick_test_finished: "Làm xong", quick_test_shared: "Bấm chia sẻ" } satisfies Record<QuickTestStep, string>,
    nightShift: "Ca trực đêm Noel (khách)",
    nightShiftSteps: { night_shift_started: "Quyết PR đầu tiên", night_shift_finished: "Hết ca", night_shift_shared: "Bấm chia sẻ" } satisfies Record<NightShiftStep, string>,
    jd: "Dán JD, ra lịch ôn",
    jdSteps: { jd_read: "Ra lịch", jd_saved: "Bấm lưu lịch", jd_shared: "Chép link" } satisfies Record<JdStep, string>,
    mentor: "Mentor 1:1",
    mentorOpen: "Xem đăng ký",
    mentorSteps: { mentor_viewed: "Mở trang", mentor_sent: "Gửi đăng ký" } satisfies Record<MentorStep, string>,
    exitReasons: "Vì sao rời trang thanh toán (sau khi thấy QR)",
    exitReasonLabels: { expensive: "Đắt", not_now: "Chưa cần ngay", no_trust: "Chưa tin", payment_error: "Lỗi thanh toán", other: "Khác" } satisfies Record<ExitReasonKey, string>,
    shareSteps: { share_created: "Tạo thẻ kết quả", share_viewed: "Lượt mở thẻ" } satisfies Record<ShareStep, string>,
    levelTestSteps: { level_test_started: "Bắt đầu làm bài", level_test_finished: "Nộp bài", level_test_shared: "Chia sẻ kết quả", level_test_signup: "Đăng ký từ link khoe" } satisfies Record<LevelTestStep, string>,
    activation: "Kích hoạt người mới",
    activationHint: "Bước làm quen 60 giây rồi ngày 2; email Ngày 1 / Ngày 3.",
    activationSteps: {
      signup: "Đăng ký",
      welcome_shown: "Mở bước làm quen",
      onboarding_done: "Xong bước làm quen",
      first_card_learned: "Học thẻ đầu tiên",
      returned_day2: "Quay lại ngày 2",
      starter_mail_sent: "Email Ngày 1 / 3 đã gửi",
      starter_mail_clicked: "Bấm link trong email",
    } satisfies Record<ActivationEvent, string>,
    seriesLabel: (step: string, total: number) => `${step}: ${total} trong 30 ngày qua`,
  },
  en: {
    title: "Conversion funnel",
    hint: "People per step (members or guests), owners and admins excluded. % is against the step right above.",
    step: "Step",
    trend: "Last 30 days",
    days7: "7 days",
    days30: "30 days",
    steps: {
      signup: "Signed up",
      onboarding_step: "Did a “Get started” step",
      pro_trial_used: "Used a Pro trial",
      upsell_shown: "Saw the Pro upsell",
      checkout_opened: "Opened checkout",
      order_created: "Created an order",
      checkout_qr_shown: "Saw the QR code",
      checkout_copied: "Copied amount / message",
      order_claimed: "Reported a transfer",
      order_confirmed: "Order confirmed",
    } satisfies Record<FunnelStep, string>,
    details: { done: "done", skipped: "skipped", remembered: "remembered", again: "not yet", day1: "day 1", day3: "day 3", offer_card: "offer card", answer: "question", code: "code", simulation: "simulation", answers: "answers", mock: "mock", question: "question", question_guest: "guest", runner: "runner", review: "review", sql: "SQL", promo: "promo", upsell: "from upsell", memo: "message", amount: "amount", account: "account name", footer: "footer", home: "home", pro: "/pro", fab: "floating button", sidebar: "sidebar", mentor: "mentor page", other: "other", guest: "guest", member: "member", free: "free", shared_link: "shared link", junior: "Junior", middle: "Middle", senior: "Senior" } as Record<string, string>,
    community: "Clicked Discord",
    levelTest: "Level test",
    levelTestOpen: "Attempts & prizes",
    shares: "Result cards (/s/)",
    quickTest: "Quick 8-question check (guests)",
    quickTestSteps: { quick_test_started: "Answered the first question", quick_test_finished: "Finished", quick_test_shared: "Used the share button" } satisfies Record<QuickTestStep, string>,
    nightShift: "Christmas Eve on call (guests)",
    nightShiftSteps: { night_shift_started: "Decided the first PR", night_shift_finished: "Finished the shift", night_shift_shared: "Used the share button" } satisfies Record<NightShiftStep, string>,
    jd: "Paste a job ad, get a plan",
    jdSteps: { jd_read: "Got a plan", jd_saved: "Clicked save", jd_shared: "Copied the link" } satisfies Record<JdStep, string>,
    mentor: "Mentor 1:1",
    mentorOpen: "See requests",
    mentorSteps: { mentor_viewed: "Opened the page", mentor_sent: "Sent a request" } satisfies Record<MentorStep, string>,
    exitReasons: "Why people left checkout (after seeing the QR)",
    exitReasonLabels: { expensive: "Too expensive", not_now: "Not needed yet", no_trust: "Not sure I trust it", payment_error: "Payment problem", other: "Something else" } satisfies Record<ExitReasonKey, string>,
    shareSteps: { share_created: "Created a result card", share_viewed: "Card opened" } satisfies Record<ShareStep, string>,
    levelTestSteps: { level_test_started: "Started the test", level_test_finished: "Finished", level_test_shared: "Shared the result", level_test_signup: "Signed up from a shared link" } satisfies Record<LevelTestStep, string>,
    activation: "New-member activation",
    activationHint: "The 60-second onboarding, then day 2; the Day-1 / Day-3 emails.",
    activationSteps: {
      signup: "Signed up",
      welcome_shown: "Opened onboarding",
      onboarding_done: "Finished onboarding",
      first_card_learned: "Learned the first card",
      returned_day2: "Came back on day 2",
      starter_mail_sent: "Day-1 / Day-3 email sent",
      starter_mail_clicked: "Clicked a link in it",
    } satisfies Record<ActivationEvent, string>,
    seriesLabel: (step: string, total: number) => `${step}: ${total} over the last 30 days`,
  },
};

// Thẻ "Phễu chuyển đổi" ở Tổng quan: mỗi bước một hàng (tên, đường nhỏ 30 ngày, số 7 ngày và 30 ngày kèm % sang bước kế).
export function FunnelBlock({ locale }: { locale: Locale }) {
  const text = TEXT[locale];
  const funnel = useResource<FunnelReport>("/admin/funnel");
  const number = new Intl.NumberFormat(intlLocale(locale));
  if (funnel.error && !funnel.data) return <LoadError locale={locale} message={funnel.error} onRetry={funnel.reload} />;
  const lines = funnel.data ? funnelLines(funnel.data, vietnamDate()) : null;
  const community = funnel.data ? communityLine(funnel.data, vietnamDate()) : null;
  const levelTest = funnel.data ? levelTestLines(funnel.data, vietnamDate()) : null;
  const activation = funnel.data ? activationLines(funnel.data, vietnamDate()) : null;
  const quickTest = funnel.data ? quickTestLines(funnel.data, vietnamDate()) : null;
  const nightShift = funnel.data ? nightShiftLines(funnel.data, vietnamDate()) : null;
  const jd = funnel.data ? jdLines(funnel.data, vietnamDate()) : null;
  const mentor = funnel.data ? mentorLines(funnel.data, vietnamDate()) : null;
  const shares = funnel.data ? shareLines(funnel.data, vietnamDate()) : null;
  const exitReasons = funnel.data ? exitReasonLines(funnel.data) : null;

  return (
    <section aria-labelledby="funnel-title">
      <div className="mb-3">
        <h2 id="funnel-title" className="text-subhead text-foreground">
          {text.title}
        </h2>
        <p className="mt-1 text-meta text-muted-foreground">{text.hint}</p>
      </div>
      <div className="border border-border bg-card">
        <div className="hidden grid-cols-[minmax(0,1fr)_6rem_7rem_7rem] gap-4 border-b border-border px-5 py-2.5 text-caption text-muted-foreground sm:grid">
          <span>{text.step}</span>
          <span>{text.trend}</span>
          <span className="text-right">{text.days7}</span>
          <span className="text-right">{text.days30}</span>
        </div>
        {!lines ? (
          <div aria-busy="true" className="divide-y divide-border">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <ol className="divide-y divide-border">
              {lines.map((line) => (
                <li key={line.event}>
                  <LineRow line={line} label={text.steps[line.event]} text={text} number={number} />
                </li>
              ))}
            </ol>
            {/* Lý do rời trang thanh toán sau khi thấy QR (hỏi một chạm): số người mỗi lý do, 7 và 30 ngày. */}
            {exitReasons && (
              <div className="border-t border-border">
                <p className="px-5 pt-3 text-caption font-semibold text-muted-foreground">{text.exitReasons}</p>
                <ul className="divide-y divide-border">
                  {exitReasons.map((line) => (
                    <li key={line.reason}>
                      <ExitReasonRow line={line} label={text.exitReasonLabels[line.reason]} text={text} number={number} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {/* Không phải bước phễu (không có %): thành viên và khách bấm link mời Discord, theo chỗ bấm. */}
            {community && (
              <div className="border-t border-border">
                <LineRow line={community} label={text.community} text={text} number={number} />
              </div>
            )}
            {/* Bài Kiểm tra trình độ (không phải bước phễu chính): bắt đầu → nộp → chia sẻ / mở báo cáo, % so với bước gốc. */}
            {levelTest && (
              <div className="border-t border-border">
                <p className="flex items-center justify-between px-5 pt-3 text-caption font-semibold text-muted-foreground">
                  {text.levelTest}
                  <Link href={pageHref(locale, "levelTest")} className="text-primary hover:underline">
                    {text.levelTestOpen}
                  </Link>
                </p>
                <ol className="divide-y divide-border">
                  {levelTest.map((line) => (
                    <li key={line.event}>
                      <LineRow line={line} label={text.levelTestSteps[line.event]} text={text} number={number} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {/* Dán JD (khách và thành viên): ra lịch → lưu, → chép link; % so với số lịch đã ra. */}
            {jd && (
              <div className="border-t border-border">
                <p className="px-5 pt-3 text-caption font-semibold text-muted-foreground">{text.jd}</p>
                <ol className="divide-y divide-border">
                  {jd.map((line) => (
                    <li key={line.event}>
                      <LineRow line={line} label={text.jdSteps[line.event]} text={text} number={number} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {/* Mentor 1:1 (khách và thành viên): mở trang → gửi đăng ký. */}
            {mentor && (
              <div className="border-t border-border">
                <p className="flex items-center justify-between px-5 pt-3 text-caption font-semibold text-muted-foreground">
                  {text.mentor}
                  <Link href={pageHref(locale, "feedback", { kind: "MENTOR" })} className="text-primary hover:underline">
                    {text.mentorOpen}
                  </Link>
                </p>
                <ol className="divide-y divide-border">
                  {mentor.map((line) => (
                    <li key={line.event}>
                      <LineRow line={line} label={text.mentorSteps[line.event]} text={text} number={number} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {/* Bài thử nhanh của khách (không cần đăng nhập): bắt đầu → làm xong → chia sẻ. */}
            {quickTest && (
              <div className="border-t border-border">
                <p className="px-5 pt-3 text-caption font-semibold text-muted-foreground">{text.quickTest}</p>
                <ol className="divide-y divide-border">
                  {quickTest.map((line) => (
                    <li key={line.event}>
                      <LineRow line={line} label={text.quickTestSteps[line.event]} text={text} number={number} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {/* Trò chơi Ca trực đêm Noel (khách): quyết PR đầu tiên → hết ca → chia sẻ. */}
            {nightShift && (
              <div className="border-t border-border">
                <p className="px-5 pt-3 text-caption font-semibold text-muted-foreground">{text.nightShift}</p>
                <ol className="divide-y divide-border">
                  {nightShift.map((line) => (
                    <li key={line.event}>
                      <LineRow line={line} label={text.nightShiftSteps[line.event]} text={text} number={number} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {/* Thẻ kết quả /s/: tạo thẻ → lượt mở, % lượt mở so với số người tạo. */}
            {shares && (
              <div className="border-t border-border">
                <p className="px-5 pt-3 text-caption font-semibold text-muted-foreground">{text.shares}</p>
                <ol className="divide-y divide-border">
                  {shares.map((line) => (
                    <li key={line.event}>
                      <LineRow line={line} label={text.shareSteps[line.event]} text={text} number={number} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {/* Kích hoạt người mới: các bước của bước làm quen bắt buộc, ngày 2 và email Ngày 1 / 3 (% so với dòng trên). */}
            {activation && (
              <div className="border-t-2 border-border">
                <div className="px-5 pt-3 pb-1">
                  <h3 className="text-label text-muted-foreground">{text.activation}</h3>
                  <p className="text-meta text-muted-foreground">{text.activationHint}</p>
                </div>
                <ol className="divide-y divide-border">
                  {[...activation.steps, ...activation.mail].map((line) => (
                    <li key={line.event}>
                      <LineRow line={line} label={text.activationSteps[line.event]} text={text} number={number} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function LineRow({ line, label, text, number }: { line: FunnelLine | CommunityLine | ActivationLine | LevelTestLine | JdLine | MentorLine | NightShiftLine | QuickTestLine | ShareLine; label: string; text: (typeof TEXT)["vi"]; number: Intl.NumberFormat }) {
  const rate7 = "rate7" in line ? line.rate7 : null;
  const rate30 = "rate30" in line ? line.rate30 : null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_7rem_7rem]">
      <span className="min-w-0">
        <span className="block truncate text-ui text-foreground">{label}</span>
        {line.details.length > 0 && <span className="mt-0.5 block truncate text-meta text-muted-foreground">{line.details.map((item) => `${text.details[item.detail] ?? item.detail} ${number.format(item.last30)}`).join(" · ")}</span>}
      </span>
      <Sparkline values={line.series} label={text.seriesLabel(label, line.series.reduce((sum, value) => sum + value, 0))} className="max-sm:hidden" />
      <Count value={number.format(line.last7)} rate={rate7} caption={text.days7} />
      <Count value={number.format(line.last30)} rate={rate30} caption={text.days30} className="max-sm:col-start-2" />
    </div>
  );
}

function ExitReasonRow({ line, label, text, number }: { line: ExitReasonLine; label: string; text: (typeof TEXT)["vi"]; number: Intl.NumberFormat }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-2.5 sm:grid-cols-[minmax(0,1fr)_6rem_7rem_7rem]">
      <span className="min-w-0 truncate text-ui text-foreground">{label}</span>
      <span className="max-sm:hidden" />
      <Count value={number.format(line.last7)} rate={null} caption={text.days7} />
      <Count value={number.format(line.last30)} rate={null} caption={text.days30} className="max-sm:col-start-2" />
    </div>
  );
}

function Count({ value, rate, caption, className }: { value: string; rate: number | null; caption: string; className?: string }) {
  return (
    <span className={`flex items-baseline justify-end gap-2 tabular-nums ${className ?? ""}`}>
      <span className="text-meta text-muted-foreground sm:hidden">{caption}</span>
      <span className="text-ui font-semibold text-foreground">{value}</span>
      <span className="w-10 text-right text-meta text-muted-foreground">{rate === null ? "–" : `${rate}%`}</span>
    </span>
  );
}

// Đường nhỏ 30 điểm, không trục: chỉ để thấy xu hướng; số chính xác ở hai cột bên phải.
function Sparkline({ values, label, className }: { values: number[]; label: string; className?: string }) {
  const width = 96;
  const height = 24;
  const max = Math.max(1, ...values);
  const step = width / Math.max(1, values.length - 1);
  const points = values.map((value, index) => `${(index * step).toFixed(1)},${(height - 2 - (value / max) * (height - 4)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label} className={`text-primary ${className ?? ""}`}>
      <line x1="0" y1={height - 2} x2={width} y2={height - 2} className="stroke-border" strokeWidth="1" />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
