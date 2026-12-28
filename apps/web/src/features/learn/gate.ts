import { isFreeLesson, learnLessons } from "@shared/data/learn";

const slugs = new Set(learnLessons.map((lesson) => lesson.slug));
const VARIANTS = new Set(["index", "teaser"]);

// /learn/<slug> (path đã qua normalizeGatePath) và hai biến thể của nó: /index (file .rsc / .txt của Next) và /teaser (route nội bộ).
export function lessonTarget(normalizedPath: string): { slug: string; isPro: boolean; isTeaser: boolean } | null {
  const [root, slug, variant, ...rest] = normalizedPath.split("/").filter(Boolean);
  if (root !== "learn" || !slug || !slugs.has(slug) || rest.length > 0 || (variant && !VARIANTS.has(variant))) return null;
  return { slug, isPro: !isFreeLesson(slug), isTeaser: variant === "teaser" };
}
