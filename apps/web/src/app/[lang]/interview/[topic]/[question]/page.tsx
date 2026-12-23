import { SimulationLinks } from "@/features/simulations/simulation-links";
import { ContentPreviewBanner } from "@/features/content/preview-banner";
import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommentSection } from "@/features/comments/comment-section";
import { commentTarget } from "@/features/comments/types";
import { ContributorCredit } from "@/features/contribute/contributor-credit";
import { AiGradeCard } from "@/features/ai-interview/ai-grade-card";
import { AnswerHtml } from "@/features/interview/answer-html";
import { FocusReader } from "@/features/interview/focus-reader";
import { KeyCard } from "@/features/interview/key-card";
import { QuestionHeader } from "@/features/interview/question-header";
import { QuestionReadBeacon } from "@/features/interview/question-read-beacon";
import { getInterviewTopics, getQuestionPage, getTopic, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { ProtectedAnswer } from "@/features/pro/protected-answer";
import { TrialNote } from "@/features/pro/trial-note";
import type { ReactNode } from "react";
import { getStrings, isLocale, type Locale } from "@/lib/i18n";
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
  // Câu free có ảnh chia sẻ riêng (/card/q/…); câu pro dùng ảnh chung của site.
  const image = item.access === "free" ? absoluteUrl(`/card/q/${lang}/${topic}/${question}`) : undefined;
  return {
    title: item.title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title: item.title, description, locale: lang === "vi" ? "vi_VN" : "en_US", ...(image && { images: [{ url: image, width: 1200, height: 630 }] }) },
    twitter: { card: image ? "summary_large_image" : "summary", title: item.title, description, ...(image && { images: [image] }) },
  };
}

// Câu access "pro": proxy.ts chỉ trả trang này cho Pro / quản trị (người khác nhận trang khoá ./locked), sau khi đã ghi lượt xem;
// đáp án được bọc watermark + chặn chép. Câu "free": như cũ, không bọc.
// Phỏng vấn, tầng 3: một câu hỏi có URL riêng, trong trình đọc Focus (danh sách câu ở ngăn kéo trái): dòng vị trí, tên câu,
// Lưu / Chia sẻ / Bình luận; thẻ chốt (KeyCard); rồi cột đọc (AI chấm, giải thích, câu nối tiếp) cạnh cột câu liên quan; bình luận.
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
  const items = data.items.map(({ id, slug, title, level, access, max, subtopic }) => ({ id, slug, title, level, access, ...(max ? { max } : {}), subtopic, href: href(slug) }));
  const prev = data.items[index - 1];
  const next = data.items[index + 1];
  const nextTopic = next ? undefined : data.nextTopic;
  const hasAnswer = Boolean(answer.short || answer.details || answer.tips);
  const labels = { short: text.short, details: text.details, tips: text.tips, followUps: text.followUps };

  return (
    <FocusReader
      locale={lang}
      topic={topic}
      items={items}
      current={question.slug}
      index={index}
      prev={prev && { href: href(prev.slug), title: prev.title }}
      next={next ? { href: href(next.slug), title: next.title } : nextTopic && { href: questionHref(lang, nextTopic.id), title: nextTopic.title, isTopic: true }}
      learnId={question.id}
      isWide
    >
      <article>
        <ContentPreviewBanner locale={lang} type="question" slug={question.slug} />
        <QuestionHeader
          locale={lang}
          topic={topic}
          question={question}
          minutes={getStrings(lang).web.minutes(data.minutes)}
          share={{ url: absoluteUrl(href(question.slug)), description: topic.title }}
          commentTarget={commentTarget("question", question.id)}
        />
        {/* Thành viên chưa Pro tới được đây bằng một lượt dùng thử (proxy đã ghi ở API): báo còn mấy lượt. */}
        {hasAnswer && question.access === "pro" && !question.max && <TrialNote locale={lang} kind="answers" className="mt-8" />}
        <div className="mt-8">
          {hasAnswer ? (
            answer.short && (
              <Protect access={question.access} locale={lang}>
                <KeyCard locale={lang} topic={topic.id} slug={question.slug} html={answer.short} />
              </Protect>
            )
          ) : (
            <p className="text-ui text-muted-foreground">{text.noAnswer}</p>
          )}
        </div>
        {/* Từ 1200px: cột đọc bên trái, câu liên quan và bài đọc thêm dính bên phải. Màn hẹp: xếp dọc, phần liên quan trước bình luận. */}
        <div className="mt-10 grid grid-cols-1 gap-x-14 min-[75rem]:grid-cols-[minmax(0,1fr)_16.5rem]">
          <div className="min-w-0">
            {/* Khung AI nằm ngoài vùng bảo vệ của câu pro (vùng đó chặn bôi đen / chép, sẽ cản việc gõ). */}
            {hasAnswer && <AiGradeCard locale={lang} slug={question.slug} access={question.access} variant="member" backHref={href(question.slug)} />}
            {(answer.details || answer.tips) && (
              <div className="mt-10">
                <Protect access={question.access} locale={lang}>
                  <AnswerHtml variant="page" answer={{ short: "", details: answer.details, tips: answer.tips }} labels={labels} />
                </Protect>
              </div>
            )}
            <ContributorCredit locale={lang} name={data.contributor} className="mt-8" />
            <SimulationLinks locale={lang} posts={data.postSlugs} className="mt-10" />
          </div>
          {(data.related.length > 0 || data.posts.length > 0) && (
            <aside className="min-w-0 max-[75rem]:mt-12 min-[75rem]:row-span-2">
              <div className="grid gap-8 sm:max-[75rem]:grid-cols-2 min-[75rem]:sticky min-[75rem]:top-32">
                {data.related.length > 0 && (
                  <section>
                    <h2 className="text-label text-muted-foreground">{text.relatedQuestions}</h2>
                    <ul className="mt-2 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
                      {data.related.map((link) => (
                        <li key={link.href}>
                          <Link href={link.href} prefetch={false} className="block px-4 py-3 text-desc text-foreground transition-colors hover:bg-item-hover hover:text-primary">
                            {link.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {data.posts.length > 0 && (
                  <section>
                    <h2 className="text-label text-muted-foreground">{text.relatedPosts}</h2>
                    <ul className="mt-2 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
                      {data.posts.map((link) => (
                        <li key={link.href}>
                          <Link href={link.href} className="flex items-start gap-2 px-4 py-3 text-desc text-foreground transition-colors hover:bg-item-hover hover:text-primary">
                            <BookOpen className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            {link.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </aside>
          )}
          <div className="min-w-0">
            <CommentSection locale={lang} target={commentTarget("question", question.id)} />
          </div>
        </div>
        <QuestionReadBeacon question={`${topic.id}/${question.slug}`} />
      </article>
    </FocusReader>
  );
}

// Câu pro: đáp án bọc watermark + chặn chép; câu free để nguyên.
function Protect({ access, locale, children }: { access: string; locale: Locale; children: ReactNode }) {
  return access === "pro" ? <ProtectedAnswer locale={locale}>{children}</ProtectedAnswer> : <>{children}</>;
}
