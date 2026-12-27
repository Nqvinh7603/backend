import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FocusReader } from "@/features/interview/focus-reader";
import { QuestionHeader } from "@/features/interview/question-header";
import { getInterviewTopics, getQuestionLocked, getTopic, questionHref } from "@/features/interview/server/catalog";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { MaxLockPanel } from "@/features/pro/max-lock-panel";
import { RememberLocked } from "@/features/pro/unlock-note";
import { isLocale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Trang khoá của câu pro (bí kíp) cho người chưa có Pro. proxy.ts viết lại ngầm URL câu hỏi sang đây, nên thanh địa chỉ
// vẫn là /interview/<chủ đề>/<slug>/; gõ thẳng /locked/ thì proxy đưa về URL chuẩn. Trang chỉ có tên câu, chủ đề,
// danh sách câu của chủ đề và bảng mời Pro (câu chỉ có ở Pro Max: bảng mời Max, cho cả người đang Pro thường), trong cùng khung trình đọc Focus (thanh trên, ngăn danh sách, thanh dưới chỉ có câu trước / sau): không một chữ nào của đáp án (getQuestionLocked không đọc tới Markdown).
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
  const href = (slug: string) => questionHref(lang, topic.id, slug);
  const items = data.items.map(({ id, slug, title, level, access, max, subtopic }) => ({ id, slug, title, level, access, ...(max ? { max } : {}), subtopic, href: href(slug) }));
  const prev = data.items[index - 1];
  const next = data.items[index + 1];
  const nextTopic = next ? undefined : data.nextTopic;
  return (
    <FocusReader
      locale={lang}
      topic={topic}
      items={items}
      current={question.slug}
      index={index}
      prev={prev && { href: href(prev.slug), title: prev.title }}
      next={next ? { href: href(next.slug), title: next.title } : nextTopic && { href: questionHref(lang, nextTopic.id), title: nextTopic.title, isTopic: true }}
    >
      <article>
        <QuestionHeader locale={lang} topic={topic} question={question} share={{ url: absoluteUrl(href(question.slug)), description: topic.title }} />
        <RememberLocked title={question.title} topic={topic.id} max={question.max} />
        <div className="mt-10">
          {question.max ? <MaxLockPanel locale={lang} /> : <ProLockPanel locale={lang} variant="question" />}
        </div>
      </article>
    </FocusReader>
  );
}
