import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInterviewTopics, getQuestionLocked, getTopic } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { ReaderLayout } from "@/features/interview/reader";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { isLocale } from "@/lib/i18n";

// Trang khoá của câu pro (bí kíp) cho người chưa có Pro. proxy.ts viết lại ngầm URL câu hỏi sang đây, nên thanh địa chỉ
// vẫn là /interview/<chủ đề>/<slug>/; gõ thẳng /locked/ thì proxy đưa về URL chuẩn. Trang chỉ có tên câu, chủ đề,
// danh sách câu của chủ đề và bảng mời Pro: không một chữ nào của đáp án (getQuestionLocked không đọc tới Markdown).
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  const first = (await getInterviewTopics(params.lang))[0];
  const question = first && (await getTopic(params.lang, first.id))?.questions[0];
  return first && question ? [{ topic: first.id, question: question.slug }] : [];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]/[question]/locked">): Promise<Metadata> {
  const { lang, topic, question } = await params;
  if (!isLocale(lang)) return {};
  const data = await getQuestionLocked(lang, topic, question);
  return data ? { title: data.question.title, description: data.topic.title, robots: { index: false, follow: false } } : {};
}

export default async function LockedQuestionPage({ params }: PageProps<"/[lang]/interview/[topic]/[question]/locked">) {
  const { lang, topic: topicId, question: questionSlug } = await params;
  if (!isLocale(lang)) notFound();
  const data = await getQuestionLocked(lang, topicId, questionSlug);
  if (!data) notFound();
  const { topic, index, question } = data;
  const strings = interviewStrings(lang);
  const href = (slug: string) => `${lang === "en" ? "/en" : ""}/interview/${topic.id}/${slug}/`;
  const items = data.items.map(({ id, slug, title, level, access }) => ({ id, slug, title, level, access, href: href(slug) }));
  return (
    <ReaderLayout locale={lang} topic={topic} items={items} current={question.slug}>
      <article>
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-meta font-medium text-muted-foreground">
          <span className="tabular-nums">{strings.reader.questionOf(index + 1, items.length)}</span>
          <LevelMeter level={question.level} label={strings.levels[question.level]} className="text-meta" />
        </p>
        <h1 className="mt-2 text-title-sm text-balance text-foreground sm:text-title">{question.title}</h1>
        <p className="mt-2 text-ui text-muted-foreground">{topic.title}</p>
        <div className="mt-6 border-t border-border pt-6">
          <ProLockPanel locale={lang} variant="question" />
        </div>
      </article>
    </ReaderLayout>
  );
}
