import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { ProCheckout } from "@/features/pro/checkout";
import { ProGiftBox } from "@/features/pro/gift-box";
import { OrderHistory } from "@/features/pro/order-history";
import { proStrings } from "@/features/pro/strings";
import { ProReferralLine } from "@/features/referral/referral-banner";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/pro">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: proStrings(lang).checkout.title, robots: { index: false, follow: false } } : {};
}

// Mở khoá Pro: mã tặng Pro (?gift=), chọn gói, thanh toán VietQR, hoặc xin mở Pro miễn phí; cuối trang là Lịch sử đơn. Nằm dưới /me nên đã cần đăng nhập (proxy.ts).
export default async function ProPage({ params }: PageProps<"/[lang]/me/pro">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = proStrings(lang).checkout;
  return (
    <PageBody className="max-w-[48rem]">
      <PageHeader title={text.title} lead={text.lead} />
      <ProGiftBox locale={lang} />
      <ProCheckout locale={lang} />
      <ProReferralLine locale={lang} />
      <OrderHistory locale={lang} />
    </PageBody>
  );
}
