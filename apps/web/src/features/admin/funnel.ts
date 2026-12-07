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

export function funnelLines(report: FunnelReport, today: string): FunnelLine[] {
  const days = lastDays(today);
  return FUNNEL_STEPS.map((event, index) => {
    const row = report.steps.find((item) => item.event === event);
    const previous = index > 0 ? report.steps.find((item) => item.event === FUNNEL_STEPS[index - 1]) : undefined;
    const byDay = new Map(report.daily.filter((item) => item.event === event).map((item) => [item.day, item.subjects]));
    return {
      event,
      last7: row?.last7 ?? 0,
      last30: row?.last30 ?? 0,
      rate7: index > 0 ? rate(row?.last7 ?? 0, previous?.last7 ?? 0) : null,
      rate30: index > 0 ? rate(row?.last30 ?? 0, previous?.last30 ?? 0) : null,
      series: days.map((day) => byDay.get(day) ?? 0),
      details: report.details
        .filter((item) => item.event === event && item.detail)
        .map((item) => ({ detail: item.detail as string, last30: item.last30 }))
        .sort((a, b) => b.last30 - a.last30),
    };
  });
}
