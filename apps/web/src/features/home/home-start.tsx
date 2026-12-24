import Link from "next/link";
import { Button } from "@/components/ui/button";
import { JD_PATH, jdPitch } from "@/features/jd/pitch";
import { quickTestPath } from "@/features/level-test/quick";
import { localePath, type Locale } from "@/lib/i18n";
import { todayStrings } from "./strings";

// Hàng nút ở hero của khách: nút chính vào bài thử 8 câu, link phụ là Dán JD (23/12/2026), cả hai làm được ngay không cần tài khoản;
// AI chấm có mục riêng bên dưới. hasQuick = false (kho câu free không đủ 8 câu): khách tới trang Kiểm tra trình độ.
// Hero nằm trong .guest-only (app/[lang]/page.tsx): thành viên không thấy nó, nên hàng nút không đổi theo /api/me. Trước đây có bản
// thành viên thấp hơn: ở lần tải đầu sau khi đăng nhập, nó hiện một khung hình trước khi hero bị ẩn, đẩy sơ đồ bên dưới lên 120px
// (CLS 0,09 ở 390px).
export function HomeHeroActions({ locale, hasQuick }: { locale: Locale; hasQuick: boolean }) {
  const text = todayStrings(locale);
  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg" variant="cta" className="h-12 px-5">
          <Link href={hasQuick ? quickTestPath(locale) : localePath(locale, "/level-test/")}>{hasQuick ? text.quickTest : text.levelTest}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 px-5">
          <Link href={localePath(locale, JD_PATH)} prefetch={false}>
            {jdPitch(locale).heroButton}
          </Link>
        </Button>
      </div>
      {hasQuick && <p className="quick-note mt-3 text-desc text-muted-foreground">{text.quickTestNote}</p>}
    </div>
  );
}
