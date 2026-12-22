import type { Locale } from "@/lib/i18n";

const strings = {
  vi: {
    topicTitle: (topic: string) => `Ôn tiếp ${topic} cho buổi phỏng vấn`,
    topicBody: (count: number) => `Bài này đi cùng ${count} câu phỏng vấn ở trên. Tài khoản miễn phí mở đáp án của các câu miễn phí, nhắc ôn theo lịch và nhớ bài bạn đã đọc.`,
    title: "Giữ lại những gì vừa đọc",
    body: "Tài khoản miễn phí nhớ bài bạn đã đọc, mở đáp án của các câu phỏng vấn miễn phí và nhắc ôn theo lịch.",
    cta: "Tạo tài khoản miễn phí",
    quick: "Thử 8 câu trước, không cần đăng nhập",
  },
  en: {
    topicTitle: (topic: string) => `Keep going with ${topic} for your interview`,
    topicBody: (count: number) => `The ${count === 1 ? "interview question above goes" : `${count} interview questions above go`} with this post. A free account opens the answers to the free ones, schedules reviews and remembers what you have read.`,
    title: "Keep what you just read",
    body: "A free account remembers what you have read, opens the answers to free interview questions and schedules reviews.",
    cta: "Create a free account",
    quick: "Try 8 questions first, no login",
  },
};

export const signupCardStrings = (locale: Locale) => strings[locale];
