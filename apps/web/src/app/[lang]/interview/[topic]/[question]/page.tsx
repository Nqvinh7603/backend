import { ContentPreviewBanner } from "@/features/content/preview-banner";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommentCount, CommentSection } from "@/features/comments/comment-section";
import { commentTarget } from "@/features/comments/types";
import { AnswerHtml } from "@/features/interview/answer-html";
import { LearnButton } from "@/features/interview/learn-button";
import { ReaderLayout } from "@/features/interview/reader";
import { getInterviewTopics, getQuestionPage, getTopic, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { SaveButton } from "@/features/me/save-button";
import { ProtectedAnswer } from "@/features/pro/protected-answer";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ShareButton } from "@/features/share/share-button";
import { isLocale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Hàng trăm trang câu hỏi (cần đăng nhập, noindex) không prerender lúc build: mỗi trang render lần đầu khi có người mở,
// rồi cache theo câu (getQuestionPage). Cache Components bắt buộc trả ít nhất một tham số, nên dựng sẵn đúng một câu.
// Chủ đề / câu không có trong danh sách dựng sẵn: chờ bản render tĩnh xong rồi mới trả (thay vì gửi khung dự phòng 200 trước),
// nên notFound() thành HTTP 404 thật. Trang hoàn toàn tĩnh (dữ liệu "use cache"), lần sau phục vụ thẳng từ cache.
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  const first = (await getInterviewTopics(params.lang))[0];
  const question = first && (await getTopic(params.lang, first.id))?.questions[0];
  return first && question ? [{ topic: first.id, question: question.slug }] : [];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]/[question]">): Promise<Metadata> {
  const { lang, topic, question } = await params;
  if (!isLocale(lang)) return {};
  const data = await getQuestionPage(lang, topic, question);
  if (!data) return {};
  const item = data.question;
  const url = absoluteUrl(questionHref(lang, topic, question));
  const description = data.topic.title;
  return {
    title: item.title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title: item.title, description, locale: lang === "vi" ? "vi_VN" : "en_US" },
    twitter: { card: "summary", title: item.title, description },
  };
}

// Câu access "pro": proxy.ts chỉ trả trang này cho Pro / quản trị (người khác nhận trang khoá ./locked), sau khi đã ghi lượt xem;
// đáp án được bọc watermark + chặn chép. Câu "free": như cũ, không bọc.
// Phỏng vấn, tầng 3: một câu hỏi có URL riêng. Trả lời ngắn, giải thích sâu, mẹo trả lời; câu liên quan, bài đọc thêm, câu trước / câu tiếp.
export default async function QuestionPage({ params }: PageProps<"/[lang]/interview/[topic]/[question]">) {
  const { lang, topic: topicId, question: questionSlug } = await params;
  if (!isLocale(lang)) notFound();
  const data = await getQuestionPage(lang, topicId, questionSlug);
  if (!data) notFound();
  const { topic, index, question, answer } = data;
  const strings = interviewStrings(lang);
  const text = strings.reader;
  const href = (slug: string) => questionHref(lang, topic.id, slug);
  // Chỉ id, slug, tên, cấp xuống trình duyệt (không tag): gói RSC của trang nhỏ.
  const items = data.items.map(({ id, slug, title, level, access }) => ({ id, slug, title, level, access, href: href(slug) }));
  const prev = data.items[index - 1];
  const next = data.items[index + 1];
  const shareUrl = absoluteUrl(href(question.slug));
  const nextTopic = next ? undefined : data.nextTopic;
  const hasAnswer = Boolean(answer.short || answer.details || answer.tips);

  return (
    <ReaderLayout locale={lang} topic={topic} items={items} current={question.slug}>
      <article>
        <ContentPreviewBanner locale={lang} type="question" slug={question.slug} />
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-meta font-medium text-muted-foreground">
          <span className="tabular-nums">{text.questionOf(index + 1, items.length)}</span>
          <LevelMeter level={question.level} label={strings.levels[question.level]} className="text-meta" />
        </p>
        <h1 className="mt-2 text-title-sm text-balance text-foreground sm:text-title">{question.title}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <LearnButton id={question.id} labels={{ markLearned: text.markLearned, learned: text.learned }} />
          <SaveButton locale={lang} kind="question" id={question.id} />
          <ShareButton locale={lang} url={shareUrl} title={question.title} description={topic.title} />
          <CommentCount locale={lang} target={commentTarget("question", question.id)} />
        </div>
        <div className="mt-6 border-t border-border pt-6">
          {hasAnswer ? (
            question.access === "pro" ? (
              <ProtectedAnswer locale={lang}>
                <AnswerHtml answer={answer} labels={{ short: text.short, details: text.details, tips: text.tips }} />
              </ProtectedAnswer>
            ) : (
              <AnswerHtml answer={answer} labels={{ short: text.short, details: text.details, tips: text.tips }} />
            )
          ) : (
            <p className="text-ui text-muted-foreground">{text.noAnswer}</p>
          )}
        </div>
        {(data.related.length > 0 || data.posts.length > 0) && (
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {data.related.length > 0 && (
              <section>
                <h2 className="text-meta font-semibold text-muted-foreground">{text.relatedQuestions}</h2>
                <ul className="mt-2 border-t border-border">
                  {data.related.map((link) => (
                    <li key={link.href} className="border-b border-border">
                      <Link href={link.href} prefetch={false} className="block py-2.5 text-ui leading-[22px] text-foreground hover:text-primary">
                        {link.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {data.posts.length > 0 && (
              <section>
                <h2 className="text-meta font-semibold text-muted-foreground">{text.relatedPosts}</h2>
                <ul className="mt-2 border-t border-border">
                  {data.posts.map((link) => (
                    <li key={link.href} className="border-b border-border">
                      <Link href={link.href} className="flex items-start gap-2 py-2.5 text-ui leading-[22px] text-foreground hover:text-primary">
                        <BookOpen className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        {link.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        <nav aria-label={text.list} className="mt-8 grid grid-cols-2 border-y border-border">
          {prev ? (
            <Link href={href(prev.slug)} prefetch={false} rel="prev" className="group flex flex-col gap-0.5 py-4 pr-4 transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
                <ArrowLeft className="size-3.5" />
                {text.prev}
              </span>
              <span className="line-clamp-2 text-ui font-medium text-foreground group-hover:text-primary">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next || nextTopic ? (
            <Link href={next ? href(next.slug) : questionHref(lang, nextTopic!.id)} prefetch={false} rel="next" className="group flex flex-col items-end gap-0.5 border-l border-border py-4 pl-4 text-right transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
                {next ? text.next : text.nextTopic}
                <ArrowRight className="size-3.5" />
              </span>
              <span className="line-clamp-2 text-ui font-medium text-foreground group-hover:text-primary">{next ? next.title : nextTopic!.title}</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
        <CommentSection locale={lang} target={commentTarget("question", question.id)} />
      </article>
    </ReaderLayout>
  );
}
