import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { AdminFrame, AdminFrameSkeleton } from "@/features/admin/admin-frame";
import { isLocale } from "@/lib/i18n";

// Khu quản trị: cổng quyền chung quanh trang của từng mục; menu các mục nằm trong sidebar chính (nhóm Quản trị).
export default async function AdminLayout({ children, params }: LayoutProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody className="mx-0 max-w-[1440px]">
      <Suspense fallback={<AdminFrameSkeleton />}>
        <AdminFrame locale={lang}>{children}</AdminFrame>
      </Suspense>
    </PageBody>
  );
}
