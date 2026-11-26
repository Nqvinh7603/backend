import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

type Sections = { short: string; details: string; tips: string };
type Labels = { short: string; details?: string; tips?: string };

// Đáp án ba phần: Trả lời ngắn (nền nhạt, điều nói trong 30 giây), Giải thích sâu, Mẹo trả lời / câu hỏi nối tiếp (khung kẻ).
// Không "use client": trang câu hỏi render trên server, Ôn lại / Phỏng vấn thử dùng lại ở trình duyệt.
// Không có nhãn cho phần sau (Ôn lại, Phỏng vấn thử) thì chỉ hiện trả lời ngắn và giải thích, cho gọn.
export function AnswerHtml({ answer, labels }: { answer: Sections; labels: Labels }) {
  const { short, details, tips } = answer;
  return (
    <div>
      {short && (
        <section className="bg-muted px-5 py-4" aria-label={labels.short}>
          {/* eslint-disable-next-line steelreed/no-arbitrary-text-size -- nhãn trong khung 13/20, cùng cỡ nhãn "Trả lời ngắn" của prose.css */}
          <p className="text-[13px] leading-5 font-semibold text-muted-foreground">{labels.short}</p>
          <div className="prose answer-short mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: short }} />
        </section>
      )}
      {details && (
        <section className={cn(short && "mt-8")}>
          {labels.details && <h2 className="text-subhead text-foreground">{labels.details}</h2>}
          <div className={cn("prose max-w-none", labels.details && "mt-2")} dangerouslySetInnerHTML={{ __html: details }} />
        </section>
      )}
      {tips && labels.tips && (
        <section className="mt-8 border border-border bg-card px-5 py-4" aria-label={labels.tips}>
          <h2 className="flex items-center gap-2 text-subhead text-foreground">
            <Lightbulb className="size-4 text-primary" aria-hidden="true" />
            {labels.tips}
          </h2>
          <div className="prose answer-tips mt-2 max-w-none" dangerouslySetInnerHTML={{ __html: tips }} />
        </section>
      )}
    </div>
  );
}
