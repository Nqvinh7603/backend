import { notFound, redirect } from "next/navigation";
import { isLocale, localePath } from "@/lib/i18n";

// /admin/pro/ không phải một mục: đưa về Đơn thanh toán, mục đầu của nhóm Pro & thanh toán.
export default async function Page({ params }: PageProps<"/[lang]/admin/pro">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  redirect(localePath(lang, "/admin/pro/orders/"));
}
