import type { Locale } from "@/lib/i18n";
import { getSiteBanner } from "./server";
import { SiteBannerBar } from "./site-banner";

// Phần server của banner: đọc bản cache (getSiteBanner), trao cho dải phía trình duyệt (nhớ đã đóng theo id).
export async function SiteBannerSlot({ locale }: { locale: Locale }) {
  const banner = await getSiteBanner();
  return banner ? <SiteBannerBar banner={banner} locale={locale} /> : null;
}
