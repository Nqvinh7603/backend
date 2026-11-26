import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { legalDoc, LEGAL_PATHS } from "@/features/legal/content";
import { LegalPage } from "@/features/legal/legal-page";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/terms">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const doc = legalDoc(lang, "terms");
  return pageMetadata({ locale: lang, path: LEGAL_PATHS.terms, title: doc.title, description: doc.lead, siteName: getStrings(lang).siteTitle });
}

// Công khai, dựng sẵn lúc build (không đọc cookie hay header).
export default async function TermsPage({ params }: PageProps<"/[lang]/terms">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const doc = legalDoc(lang, "terms");
  const { html } = await renderMarkdown(doc.body);
  return <LegalPage doc={doc} html={html} />;
}
