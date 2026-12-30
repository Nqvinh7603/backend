import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { OrderHistory } from "@/features/pro/order-history";
import { orderStrings } from "@/features/pro/order-strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/orders">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: orderStrings(lang).history.pageTitle, robots: { index: false, follow: false } } : {};
}

// Lịch sử mua hàng: gói, sổ tay và khoá học đã mua hoặc đang chờ chuyển khoản. Nằm dưới /me nên đã cần đăng nhập (proxy.ts).
export default async function OrdersPage({ params }: PageProps<"/[lang]/me/orders">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = orderStrings(lang).history;
  return (
    <PageBody className="max-w-[48rem]">
      <PageHeader title={t.pageTitle} lead={t.pageLead} />
      <OrderHistory locale={lang} isOwnPage />
    </PageBody>
  );
}
