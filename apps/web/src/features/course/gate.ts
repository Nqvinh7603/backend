import { featureAccess, type FeatureAccess, type FeatureLaunch } from "@/features/access/feature-gate";
import type { EffectiveSession } from "@/features/access/view-as";

// Cổng của Khoá học (23/12/2026). Hai tầng:
//  1. Ra mắt: cờ course (bảng feature_flag, /admin/access, mặc định chỉ nhân sự). Proxy chặn trang, API cũng tự chặn.
//  2. Chữ và zip của chương trả phí: API quyết ở từng lượt đọc (GET /api/courses/…, đã mua hoặc gói Max trả tiền đang chạy).
//     Trang chỉ vẽ cái API trả, nên người chưa có quyền không nhận được chữ nào trong HTML hay RSC.
export const COURSES_PATH = "/courses";
export const COURSE_SLUGS = ["ewallet", "enterprise", "sql", "security", "kafka-redis", "spring-ai", "git", "review"] as const;
// Trang Chuẩn bị máy, chung cho mọi khoá. Không khoá nào được mang tên này.
export const SETUP_SEGMENT = "setup";
export const SETUP_PATH = `${COURSES_PATH}/${SETUP_SEGMENT}/`;
export type CourseSlug = (typeof COURSE_SLUGS)[number];

export const isCourseSlug = (value: string): value is CourseSlug => (COURSE_SLUGS as readonly string[]).includes(value);

// "3" → 3; "03", "0", "abc" → null: mỗi chương một URL.
export function chapterNumber(value: string): number | null {
  return /^[1-9]\d?$/.test(value) ? Number(value) : null;
}

export const coursePath = (slug: string, chapter?: number) => `${COURSES_PATH}/${slug}/${chapter ? `${chapter}/` : ""}`;

// path đã qua normalizeGatePath.
export function isCoursePath(path: string) {
  return path === COURSES_PATH || path.startsWith(`${COURSES_PATH}/`);
}

export function isKnownCoursePath(path: string) {
  const [, slug, chapter, ...rest] = path.split("/").filter(Boolean);
  if (slug === undefined) return true;
  if (slug === SETUP_SEGMENT) return chapter === undefined;
  return isCourseSlug(slug) && rest.length === 0 && (chapter === undefined || chapterNumber(chapter) !== null);
}

// Khách xem trang giới thiệu và đọc chương 1 khi đã ra mắt cho Mọi người.
export function courseAccess(session: EffectiveSession | null, launch: FeatureLaunch | null = "closed"): FeatureAccess {
  return featureAccess(session, session?.course === true, launch, { guestsBrowse: true });
}

// Máy tìm kiếm chỉ thấy trang danh sách, trang chuẩn bị máy, trang giới thiệu và chương 1. Chương khác là bản đọc thử, không lập chỉ mục.
export function isIndexableCourse(path: string) {
  const [, , chapter] = path.split("/").filter(Boolean);
  return isKnownCoursePath(path) && (chapter === undefined || chapter === "1");
}
