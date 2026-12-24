import { optionReason } from "@/features/interview/deck";
import { getQuizDetails } from "@/features/interview/server/catalog";
import type { Attempt, AreaScore, LevelTestArea, MissedQuestion, QuestionLevel, Review, Suggestion } from "@/features/level-test/scoring";
import { asMember } from "@/features/level-test/server/api";
import { getPosts } from "@/features/posts/server/content";
import { isLocale, localePath } from "@/lib/i18n";

type ApiMissed = { position: number; slug: string; topic: string; area: LevelTestArea; level: QuestionLevel; answer: number; pick: number | null; timedOut: boolean; options: number[] };
type ApiReport = { attempt: Attempt; full: boolean; areas: AreaScore[]; missed: ApiMissed[]; next: Suggestion[]; weeklyRank: number | null };

// Báo cáo một bài Kiểm tra trình độ đã nộp (JSON cho trang kết quả): API quyết người gọi thấy gì (bài của họ; bản đầy đủ chỉ
// với bài Pro), route chỉ thêm chữ: câu hỏi, các lựa chọn theo thứ tự đã hiện kèm lý do đúng / sai, bài viết nền của câu sai.
export async function GET(request: Request, ctx: RouteContext<"/[lang]/level-test/review/[id]">) {
  const { lang, id } = await ctx.params;
  const headers = { "Cache-Control": "private, no-store" };
  if (!isLocale(lang) || !/^[a-z0-9]{6,16}$/.test(id)) return Response.json({}, { status: 404, headers });
  const { status, body } = await asMember<ApiReport>(request, `/level-test/attempts/${id}/report`);
  if (!body) return Response.json({}, { status: status === 503 ? 503 : status === 409 ? 409 : 404, headers });
  const [details, posts] = await Promise.all([getQuizDetails(lang, body.missed), body.full ? getPosts(lang) : Promise.resolve([])]);
  const postTitle = new Map(posts.map((post) => [post.slug, post.title]));
  const missed: MissedQuestion[] = body.missed.flatMap((item) => {
    const detail = details.find((entry) => entry.slug === item.slug);
    if (!detail) return [];
    return [
      {
        position: item.position,
        slug: item.slug,
        topic: item.topic,
        area: item.area,
        level: item.level,
        title: detail.title,
        question: detail.quiz.question,
        options: item.options.map((index) => detail.quiz.options[index] ?? ""),
        picked: item.pick === null ? null : item.options.indexOf(item.pick),
        right: item.options.indexOf(item.answer),
        timedOut: item.timedOut,
        why: detail.quiz.why,
        reasons: item.options.map((index) => optionReason(detail.quiz, index)),
        posts: detail.posts.filter((slug) => postTitle.has(slug)).map((slug) => ({ title: postTitle.get(slug)!, href: localePath(lang, `/posts/${slug}/`) })),
      },
    ];
  });
  const postSlugs = [...new Set(details.flatMap((detail) => detail.posts))];
  const review: Review = { attempt: body.attempt, full: body.full, areas: body.areas, missed, next: body.next, weeklyRank: body.weeklyRank, postSlugs };
  return Response.json(review, { headers });
}
