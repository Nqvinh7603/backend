import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotificationsScreen } from "@/features/notifications/notifications-screen";
import { notificationStrings } from "@/features/notifications/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/notifications">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: notificationStrings(lang).title, robots: { index: false } } : {};
}

export default async function NotificationsPage({ params }: PageProps<"/[lang]/me/notifications">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <NotificationsScreen locale={lang} />;
}
