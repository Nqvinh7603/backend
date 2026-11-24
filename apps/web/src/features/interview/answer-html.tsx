import { cn } from "@/lib/utils";

// Đáp án theo cấu trúc của khối trong bài: câu trả lời ngắn (đoạn in đậm đầu tiên) trên nền nhạt, chi tiết bên dưới.
// Không "use client": trang câu hỏi render trên server, Ôn lại / Phỏng vấn thử dùng lại ở trình duyệt.
export function AnswerHtml({ short, details, shortLabel, detailsLabel }: { short?: string; details: string; shortLabel: string; detailsLabel?: string }) {
  const hasHeading = Boolean(detailsLabel && short && details);
  return (
    <div>
      {short && (
        <section className="bg-muted px-5 py-4" aria-label={shortLabel}>
          <p className="text-[13px] font-semibold text-muted-foreground">{shortLabel}</p>
          <div className="prose answer-short mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: short }} />
        </section>
      )}
      {details && (
        <section className={cn(short && "mt-7")}>
          {hasHeading && <h2 className="text-[13px] font-semibold text-muted-foreground">{detailsLabel}</h2>}
          <div className={cn("prose max-w-none", hasHeading && "mt-2")} dangerouslySetInnerHTML={{ __html: details }} />
        </section>
      )}
    </div>
  );
}
