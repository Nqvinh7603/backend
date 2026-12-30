import type { OutlineItem } from "@/features/posts/paywall";
import type { Locale } from "@/lib/i18n";

export type LessonInfo = { slug: string; title: string; goal: string; minutes: number; kind: "lesson" | "project" | "sheet"; isPro?: boolean };
export type StageInfo = { id: string; number: number; title: string; outcome: string; why: string; hours: number; lessons: LessonInfo[] };

// Chặng 8 tới 13 (src/data/roadmap-next.ts): bài viết và bài tập có sẵn trên web, xếp theo thứ tự nên đọc.
export type NextStepInfo = { kind: "post" | "exercise"; slug: string; title: string; note: string; minutes: number; href: string; isPro: boolean };
export type NextStageInfo = { id: string; number: number; title: string; outcome: string; why: string; questionsHref: string; steps: NextStepInfo[] };

// Dữ liệu "Chạy từng dòng" do scripts/learn/Trace.java ghi từ một lần chạy Java thật (src/content/learn/traces/<khoá>.json).
// Giá trị bắt đầu bằng "#" là tham chiếu tới object cùng số trong heap.
export type TraceFrame = { name: string; line: number; vars: [string, string][] };
export type TraceObject = { id: number; type: string; fields?: [string, string][]; text?: string };
export type TraceStep = { line: number; frames: TraceFrame[]; heap: TraceObject[]; out: string };

export type LessonPart = { kind: "html"; html: string } | { kind: "trace"; lines: string[]; steps: TraceStep[]; stdin: string; code: string } | { kind: "practice" };

export const lessonPath = (slug: string) => `/learn/${slug}/`;
export const PATH_HOME = "/roadmap/";
export const FROM_ROADMAP = "?from=roadmap";
// Bài đầu tiên của lộ trình (path.test.ts đối chiếu với src/data/learn.ts).
export const FIRST_LESSON_PATH = "/learn/chuong-trinh-dau-tien/";

export type LessonNeighbors = { stage: StageInfo; index: number; prev?: LessonInfo; next?: LessonInfo; nextStage?: StageInfo };
export type LessonLink = { title: string; href: string };
export type LessonPractice = { title: string; href: string; minutes: number; kind: "java" | "sql"; slug: string };
// Bản phần đầu bài của bài Pro: số phút còn lại và tên các mục bị khoá.
export type LessonLock = { minutes: number; outline: OutlineItem[] };
export type StageStep = { kind: "lesson" | "post" | "exercise"; slug: string; title: string; href: string; isPro?: boolean };
// Một bài đang đứng ở chặng nào, bài mấy, và chặng đó có những bài nào.
export type StagePlace = { stage: { number: number; title: string; href: string }; index: number; steps: StageStep[] };
// Bài viết hay bài tập của phần nâng cao: thêm bước trước và bước sau.
export type StepPlace = StagePlace & { prev?: StageStep; next?: { title: string; note: string; href: string }; nextStage?: { number: number; title: string; href: string } };
export type { Locale };
