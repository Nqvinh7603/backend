import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { GardenScreen } from "@/features/pet/garden-screen";
import { petStrings } from "@/features/pet/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/garden">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: petStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Vườn linh thú (features/pet): chưa ra mắt, proxy trả 404 cho ai không có cờ petGarden (features/pet/gate.ts).
export default async function GardenPage({ params }: PageProps<"/[lang]/me/garden">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = petStrings(lang);
  return (
    <PageBody>
      <PageHeader title={t.title} lead={t.lead} />
      <GardenScreen locale={lang} />
    </PageBody>
  );
}
