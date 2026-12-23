import { DAILY_CARDS } from "@/features/home/today-task";
import type { Store } from "@/features/progress/schema";
import { dayLog, streak } from "@/features/progress/store";

export type Reward = { kind: "streak"; days: number } | { kind: "goal"; cards: number };

const actionsToday = (store: Store, now: number) => {
  const log = dayLog(store, 0, now);
  return log.cards + log.topics + (log.code ?? 0) + (log.interviews ?? 0);
};

// So kho tiến độ ngay trước và ngay sau MỘT thao tác của người học: việc đầu tiên trong ngày thì chuỗi thêm một ngày, thẻ thứ
// DAILY_CARDS thì xong mục tiêu ngày. Mỗi thứ một lần một ngày, vì số đếm trong ngày chỉ tăng.
export function rewardOf(before: Store, after: Store, now: number): Reward | null {
  if (actionsToday(before, now) === 0 && actionsToday(after, now) > 0) return { kind: "streak", days: streak(after, now) };
  if (dayLog(before, 0, now).cards < DAILY_CARDS && dayLog(after, 0, now).cards >= DAILY_CARDS) return { kind: "goal", cards: DAILY_CARDS };
  return null;
}
