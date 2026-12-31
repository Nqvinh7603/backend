import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { CartScreen } from "@/features/cart/cart-screen";
import { getCartCatalog } from "@/features/cart/server/products";
import { cartStrings } from "@/features/cart/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/cart">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = cartStrings(lang);
  return { title: t.title, description: t.meta, robots: { index: false, follow: true } };
}

// Giỏ hàng / trang đặt hàng (31/12/2026). Công khai: khách xem được trọn đơn (hàng hoá, cách nhận, khuyến mãi, tiền, cách trả), sửa
// và đồng ý trước khi đặt; chỉ bước đặt hàng cần đăng nhập. Sở Công Thương yêu cầu trang này khi xét hồ sơ website thương mại điện tử.
export default async function CartPage({ params }: PageProps<"/[lang]/cart">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = cartStrings(lang);
  return (
    <PageBody className="max-w-[80rem]">
      <PageHeader title={t.title} lead={t.lead} />
      <CartScreen locale={lang} initial={await getCartCatalog(lang)} />
    </PageBody>
  );
}
