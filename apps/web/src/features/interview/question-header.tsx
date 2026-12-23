import { CommentCount } from "@/features/comments/comment-section";
import { SaveButton } from "@/features/me/save-button";
import { ShareButton } from "@/features/share/share-button";
import type { Locale } from "@/lib/i18n";
import type { QuestionLevel } from "./deck";
import { QuestionPlace } from "./question-sheet";
import { interviewStrings } from "./strings";

// Đầu câu hỏi trong trình đọc Focus: dòng vị trí (ký hiệu bản đồ, chủ đề, cấp độ, phút đọc), tên câu H1 (26/34 điện thoại, 36/44
// từ sm), rồi một hàng nút ghost: Lưu, Chia sẻ, Bình luận N (điện thoại chỉ icon). "Đánh dấu đã học" ở thanh dưới, không ở đây.
// Trang khoá dùng lại khung này, không phút đọc và không bình luận.
export function QuestionHeader({
  locale,
  topic,
  question,
  minutes,
  share,
  commentTarget,
}: {
  locale: Locale;
  topic: { id: string; title: string };
  question: { id: string; title: string; level: QuestionLevel };
  minutes?: string;
  share: { url: string; description: string };
  commentTarget?: string;
}) {
  const strings = interviewStrings(locale);
  const ghost = "h-9 gap-1.5 rounded-lg px-2.5 text-ui font-semibold text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground";
  return (
    <header>
      <QuestionPlace topic={topic} level={{ id: question.level, label: strings.levels[question.level] }}>
        {minutes && <span className="tabular-nums">{minutes}</span>}
      </QuestionPlace>
      <h1 className="mt-4 max-w-[46rem] text-title-sm font-semibold text-balance text-foreground sm:text-question">{question.title}</h1>
      <div className="mt-4 -ml-2.5 flex flex-wrap items-center gap-1">
        <SaveButton locale={locale} kind="question" id={question.id} compact />
        <ShareButton locale={locale} url={share.url} title={question.title} description={share.description} compact />
        {commentTarget && <CommentCount locale={locale} target={commentTarget} withLabel className={`inline-flex items-center ${ghost}`} />}
      </div>
    </header>
  );
}
