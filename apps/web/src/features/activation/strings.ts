import type { Locale } from "@/lib/i18n";
import type { StepKey } from "./onboarding";

const strings = {
  vi: {
    title: "Bắt đầu với SteelReed",
    kicker: "Tuần đầu của bạn",
    later: "Mở",
    lead: "Ba việc nhỏ, mỗi việc vài phút, để thấy SteelReed giúp bạn ôn thế nào.",
    progress: (done: number, total: number) => `${done}/${total} bước`,
    chip: "Bắt đầu",
    chipLabel: (done: number, total: number) => `Bắt đầu với SteelReed: xong ${done}/${total} bước`,
    dismiss: "Ẩn danh sách",
    start: "Bắt đầu",
    again: "Xem lại",
    done: "Đã xong",
    steps: {
      answer: { title: "Trả lời 1 câu phỏng vấn", body: "Đọc thẻ chốt 30 giây của một câu miễn phí, rồi bấm “Đánh dấu đã học”." },
      code: { title: "Chạy thử 1 bài code", body: "Bấm “Chạy ví dụ” ở một bài sửa code AI dễ; code chạy thật trên server." },
      simulation: { title: "Xem 1 mô phỏng tới bước cuối", body: "Theo một request đi qua từng thành phần của hệ thống, từng bước một." },
    } satisfies Record<StepKey, { title: string; body: string }>,
    completeTitle: "Xong cả ba bước",
    completeBody: "Hôm nay bạn có 3 lượt mở câu chuyên sâu, 3 lượt chạy bài code Pro và 1 buổi phỏng vấn thử Pro, miễn phí.",
    tryPro: "Thử Pro miễn phí",
    close: "Đóng",
    toastTitle: "Bạn đã xong ba bước đầu tiên",
    toastBody: "Thử luôn 1 buổi phỏng vấn thử Pro hôm nay, không mất phí.",
  },
  en: {
    title: "Get started with SteelReed",
    kicker: "Your first week",
    later: "Open",
    lead: "Three small things, a few minutes each, to see how SteelReed helps you prepare.",
    progress: (done: number, total: number) => `${done}/${total} steps`,
    chip: "Get started",
    chipLabel: (done: number, total: number) => `Get started with SteelReed: ${done} of ${total} steps done`,
    dismiss: "Hide this list",
    start: "Start",
    again: "Open again",
    done: "Done",
    steps: {
      answer: { title: "Answer 1 interview question", body: "Read the 30-second card of a free question, then press “Mark as learned”." },
      code: { title: "Run 1 code exercise", body: "Press “Run examples” on an easy fix-the-AI exercise; the code really runs on the server." },
      simulation: { title: "Watch 1 simulation to the end", body: "Follow a request through each part of the system, one step at a time." },
    } satisfies Record<StepKey, { title: string; body: string }>,
    completeTitle: "All three steps done",
    completeBody: "Today you get 3 in-depth answers, 3 Pro code exercises and 1 Pro mock interview, free.",
    tryPro: "Try Pro for free",
    close: "Close",
    toastTitle: "You finished the first three steps",
    toastBody: "Try a Pro mock interview today, free of charge.",
  },
};

export type ActivationStrings = (typeof strings)["vi"];

export function activationStrings(locale: Locale): ActivationStrings {
  return strings[locale];
}

// Nơi "Thử Pro miễn phí" dẫn tới: Phỏng vấn thử (mỗi ngày 1 buổi dùng thử cho thành viên chưa Pro).
export const TRY_PRO_PATH = "/interview/mock/";
