// Dạng dữ liệu của GET /api/courses/{slug} và /chapters/{n} (apps/api, gói course). Chỉ kiểu và hàm thuần.
export type CourseFile = { kind: "starter" | "solution"; name: string; size: number };
export type ChapterInfo = { number: number; title: string; summary: string; duration: string; free: boolean; published: boolean; readable: boolean; done: boolean; lessons?: string[]; files: CourseFile[] };
// full: đọc được cả khoá. owned: đã mua. maxUntil: mở theo Max tới lúc này. maxFrom: Max đã mua, chưa bắt đầu. staff: quản trị nội dung.
export type CourseAccess = { full: boolean; owned: boolean; maxUntil?: string | null; maxFrom?: string | null; staff: boolean };
// priceVnd null: không bán lúc này. chapters chỉ có chương đã đăng (nhân sự thấy cả nháp).
// free: khoá miễn phí, tham gia là đọc được (không có plan, không có giá). joined: người này đã tham gia. learners: số người đã tham gia,
// null khi còn ít.
export type CourseOutline = { slug: string; title: string; free?: boolean; plan: string | null; priceVnd: number | null; listPriceVnd: number; plannedChapters: number; chapters: ChapterInfo[]; access: CourseAccess; joined?: boolean; learners?: number | null };
export type ChapterText = Omit<ChapterInfo, "readable"> & { body: string; diagrams: Record<string, string> };

// Đọc thử một chương trả phí: phần mở đầu và một câu phỏng vấn. Thiếu phần nào thì phần đó rỗng.
export type ChapterPreview = { opening: string; question: string; diagrams: Record<string, string> };

export const fileHref = (slug: string, chapter: number, kind: CourseFile["kind"]) => `/api/courses/${slug}/chapters/${chapter}/files/${kind}`;

export function formatSize(bytes: number) {
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

// Chương để mở tiếp: chương đọc được đầu tiên chưa xong; xong hết thì chương đầu.
export function continueChapter(chapters: ChapterInfo[]): ChapterInfo | undefined {
  const readable = chapters.filter((chapter) => chapter.readable);
  return readable.find((chapter) => !chapter.done) ?? readable[0];
}

// API bản cũ chưa có joined: đọc được cả khoá là đang học.
export const hasJoined = (course: CourseOutline) => course.joined ?? course.access.full;

export const nextChapter = (chapters: ChapterInfo[], current: number) => chapters.find((chapter) => chapter.number > current);
export const doneCount = (chapters: ChapterInfo[]) => chapters.filter((chapter) => chapter.done).length;
