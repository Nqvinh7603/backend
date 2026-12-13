"use client";

import { useEffect, useState } from "react";
import { api } from "@/features/api/client";
import type { ChallengeToday } from "@/features/challenge/challenge";

// Thử thách hôm nay (GET /api/challenge/today, công khai, có cache): chỉ hỏi khi bảng hay khung chat mở. Lỗi → null.
export function useTodayChallenge() {
  const [today, setToday] = useState<ChallengeToday | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<ChallengeToday>("/challenge/today")
      .then((value) => !isCancelled && setToday(value ?? null))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, []);
  return today;
}
