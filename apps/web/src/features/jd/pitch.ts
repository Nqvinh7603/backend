import type { Locale } from "@/lib/i18n";

// Đường dẫn và lời mời sang trang Dán JD, để riêng khỏi strings.ts và share-link.ts: trang chủ, Phỏng vấn, Lộ trình ôn chỉ cần từng
// này, không phải tải cả từ điển kỹ năng.
export const JD_PATH = "/jd/";

const PITCH = {
  vi: {
    title: "Ôn theo tin tuyển dụng",
    lead: "Dán nội dung tin tuyển dụng (JD) vị trí Java để có danh sách câu nên ôn cho từng ngày tới buổi phỏng vấn. Không cần tài khoản.",
    heroButton: "Ôn theo tin tuyển dụng",
    row: "Dán nội dung tin tuyển dụng (JD) để xem những câu nên ôn",
  },
  en: {
    title: "Prepare from a job ad",
    lead: "Paste a Java job ad to get the questions worth reviewing, day by day up to the interview. No account needed.",
    heroButton: "Prepare from a job ad",
    row: "Paste a job ad to see which questions to review",
  },
} as const;

export const jdPitch = (locale: Locale) => PITCH[locale];
