import { ArrowUpRight, Lightbulb, MessageCircleQuestion, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { BookPost, RenderedSheet } from "@/features/book/server/book";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { bookStrings } from "../strings";

// Hình trong ô (bảng, code, sơ đồ): khung kẻ tóc của prose, không thêm nền.
const visualClass =
  "prose prose-sm mt-3";
const inlineClass = "[&_p]:m-0 [&_p+p]:mt-2";

// Một bài trong Sách tóm tắt: các ô đánh số (ý chính + một hình), rồi ba hộp Ghi nhớ / Điểm phỏng vấn / Lỗi thường gặp.
export function SummarySheet({ locale, post, sheet }: { locale: Locale; post: BookPost; sheet: RenderedSheet }) {
  const text = bookStrings(locale);
  const href = localePath(locale, `/posts/${post.slug}/`);
  const hasQuiz = sheet.interview.some((item) => item.answer);
  return (
    <section id={`post-${post.slug}`} data-book-post={post.slug} className="scroll-mt-20 border-t border-border py-8">
      <h3 className="text-[22px] leading-8 font-bold tracking-[-0.015em] text-balance text-foreground">
        <Link href={href} className="underline-offset-4 hover:text-primary hover:underline">
          {post.title}
        </Link>
      </h3>
      {post.isCore && <p className="mt-1 text-[14px] font-medium text-primary">{text.core}</p>}

      {sheet.sections.length > 0 && (
        <ol className="mt-6 grid gap-7">
          {sheet.sections.map((section, index) => (
            <li key={index} className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3">
              <span className="flex size-7 items-center justify-center border border-border-strong text-[13px] font-semibold text-foreground tabular-nums" aria-hidden="true">
                {index + 1}
              </span>
              <div className="min-w-0">
                <h4 className="pt-0.5 text-[17px] leading-7 font-semibold text-foreground">{section.title}</h4>
                {section.lead && <div className={cn("mt-1 text-[16px] leading-7 text-muted-foreground [&_code]:font-mono [&_code]:text-[0.85em] [&_strong]:font-semibold [&_strong]:text-foreground", inlineClass)} dangerouslySetInnerHTML={{ __html: section.lead }} />}
                {section.visual && <div className={visualClass} dangerouslySetInnerHTML={{ __html: section.visual }} />}
              </div>
            </li>
          ))}
        </ol>
      )}

      {(sheet.remember.length > 0 || sheet.interview.length > 0 || sheet.pitfalls.length > 0) && (
        <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
          {sheet.remember.length > 0 && (
            <Box icon={<Lightbulb className="size-4 text-primary" />} title={text.remember}>
              <ItemList items={sheet.remember} />
            </Box>
          )}
          {sheet.interview.length > 0 && (
            <Box icon={<MessageCircleQuestion className="size-4 text-success" />} title={text.interview}>
              {hasQuiz && <p className="mb-2 text-[13px] text-muted-foreground">{text.quizHint}</p>}
              <ul className="grid gap-2">
                {sheet.interview.map((item, index) =>
                  item.answer ? (
                    <li key={index}>
                      <details className="group border-b border-border py-2 last:border-b-0">
                        <summary className={cn("cursor-pointer list-none font-medium text-foreground marker:hidden [&::-webkit-details-marker]:hidden", inlineClass)} dangerouslySetInnerHTML={{ __html: item.question }} />
                        <div className={cn("mt-2 border-t border-border pt-2 text-muted-foreground", inlineClass)} dangerouslySetInnerHTML={{ __html: item.answer }} />
                      </details>
                    </li>
                  ) : (
                    <li key={index} className={cn("list-inside list-disc", inlineClass, "[&_p]:inline")} dangerouslySetInnerHTML={{ __html: item.question }} />
                  ),
                )}
              </ul>
            </Box>
          )}
          {sheet.pitfalls.length > 0 && (
            <Box icon={<TriangleAlert className="size-4 text-warning" />} title={text.pitfalls}>
              <ItemList items={sheet.pitfalls} />
            </Box>
          )}
        </div>
      )}

      <p className="mt-5 flex justify-end">
        <Link href={href} className="inline-flex h-9 items-center gap-1 text-[14px] font-medium text-primary underline-offset-4 hover:underline">
          {text.readPost}
          <ArrowUpRight className="size-4" />
        </Link>
      </p>
    </section>
  );
}

function Box({ icon, title, className, children }: { icon: ReactNode; title: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 bg-muted p-4 text-[15px] leading-6 text-foreground [&_code]:font-mono [&_code]:text-[0.85em]", className)}>
      <p className="box-title mb-2 flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </p>
      {children}
    </div>
  );
}

function ItemList({ items }: { items: string[] }) {
  return (
    <ul className="grid list-disc gap-1.5 pl-4 marker:text-muted-foreground">
      {items.map((item, index) => (
        <li key={index} className={inlineClass} dangerouslySetInnerHTML={{ __html: item }} />
      ))}
    </ul>
  );
}
