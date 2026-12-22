import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AiGradeCard } from "@/features/ai-interview/ai-grade-card";
import { FocusReader } from "@/features/interview/focus-reader";
import { KeyCard } from "@/features/interview/key-card";
import { QuestionHeader } from "@/features/interview/question-header";
import { getInterviewTopics, getQuestionPage, getTopic, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { isLocale, localePath } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Bản xem trước của câu free cho khách (chưa đăng nhập): proxy.ts viết lại ngầm URL câu hỏi sang đây, nên thanh địa chỉ
// vẫn là /interview/<chủ đề>/<slug>/; gõ thẳng /preview/ thì proxy đưa về URL chuẩn. Chỉ có thẻ chốt (Trả lời ngắn: một
// câu, một hình, 3 ý phải nói) và lời mời tạo tài khoản; phần giải thích sâu, mẹo, câu liên quan, bình luận dành cho thành viên.
// Đây là bản máy tìm kiếm đọc được, nên mô tả trang lấy từ chính câu trả lời ngắn.
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  const first = (await getInterviewTopics(params.lang))[0];
  const question = first && (await getTopic(params.lang, first.id))?.questions[0];
  return first && question ? [{ topic: first.id, question: question.slug }] : [];
}

function plainText(html: string, max = 160) {
  const text = html
    .replace(/<(svg|figure|table|ol|ul)[\s\S]*?<\/\1>/g, " ")
    .replace(/<p>\s*<strong>[^<]*<\/strong>\s*<\/p>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,:;!?])/g, "$1")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : text;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]/[question]/preview">): Promise<Metadata> {
  const { lang, topic, question } = await params;
  if (!isLocale(lang)) return {};
  const data = await getQuestionPage(lang, topic, question);
  if (!data || data.question.access !== "free") return {};
  const url = absoluteUrl(questionHref(lang, topic, question));
  const description = plainText(data.answer.short) || data.topic.title;
  const title = data.question.title;
  const image = absoluteUrl(`/card/q/${lang}/${topic}/${question}`);
  return {
    title,
    description,
    alternates: { canonical: url },
    // Ảnh chia sẻ riêng của câu (/card/q/…): tên câu, chủ đề, cấp độ, không có đáp án.
    openGraph: { type: "article", url, title, description, locale: lang === "vi" ? "vi_VN" : "en_US", images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function QuestionPreviewPage({ params }: PageProps<"/[lang]/interview/[topic]/[question]/preview">) {
  const { lang, topic: topicId, question: questionSlug } = await params;
  if (!isLocale(lang)) notFound();
  const data = await getQuestionPage(lang, topicId, questionSlug);
  // Câu pro không bao giờ có bản xem trước (proxy đưa khách sang trang khoá); chặn thêm ở đây phòng khi đi lạc.
  if (!data || data.question.access !== "free") notFound();
  const { topic, index, question, answer } = data;
  const text = interviewStrings(lang).reader;
  const href = (slug: string) => questionHref(lang, topic.id, slug);
  const items = data.items.map(({ id, slug, title, level, access, subtopic }) => ({ id, slug, title, level, access, subtopic, href: href(slug) }));
  const prev = data.items[index - 1];
  const next = data.items[index + 1];
  const nextTopic = next ? undefined : data.nextTopic;
  const back = encodeURIComponent(href(question.slug));
  return (
    <FocusReader
      locale={lang}
      topic={topic}
      items={items}
      current={question.slug}
      index={index}
      prev={prev && { href: href(prev.slug), title: prev.title }}
      next={next ? { href: href(next.slug), title: next.title } : nextTopic && { href: questionHref(lang, nextTopic.id), title: nextTopic.title, isTopic: true }}
      isWide
    >
      <article>
        <QuestionHeader locale={lang} topic={topic} question={question} minutes={undefined} share={{ url: absoluteUrl(href(question.slug)), description: topic.title }} />
        <div className="mt-8">
          {answer.short ? <KeyCard locale={lang} topic={topic.id} slug={question.slug} html={answer.short} /> : <p className="text-ui text-muted-foreground">{text.noAnswer}</p>}
        </div>
        {/* Lời mời tạo tài khoản đứng trước: đó là bước kế tiếp để đọc hết câu này; AI chấm đứng cạnh. */}
        <div className="mt-8 grid grid-cols-1 gap-6 min-[75rem]:grid-cols-2 min-[75rem]:[&>:only-child]:col-span-full">
          <section aria-labelledby="guest-more" className="border border-border bg-card p-5 sm:p-6">
            <h2 id="guest-more" className="text-subhead text-foreground">
              {text.guestTitle}
            </h2>
            <p className="mt-1.5 max-w-prose text-ui text-muted-foreground">{text.guestBody}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button asChild>
                <Link href={`${localePath(lang, "/signup/")}?next=${back}`} prefetch={false}>
                  {text.guestSignup}
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`${localePath(lang, "/login/")}?next=${back}`} prefetch={false}>
                  {text.guestLogin}
                </Link>
              </Button>
            </div>
          </section>
          {/* "Thử AI chấm câu này": khách thấy lời mời đăng nhập, quay lại đúng câu (khi AI chấm đã mở cho thành viên). */}
          <AiGradeCard locale={lang} slug={question.slug} access={question.access} variant="guest" backHref={href(question.slug)} />
        </div>
      </article>
    </FocusReader>
  );
}
