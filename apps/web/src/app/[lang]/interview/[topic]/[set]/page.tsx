import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ReaderLayout } from "@/features/interview/reader";
import { findSet, getInterviewCatalog, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getInterviewCatalog(params.lang)).flatMap((topic) => topic.sets.map((set) => ({ topic: topic.id, set: set.slug })));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]/[set]">): Promise<Metadata> {
  const { lang, topic, set } = await params;
  if (!isLocale(lang)) return {};
  const found = await findSet(lang, topic, set);
  return found ? { title: `${found.set.title}: ${interviewStrings(lang).hub.title}`, description: found.set.description } : {};
}

// Phỏng vấn, tầng 2.5: trang mở đầu của một bộ câu (một bài). Danh sách câu bên trái, giới thiệu và nút bắt đầu bên phải.
export default async function SetPage({ params }: PageProps<"/[lang]/interview/[topic]/[set]">) {
  const { lang, topic: topicId, set: setSlug } = await params;
  if (!isLocale(lang)) notFound();
  const found = await findSet(lang, topicId, setSlug);
  if (!found) notFound();
  const { topic, set } = found;
  const text = interviewStrings(lang).reader;
  const levels = getStrings(lang).levels;
  const items = set.questions.map((question) => ({ id: question.id, slug: question.slug, title: question.title, level: question.level, href: questionHref(lang, topic.id, set.slug, question.slug) }));

  return (
    <ReaderLayout locale={lang} topic={topic} setTitle={set.title} setHref={questionHref(lang, topic.id, set.slug)} items={items}>
      <h1 className="text-[24px] leading-8 font-bold tracking-[-0.015em] text-pretty text-foreground sm:text-[28px] sm:leading-9">{set.title}</h1>
      <p className="mt-2 text-[16px] leading-[26px] text-muted-foreground">{set.description}</p>
      <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-muted-foreground">
        {set.level && <LevelMeter level={set.level} label={levels[set.level]} className="text-[14px]" />}
        <span className="tabular-nums">{text.setStats(set.questions.length)}</span>
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-border pt-6">
        <Button asChild size="lg">
          <Link href={items[0].href}>
            {text.start}
            <ArrowRight />
          </Link>
        </Button>
        <Link href={localePath(lang, `/posts/${set.slug}/`)} className="inline-flex h-10 items-center text-[15px] font-medium text-primary underline-offset-4 hover:underline">
          {text.source}
        </Link>
      </div>
    </ReaderLayout>
  );
}
