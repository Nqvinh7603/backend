// Ưu đãi theo mã đang chạy ở banner đầu trang (GET /api/banners), để trang giá ghi ngay cạnh giá. Chỉ nhận banner có link mang cả
// ?plan= và ?voucher=, chỉ cho đúng đối tượng của banner; số tiền lấy từ báo giá của API (GET /api/pro/vouchers/{code}), không đọc
// từ câu chữ. Hàm thuần, now luôn là tham số.
import { isSafeLink, voucherCode, type BannerAudience, type SiteBanner } from "@/features/banner/banner";
import type { AutoDeal } from "./auto-deal";
import type { VoucherQuote } from "./voucher";

export type BannerOffer = { code: string; planCode: string; audiences: BannerAudience[]; startsAt: string | null; endsAt: string | null };

export function bannerOffers(banners: readonly SiteBanner[]): BannerOffer[] {
  return banners.flatMap((banner) => {
    const code = voucherCode(banner.link);
    const planCode = isSafeLink(banner.link) ? new URL(banner.link, "https://steelreed.invalid").searchParams.get("plan") : null;
    return code && planCode ? [{ code, planCode, audiences: banner.audiences ?? [], startsAt: banner.startsAt ?? null, endsAt: banner.endsAt ?? null }] : [];
  });
}

export function offerFor(offers: readonly BannerOffer[], audience: BannerAudience, now: number): BannerOffer | null {
  return offers.find((offer) => offer.audiences.includes(audience) && (!offer.startsAt || Date.parse(offer.startsAt) <= now) && (!offer.endsAt || Date.parse(offer.endsAt) > now)) ?? null;
}

// Báo giá → giá của đúng gói đó. Mã không áp cho gói, hay không rẻ hơn: không có ưu đãi.
export function offerDeal(offer: BannerOffer, quote: VoucherQuote): AutoDeal | null {
  const line = quote.plans.find((item) => item.plan === offer.planCode);
  if (!line || line.error || line.applied !== "voucher" || line.finalVnd >= line.regularVnd) return null;
  return { planCode: offer.planCode, priceVnd: line.finalVnd, endsAt: offer.endsAt, code: offer.code };
}
