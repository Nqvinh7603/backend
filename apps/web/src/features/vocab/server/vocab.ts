import "server-only";
import { cacheLife } from "next/cache";
import { visibilitySets } from "@/features/content/server/visibility";
import { getPostsWithBody } from "@/features/posts/server/content";
import { coverTheme, DEFAULT_THEME } from "@/features/posts/covers";
import { stageOfPost, stages } from "@/features/roadmap/stages";
import type { Locale } from "@/lib/i18n";
import { buildVocab, type VocabData, type VocabPhrase, type VocabTerm } from "../parse";
import { OTHER_STAGE, type StageOption } from "../stage-option";
import { vocabStrings } from "../strings";

// Thứ tự bài theo lộ trình (chặng → chủ đề → bài), bài ngoài lộ trình xếp sau: câu mẫu đi theo thứ tự này.
const roadmapOrder = new Map<string, number>();
for (const stage of stages) for (const node of stage.nodes) for (const slug of node.posts) if (!roadmapOrder.has(slug)) roadmapOrder.set(slug, roadmapOrder.size);
const orderOf = (slug: string) => roadmapOrder.get(slug) ?? Number.MAX_SAFE_INTEGER;

// Tám chặng lộ trình (tên, màu chặng) và "Ngoài lộ trình" cho bộ lọc.
export function vocabStageOptions(locale: Locale): StageOption[] {
  return [...stages.map((stage) => ({ id: stage.id, label: stage.title[locale], color: coverTheme(stage.id).bg })), { id: OTHER_STAGE, label: vocabStrings(locale).otherStage, color: DEFAULT_THEME.bg }];
}

// Bộ từ vựng gom từ mọi bài (bảng thuật ngữ ở bài tiếng Việt, câu mẫu ở bài tiếng Anh), dựng một lần mỗi tiến trình.
// Cả bộ (~570 KB) chỉ route JSON /vocab/data/ gọi (cache để route được dựng tĩnh lúc build); các trang chỉ lấy số đếm
// (getVocabSummary), để mục cache lớn không bị chép vào dữ liệu prerender của trang.
// Nhớ theo tập bài đang ẩn: ẩn hay hiện lại một bài thì dựng lại bộ (bài ẩn không làm nguồn từ vựng).
let built: { key: string; data: Promise<{ terms: VocabTerm[]; phrases: VocabPhrase[] }> } | null = null;

async function buildAll() {
  const [vi, en] = await Promise.all([visibilitySets("post", "vi"), visibilitySets("post", "en")]);
  const key = `${vi.version}#${en.version}`;
  if (built?.key === key) return built.data;
  const data = (async () => {
    const [vi, en] = await Promise.all([getPostsWithBody("vi"), getPostsWithBody("en")]);
    const sources = [...vi, ...en].map((post) => ({ slug: post.slug, body: post.body })).sort((a, b) => orderOf(a.slug) - orderOf(b.slug) || a.slug.localeCompare(b.slug));
    const { terms, phrases, issues } = buildVocab(sources, (slug) => stageOfPost(slug)?.id);
    if (issues.length) console.warn(`[vocab] ${issues.length} irregular entries skipped:\n  ${issues.slice(0, 20).join("\n  ")}`);
    return { terms, phrases };
  })();
  built = { key, data };
  data.catch(() => {
    if (built?.data === data) built = null;
  });
  return data;
}

export async function getVocabData(locale: Locale): Promise<VocabData> {
  "use cache";
  cacheLife("max");
  const [{ terms, phrases }, posts] = await Promise.all([buildAll(), getPostsWithBody(locale)]);
  const used = new Set([...terms, ...phrases].flatMap((entry) => entry.posts));
  return { terms, phrases, posts: Object.fromEntries(posts.filter((post) => used.has(post.slug)).map((post) => [post.slug, post.title])) };
}

export type VocabSummary = { terms: number; phrases: number };

export async function getVocabSummary(): Promise<VocabSummary> {
  "use cache";
  cacheLife("max");
  const { terms, phrases } = await buildAll();
  return { terms: terms.length, phrases: phrases.length };
}
