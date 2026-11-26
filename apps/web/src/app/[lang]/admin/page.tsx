import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { Suspense } from "react";
import { AdminConsole, AdminSkeleton } from "@/features/admin/admin-console";
import { getNewsletterPosts } from "@/features/admin/server/newsletter-posts";
import { adminStrings } from "@/features/admin/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/admin">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: adminStrings(lang).title, robots: { index: false } } : {};
}

export default async function AdminPage({ params }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody className="max-w-[1280px]">
      <PageHeader title={adminStrings(lang).title} className="mb-6" />
      <Suspense fallback={<AdminSkeleton />}>
        <AdminConsole locale={lang} newsletterPosts={await getNewsletterPosts()} />
      </Suspense>
    </PageBody>
  );
}
