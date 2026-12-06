import { LEGAL_PATHS } from "@/features/legal/content";
import { navGroups } from "@/features/shell/nav";
import { getStrings } from "@/lib/i18n";

// Trang không có tham số (vi = path gốc): các mục menu chính, trang tác giả, điều khoản. Đọc từ menu và LEGAL_PATHS, không
// viết tay; mục cần đăng nhập vẫn có ở đây, sitemap lọc bằng isIndexable. static-pages.test.ts đối chiếu với app/[lang]
// để trang công khai mới không bị sót khỏi sitemap.
const menu = navGroups("vi", getStrings("vi").web.menu).find((group) => group.key === "main")?.items ?? [];

// /practice/sql/: mục lục Luyện SQL, mở cho khách cùng bản xem trước của bài tập (05/12/2026).
// /interview/roadmap/: tab Lộ trình ôn, công khai như mục lục Phỏng vấn (06/12/2026). /pro/: bảng so sánh gói, công khai. /interview/quiz/: tab Trắc nghiệm mở cho khách (01/12/2026), là trang đích cho link chia sẻ nên vào sitemap.
export const STATIC_PAGE_PATHS: string[] = [...menu.map((item) => item.href), "/interview/roadmap/", "/interview/quiz/", "/practice/sql/", "/pro/", "/about/", ...Object.values(LEGAL_PATHS)];
