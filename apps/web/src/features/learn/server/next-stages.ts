import "server-only";
import { getPosts } from "@/features/posts/server/content";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { localePath, type Locale } from "@/lib/i18n";
import { learnStages } from "@shared/data/learn";
import { nextStages } from "@shared/data/roadmap-next";
import type { NextStageInfo } from "../types";

// Phần sau của lộ trình: tên, số phút và quyền đọc lấy từ chính bài viết và bài tập. Bài bị gỡ thì bước đó tự mất.
export async function getNextStages(locale: Locale): Promise<NextStageInfo[]> {
  const [posts, exercises] = await Promise.all([getPosts(locale), getPracticeSummaries(locale)]);
  return nextStages.map((stage, index) => ({
    id: stage.id,
    number: learnStages.length + index + 1,
    title: stage.title[locale],
    outcome: stage.outcome[locale],
    why: stage.why[locale],
    questionsHref: localePath(locale, `/interview/${stage.topic}/`),
    steps: stage.steps.flatMap((step) => {
      const isPost = "post" in step;
      const slug = isPost ? step.post : step.exercise;
      const item = (isPost ? posts : exercises).find((candidate) => candidate.slug === slug);
      if (!item) return [];
      return [{ kind: isPost ? ("post" as const) : ("exercise" as const), slug, title: item.title, note: step.note[locale], minutes: item.minutes, href: localePath(locale, isPost ? `/posts/${slug}/` : `/practice/${slug}/`), isPro: item.access === "pro" || item.access === "pro_only" }];
    }),
  }));
}
