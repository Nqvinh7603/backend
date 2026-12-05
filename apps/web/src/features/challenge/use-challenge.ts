"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { reportFunnel } from "@/features/activation/funnel";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { useHydrated } from "@/features/progress/use-progress";
import { GUEST_RESULT_KEY, parseGuestResult, shouldClaimGuestResult, type ChallengeStatus, type ChallengeToday, type GuestResult } from "./challenge";

function readGuest(): GuestResult | null {
  try {
    return parseGuestResult(localStorage.getItem(GUEST_RESULT_KEY));
  } catch {
    return null;
  }
}

function writeGuest(value: GuestResult | null) {
  try {
    if (value) localStorage.setItem(GUEST_RESULT_KEY, JSON.stringify(value));
    else localStorage.removeItem(GUEST_RESULT_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: khách chỉ mất kết quả khi tải lại trang.
  }
}

// Thử thách hôm nay cho một bề mặt (thẻ ở Hôm nay, trang /thu-thach/): today (công khai) + status của thành viên.
// undefined = đang tải, null = không có / lỗi. surface: chi tiết của sự kiện phễu challenge_viewed (thành viên; khách
// được proxy đếm khi mở trang). Quay lại tab thì hỏi lại (vừa chạy code ở tab khác).
export function useChallenge(surface: "home" | "page") {
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const userId = user?.id;
  const [today, setToday] = useState<ChallengeToday | null | undefined>(undefined);
  const [status, setStatus] = useState<ChallengeStatus | null | undefined>(undefined);
  // Kết quả khách: đọc localStorage sau khi hydrate (HTML server và trình duyệt khớp nhau); đổi trong trang thì giữ ở state.
  const isHydrated = useHydrated();
  const [guestOverride, setGuest] = useState<GuestResult | null | undefined>(undefined);
  const guest = guestOverride !== undefined ? guestOverride : isHydrated ? readGuest() : null;
  const isClaiming = useRef(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    api<ChallengeToday>("/challenge/today").then(
      (value) => !isCancelled && setToday(value ?? null),
      () => {
        if (isCancelled) return;
        setToday(null);
        setFailed(true);
      },
    );
    return () => {
      isCancelled = true;
    };
  }, [attempt]);

  const loadStatus = useCallback(() => {
    if (userId === undefined) return Promise.resolve();
    return api<ChallengeStatus>("/challenge/me").then(
      (value) => setStatus(value ?? null),
      () => setStatus(null),
    );
  }, [userId]);

  useEffect(() => {
    if (isUserLoading || userId === undefined) return;
    void loadStatus();
    reportFunnel("challenge_viewed", surface);
    const onVisible = () => document.visibilityState === "visible" && void loadStatus();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [isUserLoading, userId, loadStatus, surface]);

  // Khách làm câu hôm nay rồi đăng ký: gửi kết quả đó lên một lần, chuỗi bắt đầu từ hôm nay.
  useEffect(() => {
    if (isClaiming.current || !shouldClaimGuestResult(guest, today ?? null, status ?? null)) return;
    isClaiming.current = true;
    const claimed = guest!;
    writeGuest(null);
    api<ChallengeStatus>("/challenge/quiz", { method: "POST", body: { correct: claimed.correct } })
      .then(setStatus, () => undefined)
      .finally(() => setGuest(null));
  }, [guest, today, status]);

  const answerQuiz = useCallback(
    async (correct: boolean) => {
      if (!today) return;
      if (userId === undefined) {
        const value = { day: today.day, correct };
        writeGuest(value);
        setGuest(value);
        return;
      }
      try {
        setStatus(await api<ChallengeStatus>("/challenge/quiz", { method: "POST", body: { correct } }));
      } catch {
        // Lưu không được (mạng, API cũ): vẫn hiện kết quả ở máy, lần tải sau hỏi lại API.
        setStatus((current) => (current ? { ...current, done: true, correct: current.correct || correct } : current));
      }
    },
    [today, userId],
  );

  return {
    today,
    status: userId === undefined ? null : status,
    guest,
    isMember: userId !== undefined,
    isUserLoading,
    failed,
    retry: () => {
      setFailed(false);
      setToday(undefined);
      setAttempt((value) => value + 1);
    },
    answerQuiz,
  };
}
