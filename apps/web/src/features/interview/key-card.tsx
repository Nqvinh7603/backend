import { QUESTION_SCENES } from "@/features/system-map/scenes";
import type { Locale } from "@/lib/i18n";
import { AnswerHtml } from "./answer-html";
import { KeyScenes } from "./key-scenes";
import { KeyPoints } from "./question-sheet";
import { splitShortAnswer } from "./short-answer";
import { interviewStrings } from "./strings";

// Thẻ chốt ở trang câu hỏi (22/12/2026): câu nói đầu tiên và 3 ý phải nói đứng trước, hình đứng cạnh từ 1200px và xuống dưới ở màn
// hẹp, nên điện thoại thấy 3 ý mà không phải cuộn qua sơ đồ. Câu có tình huống riêng thì hình là bản đồ hệ thống, mỗi ý chạy một
// tình huống. Đáp án lệch khuôn: vẽ nguyên khối như cũ.
export function KeyCard({ locale, topic, slug, html }: { locale: Locale; topic: string; slug: string; html: string }) {
  const text = interviewStrings(locale).reader;
  const short = splitShortAnswer(html);
  if (!short) return <AnswerHtml variant="page" answer={{ short: html, details: "", tips: "" }} labels={{ short: text.short }} />;
  const scenes = QUESTION_SCENES[`${topic}/${slug}`];
  const lead = <div className="key-lead text-foreground" dangerouslySetInnerHTML={{ __html: short.lead }} />;
  const visual = <div className="prose answer-prose key-visual max-w-none" dangerouslySetInnerHTML={{ __html: short.visual }} />;
  return (
    <section aria-labelledby="answer-short" className="overflow-clip rounded-2xl border border-border bg-card shadow-card">
      <h2 id="answer-short" className="sr-only">
        {text.short}
      </h2>
      {scenes?.length === short.points.length ? (
        <KeyScenes locale={locale} scenes={scenes} label={short.label} points={short.points} lead={lead} diagram={visual} />
      ) : (
        <div className="key-grid">
          <div className="p-5 sm:p-6">
            {lead}
            <p className="mt-6 text-label text-muted-foreground">{short.label}</p>
            <KeyPoints points={short.points} className="mt-2" />
          </div>
          <div className="key-side">{visual}</div>
        </div>
      )}
    </section>
  );
}
