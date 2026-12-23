import type { Locale } from "@/lib/i18n";

// Đường dẫn và lời mời sang trang Dán JD, để riêng khỏi strings.ts và share-link.ts: trang chủ, Phỏng vấn, Lộ trình ôn chỉ cần từng
// này, không phải tải cả từ điển kỹ năng.
export const JD_PATH = "/jd/";

const PITCH = {
  vi: {
    title: "Có JD rồi? Dán vào đây",
    lead: "Dán tin tuyển dụng Java bạn định nộp, nhận ngay những câu nên ôn cho từng ngày tới buổi phỏng vấn. Không cần tài khoản.",
    hero: "Có JD rồi? Dán vào, ra lịch ôn",
    row: "Có JD rồi? Dán vào, ra đúng những câu nên ôn",
  },
  en: {
    title: "Got a job ad? Paste it here",
    lead: "Paste the Java job ad you want to apply for and get the questions worth reviewing, day by day up to the interview. No account needed.",
    hero: "Got a job ad? Paste it, get a plan",
    row: "Got a job ad? Paste it and see which questions to review",
  },
} as const;

export const jdPitch = (locale: Locale) => PITCH[locale];
