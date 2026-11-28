import { CommentCount } from "@/features/comments/comment-section";
import { SaveButton } from "@/features/me/save-button";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ShareButton } from "@/features/share/share-button";
import type { Locale } from "@/lib/i18n";
import type { QuestionLevel } from "./deck";
import { interviewStrings } from "./strings";

// Đầu câu hỏi trong trình đọc Focus: dòng meta ("Câu N/M" trong khung kẻ tóc, độ khó Dễ / Trung bình / Khó bằng ba vạch, phút đọc), tên câu H1 (26/34 điện thoại, 30/38 từ sm), rồi một hàng
// nút ghost cùng kiểu: Lưu · Chia sẻ · Bình luận N (điện thoại chỉ icon). "Đánh dấu đã học" ở thanh dưới, không ở đây.
// Trang khoá dùng lại khung này, không phút đọc và không bình luận.
export function QuestionHeader({
  locale,
  question,
  position,
  minutes,
  share,
  commentTarget,
}: {
  locale: Locale;
  question: { id: string; title: string; level: QuestionLevel };
  position?: { index: number; total: number };
  minutes?: string;
  share: { url: string; description: string };
  commentTarget?: string;
}) {
  const strings = interviewStrings(locale);
  const ghost = "h-9 gap-1.5 px-2.5 text-ui font-semibold text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground";
  return (
    <header>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-meta font-medium text-muted-foreground">
        {position && <span className="inline-flex h-6 items-center border border-border px-2 text-foreground tabular-nums">{strings.reader.questionOf(position.index + 1, position.total)}</span>}
        <LevelMeter level={question.level} label={strings.reader.difficulty[question.level]} className="text-meta" />
        {minutes && <span className="tabular-nums">{minutes}</span>}
      </p>
      <h1 className="mt-3 text-title-sm text-balance text-foreground sm:text-title">{question.title}</h1>
      <div className="mt-4 -ml-2.5 flex flex-wrap items-center gap-1">
        <SaveButton locale={locale} kind="question" id={question.id} compact />
        <ShareButton locale={locale} url={share.url} title={question.title} description={share.description} compact />
        {commentTarget && <CommentCount locale={locale} target={commentTarget} withLabel className={`inline-flex items-center ${ghost}`} />}
      </div>
    </header>
  );
}
