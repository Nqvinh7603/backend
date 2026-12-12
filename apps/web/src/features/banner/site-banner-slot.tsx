import type { Locale } from "@/lib/i18n";
import { getSiteBanners } from "./server";
import { SiteBannerBar } from "./site-banner";

// Phần server của banner: đọc bản cache chung (getSiteBanners), trao cho dải phía trình duyệt (chọn theo người xem, nhớ đã đóng theo id).
export async function SiteBannerSlot({ locale }: { locale: Locale }) {
  const banners = await getSiteBanners();
  return banners.length > 0 ? <SiteBannerBar banners={banners} locale={locale} /> : null;
}
