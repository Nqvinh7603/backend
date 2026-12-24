import { cn } from "@/lib/utils";
import { QuizText } from "./quiz-text";

export type ReviewedOption = { text: string; reason?: string; isRight: boolean; isPicked: boolean };

const LETTERS = ["A", "B", "C", "D"];

// Bốn lựa chọn sau khi đã chấm, đúng thứ tự lúc làm, mỗi cái một dòng: đáp án đúng vì sao đúng, ba cái còn lại vì sao sai.
// Dùng chung cho Test nhanh, báo cáo Kiểm tra trình độ và Đấu nhanh.
export function ReviewedOptions({ options, labels }: { options: ReviewedOption[]; labels: { right: string; picked: string } }) {
  return (
    <ol className="mt-3 grid gap-2">
      {options.map(({ text, reason, isRight, isPicked }, slot) => {
        const tag = isRight ? labels.right : isPicked ? labels.picked : null;
        return (
          <li key={slot} className={cn("flex gap-3 border px-3 py-3 text-body sm:px-4", isRight ? "border-success" : isPicked ? "border-destructive" : "border-border")}>
            <span className={cn("shrink-0 font-semibold", isRight ? "text-success" : isPicked ? "text-destructive" : "text-muted-foreground")}>{LETTERS[slot]}</span>
            <span className="min-w-0 wrap-anywhere">
              {tag && <span className={cn("block text-meta font-semibold", isRight ? "text-success" : "text-destructive")}>{tag}</span>}
              <span className="block font-medium text-foreground">
                <QuizText text={text} />
              </span>
              {reason && (
                <span className="mt-1 block text-desc text-muted-foreground" data-option-reason>
                  <QuizText text={reason} />
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
