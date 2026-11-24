import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminConsole } from "@/features/admin/admin-console";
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
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="max-w-[1400px]">
        <h1 className="mb-6 text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{adminStrings(lang).title}</h1>
        <AdminConsole locale={lang} />
      </div>
    </div>
  );
}
