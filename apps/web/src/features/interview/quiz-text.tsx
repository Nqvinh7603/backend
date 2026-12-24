import { Fragment } from "react";

import { wrongReason, type Quiz } from "./deck";

// Chữ thường với `code` trong dấu backtick; không dựng HTML từ nội dung.
export function QuizText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, index) =>
        part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
          <code key={index} className="rounded-sm bg-muted px-1 py-0.5 font-mono text-[0.9em]">
            {part.slice(1, -1)}
          </code>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}

// Dòng "vì sao sai" dưới một lựa chọn sai, hiện sau khi đã chọn (frontmatter `quiz.wrong`). Lựa chọn đúng và câu chưa có `wrong`: không hiện gì.
export function WrongReason({ quiz, option, className }: { quiz: Quiz; option: number; className?: string }) {
  const reason = wrongReason(quiz, option);
  if (!reason) return null;
  return (
    <span data-wrong-reason className={className ?? "mt-1 block text-desc font-normal text-muted-foreground"}>
      <QuizText text={reason} />
    </span>
  );
}
