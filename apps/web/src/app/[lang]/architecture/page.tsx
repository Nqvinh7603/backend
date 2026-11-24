import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { archFlows } from "@shared/data/architecture";
import { PageBody, PageHeader } from "@/components/page-header";
import { getPosts } from "@/features/posts/server/content";
import { Simulator } from "@/features/simulations/simulator";
import { simulationStrings } from "@/features/simulations/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/architecture">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = simulationStrings(lang);
  return { title: text.title, description: text.body };
}

export default async function ArchitecturePage({ params }: PageProps<"/[lang]/architecture">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = simulationStrings(lang);
  // Tên bài liên quan của từng luồng, để link cuối mô phỏng ghi rõ sẽ mở bài nào.
  const related = new Set(archFlows.map((flow) => flow.post));
  const postTitles = Object.fromEntries((await getPosts(lang)).filter((post) => related.has(post.slug)).map((post) => [post.slug, post.title]));

  return (
    <PageBody className="max-w-[1280px]">
      <PageHeader title={text.title} lead={text.body} />
      <Simulator locale={lang} postTitles={postTitles} />
    </PageBody>
  );
}
