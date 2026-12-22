import type { CardSchedule } from "./schema";

export const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

// 0 giờ (giờ Việt Nam, UTC+7 quanh năm) của ngày chứa thời điểm này. Thẻ đến hạn theo ngày chứ không theo giờ: học lúc 22 giờ
// thì từ 0 giờ hôm sau đã ôn được, và thư nhắc tối (API, VnDay.dueBefore) đếm đúng số thẻ mà trang đang hiện.
export function startOfVnDay(time: number) {
  return Math.floor((time + VN_OFFSET_MS) / DAY_MS) * DAY_MS - VN_OFFSET_MS;
}

// Hộp Leitner giống bản cũ: nhớ thì lên một hộp và giãn lịch gấp đôi (1, 2, 4, 8, 16 ngày); quên thì về hộp 1.
export const BOX_DAYS = [1, 2, 4, 8, 16] as const;

export function nextSchedule(previous: CardSchedule | undefined, remembered: boolean, now: number): CardSchedule {
  const box = remembered ? Math.min((previous?.box ?? 0) + 1, BOX_DAYS.length) : 1;
  return { box, due: startOfVnDay(now) + BOX_DAYS[box - 1] * DAY_MS, at: now };
}

export function isDue(schedule: CardSchedule | undefined, now: number) {
  // Hạn đã lưu từ trước còn mang giờ học (ví dụ 22:15): kéo về đầu ngày đó.
  return schedule !== undefined && startOfVnDay(schedule.due) <= now;
}

// Ngày theo giờ máy, dạng YYYY-MM-DD (khoá của `days`, giống bản cũ).
export function dayKey(time: number) {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Hàng đợi một lượt ôn: thẻ đến hạn (hạn sớm trước), rồi thẻ chưa ôn theo thứ tự đưa vào; thẻ chưa tới hạn bỏ qua.
export function buildQueue<T extends { id: string }>(cards: T[], schedules: Record<string, CardSchedule> | undefined, now: number, limit: number): T[] {
  const due: [T, number][] = [];
  const unseen: T[] = [];
  for (const card of cards) {
    const schedule = schedules?.[card.id];
    if (!schedule) unseen.push(card);
    else if (isDue(schedule, now)) due.push([card, schedule.due]);
  }
  return [...due.sort((a, b) => a[1] - b[1]).map(([card]) => card), ...unseen].slice(0, limit);
}
