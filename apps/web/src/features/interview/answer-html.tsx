import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

type Sections = { short: string; details: string; tips: string };
type Labels = { short: string; details?: string; tips?: string; followUps?: string };

// Đáp án dạng "ôn nhanh" (server/parse.ts): phần giải thích tự mang các H2 đánh số ("1. …", "Tóm tắt"), nên trang không thêm
// nhãn "Giải thích sâu" phía trên, và khung cuối là "Câu hỏi nối tiếp" thay cho "Mẹo trả lời".
export function isNumberedAnswer(details: string) {
  return /^<h2[\s>]/.test(details);
}

// Đáp án ba phần: Trả lời ngắn (nền nhạt, điều nói trong 30 giây), Giải thích sâu, Mẹo trả lời / câu hỏi nối tiếp (khung kẻ).
// Không "use client": trang câu hỏi render trên server, Ôn lại / Phỏng vấn thử dùng lại ở trình duyệt.
// - `page` (trang câu hỏi): ba mục là H2 thật 24/32 700 (text-heading), tiêu đề trong đáp án là H3 18/28 600 (.answer-prose),
//   nên thứ bậc đúng chiều: tên câu (H1 30) > mục (H2 24) > tiêu đề con (H3 18).
// - thẻ (Ôn lại, Phỏng vấn thử): nhãn nhỏ trong khung trả lời ngắn; không có nhãn cho phần sau thì chỉ hiện trả lời ngắn và giải thích.
export function AnswerHtml({ answer, labels, variant = "card" }: { answer: Sections; labels: Labels; variant?: "page" | "card" }) {
  const { short, details, tips } = answer;
  const isNumbered = isNumberedAnswer(details);
  const tipsLabel = isNumbered && labels.tips ? (labels.followUps ?? labels.tips) : labels.tips;
  if (variant === "page") {
    return (
      <div>
        {short && (
          <section aria-labelledby="answer-short">
            <h2 id="answer-short" className="scroll-mt-32 text-heading text-foreground">
              {labels.short}
            </h2>
            <div className="mt-4 rounded-2xl bg-muted px-5 py-4">
              <div className="prose answer-short answer-prose max-w-none" dangerouslySetInnerHTML={{ __html: short }} />
            </div>
          </section>
        )}
        {details && isNumbered && <div className={cn("prose answer-prose answer-numbered max-w-none", short && "mt-10")} dangerouslySetInnerHTML={{ __html: details }} />}
        {details && !isNumbered && (
          <section aria-labelledby="answer-details" className={cn(short && "mt-12")}>
            <h2 id="answer-details" className="scroll-mt-32 text-heading text-foreground">
              {labels.details}
            </h2>
            <div className="prose answer-prose mt-4 max-w-none" dangerouslySetInnerHTML={{ __html: details }} />
          </section>
        )}
        {tips && tipsLabel && (
          <section aria-labelledby="answer-tips" className={cn((short || details) && "mt-12")}>
            <h2 id="answer-tips" className="flex scroll-mt-32 items-center gap-2.5 text-heading text-foreground">
              <Lightbulb className="size-5 text-primary" aria-hidden="true" />
              {tipsLabel}
            </h2>
            <div className="mt-4 rounded-2xl border border-border bg-card px-5 py-4 shadow-card">
              <div className="prose answer-tips answer-prose max-w-none" dangerouslySetInnerHTML={{ __html: tips }} />
            </div>
          </section>
        )}
      </div>
    );
  }
  return (
    <div>
      {short && (
        <section className="rounded-2xl bg-muted px-5 py-4" aria-label={labels.short}>
          {/* eslint-disable-next-line steelreed/no-arbitrary-text-size -- nhãn trong khung 13/20, cùng cỡ nhãn "Trả lời ngắn" của prose.css */}
          <p className="text-[13px] leading-5 font-semibold text-muted-foreground">{labels.short}</p>
          <div className="prose answer-short answer-prose mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: short }} />
        </section>
      )}
      {details && (
        <section className={cn(short && "mt-8")}>
          {labels.details && <h2 className="text-subhead text-foreground">{labels.details}</h2>}
          <div className={cn("prose answer-prose max-w-none", labels.details && "mt-2", isNumbered && "answer-numbered")} dangerouslySetInnerHTML={{ __html: details }} />
        </section>
      )}
      {tips && tipsLabel && (
        <section className="mt-8 rounded-2xl border border-border bg-card px-5 py-4" aria-label={tipsLabel}>
          <h2 className="flex items-center gap-2 text-subhead text-foreground">
            <Lightbulb className="size-4 text-primary" aria-hidden="true" />
            {tipsLabel}
          </h2>
          <div className="prose answer-tips answer-prose mt-2 max-w-none" dangerouslySetInnerHTML={{ __html: tips }} />
        </section>
      )}
    </div>
  );
}
