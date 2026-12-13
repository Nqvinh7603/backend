import type { Locale } from "@/lib/i18n";
import { getSiteBanners } from "./server";
import { SiteBannerBar } from "./site-banner";

// Phần server của banner: đọc bản cache chung (getSiteBanners), trao cho dải phía trình duyệt (chọn theo người xem, nhớ đã đóng theo id).
export async function SiteBannerSlot({ locale }: { locale: Locale }) {
  const banners = await getSiteBanners();
  // Luôn dựng dải phía trình duyệt, kể cả khi không có banner: chỗ trống dành cho dải mời nhận email.
  return <SiteBannerBar banners={banners} locale={locale} />;
}
