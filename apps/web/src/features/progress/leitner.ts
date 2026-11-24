import type { CardSchedule } from "./schema";

export const DAY_MS = 24 * 60 * 60 * 1000;
// Hộp Leitner giống bản cũ: nhớ thì lên một hộp và giãn lịch gấp đôi (1, 2, 4, 8, 16 ngày); quên thì về hộp 1.
export const BOX_DAYS = [1, 2, 4, 8, 16] as const;

export function nextSchedule(previous: CardSchedule | undefined, remembered: boolean, now: number): CardSchedule {
  const box = remembered ? Math.min((previous?.box ?? 0) + 1, BOX_DAYS.length) : 1;
  return { box, due: now + BOX_DAYS[box - 1] * DAY_MS, at: now };
}

export function isDue(schedule: CardSchedule | undefined, now: number) {
  return schedule !== undefined && schedule.due <= now;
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
    else if (schedule.due <= now) due.push([card, schedule.due]);
  }
  return [...due.sort((a, b) => a[1] - b[1]).map(([card]) => card), ...unseen].slice(0, limit);
}
