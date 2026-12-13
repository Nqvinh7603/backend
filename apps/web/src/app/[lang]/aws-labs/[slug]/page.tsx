import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AwsLabScreen } from "@/features/aws-labs/aws-lab-screen";
import { awsStrings } from "@/features/aws-labs/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/aws-labs/[slug]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: awsStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Bài nằm ở API, sau cờ aws_labs (API 404 với người không có cờ, trang hiện "không tìm thấy"); slug chỉ biết lúc mở:
// dựng khi có request, như /incident-labs/[slug].
export const instant = false;

export default async function AwsLabPage({ params }: PageProps<"/[lang]/aws-labs/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || !/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  return <AwsLabScreen slug={slug} locale={lang} />;
}
