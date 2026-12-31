import { LEGAL_PATHS } from "@/features/legal/content";
import { navGroups } from "@/features/shell/nav";
import { getStrings } from "@/lib/i18n";

// Trang không có tham số (vi = path gốc): các mục menu chính, trang tác giả, điều khoản. Đọc từ menu và LEGAL_PATHS, không
// viết tay; mục cần đăng nhập vẫn có ở đây, sitemap lọc bằng isIndexable. static-pages.test.ts đối chiếu với app/[lang]
// để trang công khai mới không bị sót khỏi sitemap.
// Mục của tính năng chưa ra mắt (feature) là trang 404 với mọi người trừ chủ site: không vào sitemap.
const menu = (navGroups("vi", getStrings("vi").web.menu).find((group) => group.key === "main")?.items ?? []).filter((item) => !item.feature);

// /practice/sql/: mục lục Luyện SQL, mở cho khách cùng bản xem trước của bài tập (05/12/2026).
// /night-shift/: trò chơi Ca trực đêm Noel (24/12/2026), công khai.
// /jd/: dán JD, ra lịch ôn (23/12/2026), công khai.
// /courses/: Khoá học, công khai từ 26/12/2026 (danh sách, chuẩn bị máy).
// /contribute/: chương trình đóng góp câu hỏi (07/12/2026), công khai. /pro/: bảng so sánh gói, công khai. /projects/try/: bản thử Hồ sơ dự án cho khách (07/12/2026). /interview/quiz/: tab Trắc nghiệm mở cho khách (01/12/2026), là trang đích cho link chia sẻ nên vào sitemap.
const COURSE_PAGES = ["/courses/", "/courses/setup/"];
export const STATIC_PAGE_PATHS: string[] = [...menu.map((item) => item.href), "/", "/project/", "/architecture/", "/resources/", "/interview/quiz/", "/practice/sql/", "/practice/trace/", "/projects/try/", "/night-shift/", "/jd/", "/level-test/", "/roadmap/interview/", ...COURSE_PAGES, "/about/", "/contribute/", ...Object.values(LEGAL_PATHS)];
