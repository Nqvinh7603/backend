import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PageBody } from "@/components/page-header";
import { DossierShell } from "@/features/projects/dossier-shell";
import { isLocale } from "@/lib/i18n";

// Không dựng sẵn hồ sơ nào lúc build (riêng tư, tải ở trình duyệt): Cache Components cần ít nhất một tham số, nên dựng
// một id không hợp lệ (luôn 404), như /me/boards/[id].
export async function generateStaticParams() {
  return [{ id: "0" }];
}

async function Shell({ params, children }: { params: LayoutProps<"/[lang]/me/projects/[id]">["params"]; children: ReactNode }) {
  const { lang, id } = await params;
  const dossierId = Number(id);
  if (!isLocale(lang) || !Number.isSafeInteger(dossierId) || dossierId <= 0) notFound();
  return (
    <DossierShell id={dossierId} locale={lang}>
      {children}
    </DossierShell>
  );
}

// Một hồ sơ: layout giữ bản đang sửa khi đổi giữa hai tab (Kể dự án, Câu sẽ bị hỏi). Tham số đọc trong Suspense để
// khung trang vẫn dựng sẵn được.
export default function DossierLayout({ children, params }: LayoutProps<"/[lang]/me/projects/[id]">) {
  return (
    <PageBody>
      <Suspense>
        <Shell params={params}>{children}</Shell>
      </Suspense>
    </PageBody>
  );
}
