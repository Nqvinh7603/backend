"use client";

import { useEffect, useState } from "react";
import { CheckDraw } from "@/components/ui/check-draw";
import { getProgress, onLocalWrite, subscribeProgress } from "@/features/progress/store";
import { hasSyncedProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { rewardOf, type Reward } from "./reward";
import "@/features/notebook/book-colors.css";
import "./rewards.css";

const TEXT = {
  vi: { streak: "ngày liên tiếp", first: "ngày đầu của chuỗi", streakNote: "Mai học một câu nữa để giữ chuỗi.", goal: "Xong mục tiêu hôm nay", goalNote: (cards: number) => `${cards} thẻ. Học thêm hay nghỉ đều được.` },
  en: { streak: "days in a row", first: "day of a new streak", streakNote: "One question tomorrow keeps it going.", goal: "Today's goal is done", goalNote: (cards: number) => `${cards} cards. Keep going or call it a day.` },
};
// Đợi câu trả lời hiện đúng / sai xong rồi mới tới thẻ thưởng.
const DELAY_MS = 450;
const SHOW_MS = 3600;

// Thẻ thưởng (23/12/2026): chuỗi ngày +1 và xong mục tiêu ngày, ở mọi màn có ghi tiến độ. Chỉ cho thành viên đã đồng bộ xong:
// máy mới chưa có số liệu thì chưa biết chuỗi thật dài bao nhiêu. Gộp dữ liệu từ máy khác không bao giờ ra thưởng (chỉ nghe thao tác
// trên máy này). Thẻ không nhận chuột nên không chặn nút nào, tự ẩn sau vài giây.
export function Rewards({ locale }: { locale: Locale }) {
  const [shown, setShown] = useState<{ id: number; reward: Reward } | null>(null);
  useEffect(() => {
    // Kho báo "đã đổi" ngay trước khi báo "máy này vừa ghi", nên lúc đó `before` là kho trước đúng lần ghi ấy.
    let before = getProgress();
    let latest = before;
    let id = 0;
    let timers: number[] = [];
    const stopStore = subscribeProgress(() => {
      before = latest;
      latest = getProgress();
    });
    const stopWrites = onLocalWrite((after) => {
      if (!hasSyncedProgress()) return;
      const reward = rewardOf(before, after, Date.now());
      if (!reward) return;
      for (const timer of timers) window.clearTimeout(timer);
      id += 1;
      const next = { id, reward };
      timers = [window.setTimeout(() => setShown(next), DELAY_MS), window.setTimeout(() => setShown(null), DELAY_MS + SHOW_MS)];
    });
    return () => {
      stopStore();
      stopWrites();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);
  return (
    <div role="status" className="reward-slot">
      {shown && <RewardCard key={shown.id} locale={locale} reward={shown.reward} />}
    </div>
  );
}

function RewardCard({ locale, reward }: { locale: Locale; reward: Reward }) {
  const t = TEXT[locale];
  if (reward.kind === "goal") {
    return (
      <div className="reward" data-nb-book="database">
        <span className="reward-mark">
          <CheckDraw className="size-10" delay={200} />
        </span>
        <p className="reward-text">
          <strong>{t.goal}</strong>
          <span>{t.goalNote(reward.cards)}</span>
        </p>
      </div>
    );
  }
  return (
    <div className="reward" data-nb-book="java-core">
      {/* Số cũ trôi lên, số mới tới từ dưới. Trình đọc màn hình chỉ nghe số mới. */}
      <span className="reward-roll">
        <span className="reward-old" aria-hidden="true">
          {reward.days - 1}
        </span>
        <span className="reward-new">{reward.days}</span>
      </span>
      <p className="reward-text">
        <strong>{reward.days === 1 ? t.first : t.streak}</strong>
        <span>{t.streakNote}</span>
      </p>
      <svg viewBox="0 0 48 56" className="reward-flame" aria-hidden="true">
        <path d="M24 2c3 10 16 16 16 32a16 16 0 0 1-32 0c0-8 5-11 7-18 4 3 6 6 7 10 3-6 4-14 2-24z" fill="var(--nb-light)" />
        <path d="M24 28c2 6 8 8 8 15a8 8 0 0 1-16 0c0-6 6-8 8-15z" fill="var(--nb-cream)" />
      </svg>
    </div>
  );
}
