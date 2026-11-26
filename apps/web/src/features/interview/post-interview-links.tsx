import { ArrowRight, MessageCircleQuestion } from "lucide-react";
import { MemberLink } from "@/features/access/member-link";
import type { Locale } from "@/lib/i18n";
import { interviewStrings } from "./strings";

type Links = { topics: { id: string; title: string; href: string }[]; questions: { title: string; href: string }[] };

// Khối cuối bài: "Ôn câu hỏi phỏng vấn về chủ đề này" → vài câu trong bộ câu hỏi riêng ghi bài này là nguồn, và chủ đề của chúng.
// Câu hỏi cần đăng nhập nên dùng MemberLink (khách không prefetch). Bài chưa có câu nào thì không hiện gì.
export function PostInterviewLinks({ locale, links }: { locale: Locale; links: Links }) {
  if (links.questions.length === 0) return null;
  const text = interviewStrings(locale).post;
  return (
    <section aria-labelledby="post-interview-links" className="mt-12 border border-border bg-card px-5 py-5 sm:px-6">
      <h2 id="post-interview-links" className="flex items-center gap-2 text-item text-foreground">
        <MessageCircleQuestion className="size-5 text-primary" aria-hidden="true" />
        {text.title}
      </h2>
      <ul className="mt-3 border-t border-border">
        {links.questions.map((question) => (
          <li key={question.href} className="border-b border-border">
            <MemberLink href={question.href} className="group flex items-start justify-between gap-4 py-2.5 text-ui leading-[22px] text-foreground hover:text-primary">
              {question.title}
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
            </MemberLink>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-ui">
        {links.topics.map((topic) => (
          <MemberLink key={topic.id} href={topic.href} className="inline-flex min-h-6 items-center font-semibold text-primary underline-offset-4 hover:underline">
            {text.allIn(topic.title)}
          </MemberLink>
        ))}
      </p>
    </section>
  );
}
