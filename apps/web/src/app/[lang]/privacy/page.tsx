import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { legalDoc, LEGAL_PATHS } from "@/features/legal/content";
import { LegalPage } from "@/features/legal/legal-page";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { isLocale } from "@/lib/i18n";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const doc = legalDoc(lang, "privacy");
  return { title: doc.title, description: doc.lead, alternates: pageAlternates(lang, LEGAL_PATHS.privacy) };
}

// Công khai, dựng sẵn lúc build (không đọc cookie hay header).
export default async function PrivacyPage({ params }: PageProps<"/[lang]/privacy">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const doc = legalDoc(lang, "privacy");
  const { html } = await renderMarkdown(doc.body);
  return <LegalPage doc={doc} html={html} />;
}
