import { localePath, type Locale } from "@/lib/i18n";

// Thẻ kết quả công khai (13/12/2026): /s/<mã 16 ký tự>/ cho một câu AI chấm hoặc một bài Kiểm tra trình độ. API
// (POST /api/shares, GET /api/shares/<mã>) chỉ trả điểm, tên câu, tối đa 2 ý đã nói; không có bài làm, email, mã tài khoản.
// Tên chỉ có khi người chia sẻ đồng ý (dạng "Duy N."), còn lại là "Một bạn dev".
export type ShareKind = "ai_grade" | "level_test";
export type ShareArea = { area: string; correct: number; total: number; percent: number };
export type AiGradeCard = { slug: string; topic: string; title: string; score: number; passed: boolean; strengths: string[] };
export type LevelCard = { level: "junior" | "middle" | "senior" | null; score: number; verified: boolean; areas: ShareArea[]; weakArea: ShareArea | null };
export type ResultShare = { id: string; kind: ShareKind; lang: Locale; displayName: string | null; createdAt: string; aiGrade: AiGradeCard | null; levelTest: LevelCard | null };

// Nguồn của mọi lượt vào từ thẻ: /admin/sources đếm "share".
export const SHARE_REF = "share";
const ID = /^[a-z0-9]{16}$/;

export function isShareId(id: string) {
  return ID.test(id);
}

/** Mã thẻ trong đường dẫn trang /s/<mã>/ hoặc /en/s/<mã>/, hoặc null. */
export function shareIdOf(pathname: string): string | null {
  const match = /^(?:\/en)?\/s\/([a-z0-9]{16})\/?$/.exec(pathname);
  return match ? match[1] : null;
}

export function sharePagePath(lang: Locale, id: string) {
  return localePath(lang, `/s/${id}/`);
}

/** Link đem đi đăng: luôn kèm ?ref=share để trang Nguồn đếm được. */
export function shareLinkPath(lang: Locale, id: string) {
  return `${sharePagePath(lang, id)}?ref=${SHARE_REF}`;
}

/** Ảnh 1200×630 (og:image và nút Tải ảnh). */
export function shareImagePath(id: string) {
  return `/card/s/${id}`;
}

/** Nút kêu gọi của thẻ: AI chấm thì về đúng câu đó, Kiểm tra trình độ thì về trang bài kiểm tra. */
export function shareCtaPath(lang: Locale, share: ResultShare) {
  const path = share.aiGrade ? `/interview/${share.aiGrade.topic}/${share.aiGrade.slug}/` : "/level-test/";
  return `${localePath(lang, path)}?ref=${SHARE_REF}`;
}

const strings = {
  vi: {
    anonymous: "Một bạn dev",
    aiEyebrow: "AI chấm câu trả lời phỏng vấn",
    levelEyebrow: "Kiểm tra trình độ Java backend",
    aiHeadline: (name: string, score: number) => `${name} được AI chấm ${score}/10`,
    levelHeadline: (name: string, level: string) => `${name} đạt ${level}`,
    strengths: "Đã nói được",
    passed: "Đạt",
    failed: "Chưa đạt",
    verified: "Đã xác thực",
    weakArea: "Mảng cần ôn",
    areas: "Điểm từng mảng",
    scoreOf100: (score: number) => `${score}/100 điểm`,
    aiCta: "Thử AI chấm câu này",
    levelCta: "Làm bài kiểm tra trình độ",
    aiLead: "AI chấm theo đáp án của SteelReed: điểm, ý đã nói, ý còn thiếu. Bạn trả lời câu này được mấy điểm?",
    levelLead: "20 câu trắc nghiệm có giờ, chấm theo cấp Junior, Middle, Senior. Bạn đang ở cấp nào?",
    footer: "steelreed.com",
  },
  en: {
    anonymous: "A developer",
    aiEyebrow: "AI-graded interview answer",
    levelEyebrow: "Java backend level test",
    aiHeadline: (name: string, score: number) => `${name} scored ${score}/10 with the AI grader`,
    levelHeadline: (name: string, level: string) => `${name} reached ${level}`,
    strengths: "Covered",
    passed: "Pass",
    failed: "Not yet",
    verified: "Verified",
    weakArea: "Area to review",
    areas: "Score per area",
    scoreOf100: (score: number) => `${score}/100 points`,
    aiCta: "Try the AI grader on this question",
    levelCta: "Take the level test",
    aiLead: "The AI grades against SteelReed's reference answer: score, what you covered, what you missed. How would you score?",
    levelLead: "20 timed questions, graded Junior, Middle or Senior. Where do you stand?",
    footer: "steelreed.com",
  },
};

export type ResultCardStrings = (typeof strings)["vi"];

export function resultCardStrings(locale: Locale): ResultCardStrings {
  return strings[locale];
}

const LEVELS = { junior: "Junior", middle: "Middle", senior: "Senior" } as const;

export function shareLevelLabel(level: LevelCard["level"]) {
  return level ? LEVELS[level] : "—";
}

/** Tiêu đề của thẻ (trang, og:title, ảnh). */
export function shareHeadline(locale: Locale, share: ResultShare) {
  const t = strings[locale];
  const name = share.displayName ?? t.anonymous;
  if (share.aiGrade) return t.aiHeadline(name, share.aiGrade.score);
  return t.levelHeadline(name, shareLevelLabel(share.levelTest?.level ?? null));
}
