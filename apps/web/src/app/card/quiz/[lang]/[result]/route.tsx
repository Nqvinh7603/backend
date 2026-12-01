import { interviewGroup } from "@/features/interview/groups";
import { interviewStrings } from "@/features/interview/strings";
import { parseQuizResult } from "@/features/share/quiz-result";
import { renderCard } from "@/features/share/server/card-image";
import { isLocale } from "@/lib/i18n";

// og:image của link khoe điểm trắc nghiệm (/share/quiz/<đúng>-<tổng>-<nhóm>/): chỉ số và tên nhóm có thật.
export async function GET(_request: Request, ctx: RouteContext<"/card/quiz/[lang]/[result]">) {
  const { lang, result } = await ctx.params;
  const parsed = isLocale(lang) ? parseQuizResult(result) : null;
  if (!isLocale(lang) || !parsed) return new Response(null, { status: 404 });
  const t = interviewStrings(lang).share;
  const area = parsed.area === "all" ? t.allAreas : (interviewGroup(parsed.area)?.title[lang] ?? t.allAreas);
  return renderCard({ eyebrow: t.quizEyebrow, highlight: `${parsed.right}/${parsed.total}`, title: t.quizTitle(area), footer: t.quizFooter });
}
