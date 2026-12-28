import "server-only";
import { getPosts } from "@/features/posts/server/content";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { localePath, type Locale } from "@/lib/i18n";
import { learnStages } from "@shared/data/learn";
import { nextStages } from "@shared/data/roadmap-next";
import { learnStrings } from "../strings";
import { FROM_ROADMAP, PATH_HOME, type NextStageInfo, type StepPlace } from "../types";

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
      return [{ kind: isPost ? ("post" as const) : ("exercise" as const), slug, title: item.title, note: step.note[locale], minutes: item.minutes, href: localePath(locale, isPost ? `/posts/${slug}/` : `/practice/${slug}/`) + FROM_ROADMAP, isPro: item.access === "pro" || item.access === "pro_only" }];
    }),
  }));
}

// Bài viết hay bài tập này là bước mấy của chặng nào (chặng 8 tới 13), bước sau là gì. Không thuộc chặng nào: null.
export async function stepPlaceOf(locale: Locale, step: { post: string } | { exercise: string }): Promise<StepPlace | null> {
  const [kind, slug] = "post" in step ? (["post", step.post] as const) : (["exercise", step.exercise] as const);
  const stages = await getNextStages(locale);
  const at = stages.findIndex((stage) => stage.steps.some((item) => item.kind === kind && item.slug === slug));
  if (at === -1) return null;
  const { steps, id, number, title } = stages[at];
  const index = steps.findIndex((item) => item.kind === kind && item.slug === slug);
  const after = stages[at + 1];
  const next = steps[index + 1] ?? after?.steps[0];
  const isLast = index === steps.length - 1;
  const stageHref = (stageId: string) => localePath(locale, `${PATH_HOME}#${stageId}`);
  return {
    stage: { number, title, href: stageHref(id) },
    index,
    steps: steps.map(({ kind, slug, title, href, isPro }) => ({ kind, slug, title, href, isPro })),
    prev: steps[index - 1] && { kind: steps[index - 1].kind, slug: steps[index - 1].slug, title: steps[index - 1].title, href: steps[index - 1].href },
    next: next && { title: next.title, note: next.note, href: next.href },
    nextStage: isLast && after ? { number: after.number, title: after.title, href: stageHref(after.id) } : undefined,
  };
}

// Thanh trên của màn làm bài tập khi mở từ Lộ trình: về chặng, bước mấy, sang bước sau.
export async function stepNavOf(locale: Locale, exercise: string) {
  const place = await stepPlaceOf(locale, { exercise });
  if (!place) return undefined;
  const text = learnStrings(locale).path;
  return { listHref: place.stage.href, listLabel: `${text.stage(place.stage.number)}: ${place.stage.title}`, position: text.step(place.index + 1, place.steps.length), next: place.next && { href: place.next.href, title: place.next.title } };
}
