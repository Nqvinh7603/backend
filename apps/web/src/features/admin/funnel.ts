// Phễu chuyển đổi (GET /api/admin/funnel, quyền users.read): số người (thành viên hoặc khách) mỗi bước trong 7 và 30 ngày
// gần nhất (giờ Việt Nam, không tính chủ site và quản trị), tỉ lệ sang bước kế, và chuỗi theo ngày cho đường nhỏ.
export type FunnelRow = { event: string; detail: string | null; last7: number; last30: number };
export type FunnelDay = { day: string; event: string; subjects: number };
export type FunnelReport = { steps: FunnelRow[]; details: FunnelRow[]; daily: FunnelDay[] };

export const FUNNEL_STEPS = ["signup", "onboarding_step", "pro_trial_used", "upsell_shown", "checkout_opened", "order_created", "checkout_qr_shown", "checkout_copied", "order_claimed", "order_confirmed"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export type FunnelLine = { event: FunnelStep; last7: number; last30: number; rate7: number | null; rate30: number | null; series: number[]; details: { detail: string; last30: number }[] };

// Tỉ lệ so với bước ngay trước (null khi bước trước bằng 0). Phễu không bắt buộc giảm dần (khách cũng thấy bảng mời),
// nên tỉ lệ có thể trên 100%.
export function rate(count: number, previous: number | undefined): number | null {
  if (previous === undefined || previous <= 0) return null;
  return Math.round((count / previous) * 100);
}

// Ngày (YYYY-MM-DD, giờ Việt Nam) của 30 ngày tới hôm nay, cũ trước.
export function lastDays(today: string, count = 30): string[] {
  const end = Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)));
  return Array.from({ length: count }, (_, index) => new Date(end - (count - 1 - index) * 86_400_000).toISOString().slice(0, 10));
}

// Số đếm, chuỗi 30 ngày và chi tiết của một sự kiện (bước phễu hay không).
function counts(report: FunnelReport, event: string, days: string[]) {
  const row = report.steps.find((item) => item.event === event);
  const byDay = new Map(report.daily.filter((item) => item.event === event).map((item) => [item.day, item.subjects]));
  return {
    last7: row?.last7 ?? 0,
    last30: row?.last30 ?? 0,
    series: days.map((day) => byDay.get(day) ?? 0),
    details: report.details
      .filter((item) => item.event === event && item.detail)
      .map((item) => ({ detail: item.detail as string, last30: item.last30 }))
      .sort((a, b) => b.last30 - a.last30),
  };
}

export function funnelLines(report: FunnelReport, today: string): FunnelLine[] {
  const days = lastDays(today);
  return FUNNEL_STEPS.map((event, index) => {
    const line = counts(report, event, days);
    const previous = index > 0 ? report.steps.find((item) => item.event === FUNNEL_STEPS[index - 1]) : undefined;
    return {
      event,
      ...line,
      rate7: index > 0 ? rate(line.last7, previous?.last7 ?? 0) : null,
      rate30: index > 0 ? rate(line.last30, previous?.last30 ?? 0) : null,
    };
  });
}

// "Bấm vào Discord" (community_clicked, 08/12/2026): không phải bước phễu nên không có %, chi tiết là chỗ bấm
// (footer | home | pro | fab | sidebar | mentor | other), thành viên và khách cộng chung.
export type CommunityLine = Omit<FunnelLine, "event" | "rate7" | "rate30"> & { event: "community_clicked" };

export function communityLine(report: FunnelReport, today: string): CommunityLine {
  return { event: "community_clicked", ...counts(report, "community_clicked", lastDays(today)) };
}

// Bài "Kiểm tra trình độ Java backend" (09/12/2026, thành viên): bắt đầu → nộp bài → chia sẻ → tài khoản mới đến từ link
// khoe kết quả (level_test_signup, "Thách bạn làm thử"). % của "nộp bài" so với "bắt đầu", "chia sẻ" so với "nộp bài",
// "đăng ký từ link" so với "chia sẻ". Nguồn leveltest (mọi lượt vào từ ?ref=leveltest) xem ở trang Nguồn.
export const LEVEL_TEST_STEPS = ["level_test_started", "level_test_finished", "level_test_shared", "level_test_signup"] as const;
export type LevelTestStep = (typeof LEVEL_TEST_STEPS)[number];
export type LevelTestLine = Omit<FunnelLine, "event"> & { event: LevelTestStep };

const LEVEL_TEST_BASE: Record<LevelTestStep, LevelTestStep | null> = { level_test_started: null, level_test_finished: "level_test_started", level_test_shared: "level_test_finished", level_test_signup: "level_test_shared" };

export function levelTestLines(report: FunnelReport, today: string): LevelTestLine[] {
  return basedLines(LEVEL_TEST_STEPS, LEVEL_TEST_BASE, report, today);
}

// Dán JD, ra lịch ôn (/jd/, 23/12/2026; khách và thành viên): ra lịch (chi tiết là cấp độ) → bấm lưu, và → chép link. Cả hai % so với
// số lịch đã ra.
export const JD_STEPS = ["jd_read", "jd_saved", "jd_shared"] as const;
export type JdStep = (typeof JD_STEPS)[number];
export type JdLine = Omit<FunnelLine, "event"> & { event: JdStep };

export function jdLines(report: FunnelReport, today: string): JdLine[] {
  return basedLines(JD_STEPS, { jd_read: null, jd_saved: "jd_read", jd_shared: "jd_read" }, report, today);
}

// Mentor 1:1 (/mentor/, 23/12/2026; khách và thành viên): mở trang → gửi đăng ký. Nội dung đăng ký nằm ở Nội dung › Góp ý (loại Mentor 1:1).
export const MENTOR_STEPS = ["mentor_viewed", "mentor_sent"] as const;
export type MentorStep = (typeof MENTOR_STEPS)[number];
export type MentorLine = Omit<FunnelLine, "event"> & { event: MentorStep };

export function mentorLines(report: FunnelReport, today: string): MentorLine[] {
  return basedLines(MENTOR_STEPS, { mentor_viewed: null, mentor_sent: "mentor_viewed" }, report, today);
}

// Mỗi bước kèm % so với bước gốc của nó (base; null: không có).
function basedLines<T extends string>(steps: readonly T[], base: Record<T, T | null>, report: FunnelReport, today: string): (Omit<FunnelLine, "event"> & { event: T })[] {
  const days = lastDays(today);
  return steps.map((event) => {
    const line = counts(report, event, days);
    const from = base[event];
    const previous = from ? report.steps.find((item) => item.event === from) : undefined;
    return { event, ...line, rate7: from ? rate(line.last7, previous?.last7 ?? 0) : null, rate30: from ? rate(line.last30, previous?.last30 ?? 0) : null };
  });
}

// Bài thử nhanh 8 câu của khách (22/12/2026, POST /api/funnel/guest): trả lời câu đầu → làm xong (chi tiết junior | middle) →
// bấm chia sẻ, % so với bước ngay trên. Chỉ đếm người chưa đăng nhập.
export const QUICK_TEST_STEPS = ["quick_test_started", "quick_test_finished", "quick_test_shared"] as const;
export type QuickTestStep = (typeof QUICK_TEST_STEPS)[number];
export type QuickTestLine = Omit<FunnelLine, "event"> & { event: QuickTestStep };

export function quickTestLines(report: FunnelReport, today: string): QuickTestLine[] {
  return stepLines(QUICK_TEST_STEPS, report, today);
}

// Trò chơi Ca trực đêm Noel (24/12/2026), cùng endpoint và cách đếm: quyết PR đầu tiên → hết ca → bấm chia sẻ.
export const NIGHT_SHIFT_STEPS = ["night_shift_started", "night_shift_finished", "night_shift_shared"] as const;
export type NightShiftStep = (typeof NIGHT_SHIFT_STEPS)[number];
export type NightShiftLine = Omit<FunnelLine, "event"> & { event: NightShiftStep };

export function nightShiftLines(report: FunnelReport, today: string): NightShiftLine[] {
  return stepLines(NIGHT_SHIFT_STEPS, report, today);
}

// Mỗi bước kèm % so với bước ngay trên (bước đầu: không có).
function stepLines<T extends string>(steps: readonly T[], report: FunnelReport, today: string): (Omit<FunnelLine, "event"> & { event: T })[] {
  const days = lastDays(today);
  return steps.map((event, index) => {
    const line = counts(report, event, days);
    const previous = index > 0 ? report.steps.find((item) => item.event === steps[index - 1]) : undefined;
    return { event, ...line, rate7: index > 0 ? rate(line.last7, previous?.last7 ?? 0) : null, rate30: index > 0 ? rate(line.last30, previous?.last30 ?? 0) : null };
  });
}

// Thẻ kết quả /s/<mã> (13/12/2026): tạo thẻ (thành viên, detail ai_grade | level_test) → lượt mở thẻ (khách lẫn thành viên,
// mỗi người một lần mỗi loại mỗi ngày). % lượt mở so với số người tạo. Lượt vào kèm ?ref=share xem ở trang Nguồn.
export const SHARE_STEPS = ["share_created", "share_viewed"] as const;
export type ShareStep = (typeof SHARE_STEPS)[number];
export type ShareLine = Omit<FunnelLine, "event"> & { event: ShareStep };

export function shareLines(report: FunnelReport, today: string): ShareLine[] {
  const days = lastDays(today);
  return SHARE_STEPS.map((event, index) => {
    const line = counts(report, event, days);
    const previous = index > 0 ? report.steps.find((item) => item.event === SHARE_STEPS[index - 1]) : undefined;
    return { event, ...line, rate7: index > 0 ? rate(line.last7, previous?.last7 ?? 0) : null, rate30: index > 0 ? rate(line.last30, previous?.last30 ?? 0) : null };
  });
}

// Lý do rời trang thanh toán sau khi thấy QR (13/12/2026, hỏi một chạm, sự kiện checkout_exit_reason, chi tiết là lý do):
// mỗi lý do một dòng, số người 7 và 30 ngày. Lý do chưa ai chọn vẫn có dòng 0 để so được.
export const EXIT_REASONS = ["expensive", "not_now", "no_trust", "payment_error", "other"] as const;
export type ExitReasonKey = (typeof EXIT_REASONS)[number];
export type ExitReasonLine = { reason: ExitReasonKey; last7: number; last30: number };

export function exitReasonLines(report: FunnelReport): ExitReasonLine[] {
  return EXIT_REASONS.map((reason) => {
    const row = report.details.find((item) => item.event === "checkout_exit_reason" && item.detail === reason);
    return { reason, last7: row?.last7 ?? 0, last30: row?.last30 ?? 0 };
  });
}

// Kích hoạt người mới (09/12/2026): mỗi bước của bước làm quen bắt buộc rồi ngày 2, % so với bước ngay trên; hai dòng email
// Ngày 1 / Ngày 3 (đã gửi, đã bấm; % bấm so với gửi; chi tiết day1 | day3).
export const ACTIVATION_STEPS = ["signup", "welcome_shown", "onboarding_done", "first_card_learned", "returned_day2"] as const;
export const STARTER_MAIL_STEPS = ["starter_mail_sent", "starter_mail_clicked"] as const;
export type ActivationEvent = (typeof ACTIVATION_STEPS)[number] | (typeof STARTER_MAIL_STEPS)[number];
export type ActivationLine = Omit<FunnelLine, "event"> & { event: ActivationEvent };

function chain(report: FunnelReport, today: string, steps: readonly ActivationEvent[]): ActivationLine[] {
  const days = lastDays(today);
  return steps.map((event, index) => {
    const line = counts(report, event, days);
    const previous = index > 0 ? report.steps.find((item) => item.event === steps[index - 1]) : undefined;
    return { event, ...line, rate7: index > 0 ? rate(line.last7, previous?.last7 ?? 0) : null, rate30: index > 0 ? rate(line.last30, previous?.last30 ?? 0) : null };
  });
}

export function activationLines(report: FunnelReport, today: string) {
  return { steps: chain(report, today, ACTIVATION_STEPS), mail: chain(report, today, STARTER_MAIL_STEPS) };
}
