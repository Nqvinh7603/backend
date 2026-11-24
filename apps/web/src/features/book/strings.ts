import type { Locale } from "@/lib/i18n";

// Chữ của Đọc theo chương (sách tóm tắt, tab thứ hai của Bài viết). Để riêng vì chỉ màn này dùng.
const strings = {
  vi: {
    body: "Trang tóm tắt của mọi bài, đóng thành một cuốn theo lộ trình. Mỗi chặng là một chương, đọc lướt trước buổi phỏng vấn.",
    stats: (chapters: number, posts: number) => `${chapters} chương, ${posts} bài`,
    start: "Bắt đầu đọc",
    resume: (chapter: number) => `Đọc tiếp chương ${chapter}`,
    toc: "Mục lục",
    chapter: (n: number) => `Chương ${n}`,
    chapterOf: (n: number, total: number) => `Chương ${n} trên ${total}`,
    posts: (n: number) => `${n} bài`,
    prev: "Chương trước",
    next: "Chương sau",
    backToToc: "Về mục lục",
    readPost: "Đọc bài đầy đủ",
    core: "Lõi phỏng vấn",
    remember: "Ghi nhớ",
    interview: "Điểm phỏng vấn",
    pitfalls: "Lỗi thường gặp",
    quizHint: "Tự trả lời trước, rồi bấm từng câu để xem đáp án.",
    inChapter: "Trong chương này",
  },
  en: {
    body: "Every post's one-page summary, bound into one book in roadmap order. One chapter per stage, for a quick read before an interview.",
    stats: (chapters: number, posts: number) => `${chapters} chapters, ${posts} posts`,
    start: "Start reading",
    resume: (chapter: number) => `Continue chapter ${chapter}`,
    toc: "Contents",
    chapter: (n: number) => `Chapter ${n}`,
    chapterOf: (n: number, total: number) => `Chapter ${n} of ${total}`,
    posts: (n: number) => `${n} ${n === 1 ? "post" : "posts"}`,
    prev: "Previous chapter",
    next: "Next chapter",
    backToToc: "Back to contents",
    readPost: "Read the full post",
    core: "Interview core",
    remember: "Remember",
    interview: "Interview points",
    pitfalls: "Common mistakes",
    quizHint: "Answer first, then tap each question to check.",
    inChapter: "In this chapter",
  },
};

export function bookStrings(locale: Locale) {
  return strings[locale];
}

export type BookStrings = ReturnType<typeof bookStrings>;
