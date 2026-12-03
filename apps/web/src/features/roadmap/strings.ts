import type { Locale } from "@/lib/i18n";

// Chữ của trang Lộ trình.
const strings = {
  vi: {
    lead: "Tám chặng từ Java cơ bản tới kỹ năng senior. Học theo thứ tự: chặng sau dựa trên chặng trước.",
    summary: (read: number, total: number) => `Đã đọc ${read}/${total} bài`,
    summaryAt: (number: number, title: string) => `Đang ở chặng ${number}: ${title}`,
    summaryStart: (number: number, title: string) => `Bắt đầu từ chặng ${number}: ${title}`,
    summaryDone: "Đã đọc hết lộ trình",
    start: "Bắt đầu",
    continue: "Học tiếp",
    reviewAll: "Ôn câu hỏi phỏng vấn",
    stage: (number: number) => `Chặng ${number}`,
    count: (read: number, total: number) => `${read}/${total} bài`,
    status: { todo: "", doing: "Đang học", done: "Đã xong" },
    next: "Tiếp theo",
    read: "Đã đọc",
    minutes: (count: number) => `${count} phút`,
    practice: "Luyện phỏng vấn",
    exercises: "Tự tay làm (dự án MiniWallet)",
    exerciseStep: (n: number) => `Bước ${n}`,
  },
  en: {
    lead: "Eight stages from Java basics to senior skills. Go in order: each stage builds on the ones before.",
    summary: (read: number, total: number) => `${read} of ${total} posts read`,
    summaryAt: (number: number, title: string) => `You are on stage ${number}: ${title}`,
    summaryStart: (number: number, title: string) => `Start with stage ${number}: ${title}`,
    summaryDone: "You have read the whole roadmap",
    start: "Start",
    continue: "Continue",
    reviewAll: "Review interview questions",
    stage: (number: number) => `Stage ${number}`,
    count: (read: number, total: number) => `${read}/${total} posts`,
    status: { todo: "", doing: "In progress", done: "Done" },
    next: "Next",
    read: "Read",
    minutes: (count: number) => `${count} min`,
    practice: "Interview practice",
    exercises: "Hands-on (MiniWallet project)",
    exerciseStep: (n: number) => `Step ${n}`,
  },
};

export function roadmapStrings(locale: Locale) {
  return strings[locale];
}
