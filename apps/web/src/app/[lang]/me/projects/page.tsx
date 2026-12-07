import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { ProjectsHome } from "@/features/projects/projects-home";
import { projectStrings } from "@/features/projects/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/projects">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: projectStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Dưới /me nên đã cần đăng nhập (proxy.ts). Hồ sơ dự án riêng của từng thành viên; dữ liệu tải ở trình duyệt.
export default async function ProjectsPage({ params }: PageProps<"/[lang]/me/projects">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody>
      <ProjectsHome locale={lang} />
    </PageBody>
  );
}
