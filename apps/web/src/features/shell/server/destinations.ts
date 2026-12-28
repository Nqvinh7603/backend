import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { CHALLENGE_SLUGS } from "@/features/challenge/challenge";
import { practiceHubStrings } from "@/features/practice/practice-hub-strings";
import type { SearchItem } from "../search-filter";

// Trang không nằm thẳng trên menu năm mục (27/12/2026): ô tìm phải ra được, để rút gọn menu không giấu mất gì. Tên trang dùng
// lại chữ của menu / của trang đó; trang cần đăng nhập vẫn có, bấm vào thì màn đăng nhập đưa về đúng chỗ.
const EXTRA: Record<Locale, Record<"quiz" | "mock" | "aiInterview" | "duel" | "skim" | "review" | "phrases" | "contribute" | "about" | "challenge" | "jd", string>> = {
  vi: { quiz: "Trắc nghiệm", mock: "Phỏng vấn thử", aiInterview: "Phỏng vấn với AI chấm", duel: "Đấu trắc nghiệm 1v1", skim: "Lướt nhanh câu hỏi", review: "Ôn lại thẻ câu hỏi", phrases: "Câu mẫu tiếng Anh", contribute: "Đóng góp câu hỏi, bài viết", about: "Giới thiệu SteelReed", challenge: "Thử thách hôm nay", jd: "Dán JD, ra lịch ôn" },
  en: { quiz: "Quiz", mock: "Mock interview", aiInterview: "AI-graded interview", duel: "1v1 quiz duel", skim: "Skim questions", review: "Review question cards", phrases: "English phrases", contribute: "Contribute questions and posts", about: "About SteelReed", challenge: "Today's challenge", jd: "Paste a job ad, get a study plan" },
};
const GROUP: Record<Locale, string> = { vi: "Trang", en: "Pages" };

export function searchDestinations(locale: Locale): SearchItem[] {
  const menu = getStrings(locale).web.menu;
  const extra = EXTRA[locale];
  const rows = practiceHubStrings(locale).rows;
  const pages: [string, string][] = [
    [menu.learnPath, "/roadmap/"],
    [menu.interviewPath, "/roadmap/interview/"],
    [menu.practice, "/practice/"],
    [menu.exercises, "/project/"],
    [menu.simulations, "/architecture/"],
    [rows.sql.title, "/practice/sql/"],
    [rows.aws.title, "/project/?tab=aws-labs"],
    [rows.review.title, "/project/?tab=review-pr"],
    [rows.incident.title, "/project/?tab=incident-labs"],
    [rows.miniwallet.title, "/project/?tab=project#miniwallet"],
    [extra.challenge, CHALLENGE_SLUGS[locale]],
    [extra.jd, "/jd/"],
    [extra.quiz, "/interview/quiz/"],
    [extra.skim, "/interview/skim/"],
    [extra.review, "/interview/review/"],
    [extra.mock, "/interview/mock/"],
    [extra.aiInterview, "/interview/ai/"],
    [extra.duel, "/interview/duel/"],
    [menu.notebook, "/notebooks/"],
    [menu.courses, "/courses/"],
    [menu.vocab, "/vocab/"],
    [extra.phrases, "/vocab/phrases/"],
    [menu.book, "/book/"],
    [menu.levelTest, "/level-test/"],
    [menu.pro, "/pro/"],
    [menu.resources, "/resources/"],
    [menu.leaderboard, "/leaderboard/"],
    [menu.progress, "/me/"],
    [menu.plan, "/me/plan/"],
    [menu.saved, "/me/saved/"],
    [menu.boards, "/me/boards/"],
    [menu.projects, "/me/projects/"],
    [menu.invite, "/me/invite/"],
    [menu.contributions, "/me/contributions/"],
    [extra.contribute, "/contribute/"],
    [extra.about, "/about/"],
  ];
  return pages.map(([title, path]) => ({ title, href: localePath(locale, path), group: GROUP[locale] }));
}
