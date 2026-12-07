import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { NewProject } from "@/features/projects/new-project";
import { projectStrings } from "@/features/projects/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/projects/new">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: projectStrings(lang).newTitle, robots: { index: false, follow: false } } : {};
}

// Thêm dự án: dán file, nhận ra stack ở trình duyệt (?sample=miniwallet điền sẵn ví dụ).
export default async function NewProjectPage({ params }: PageProps<"/[lang]/me/projects/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody>
      <Suspense>
        <NewProject locale={lang} />
      </Suspense>
    </PageBody>
  );
}
