import type { Locale } from "@/lib/i18n";
import { bannerDismissCss } from "./banner";
import { getSiteBanners } from "./server";
import { SiteBannerBar } from "./site-banner";

// Phần server của banner: đọc bản cache chung (getSiteBanners), vẽ sẵn mọi banner kèm luật ẩn cái đã đóng; dải phía trình duyệt
// đặt đối tượng người xem sau /api/me. Luôn dựng dải phía trình duyệt, kể cả khi không có banner: chỗ trống dành cho dải mời nhận email.
export async function SiteBannerSlot({ locale }: { locale: Locale }) {
  const banners = await getSiteBanners();
  return (
    <>
      {banners.length > 0 && <style>{bannerDismissCss(banners)}</style>}
      <SiteBannerBar banners={banners} locale={locale} />
    </>
  );
}
