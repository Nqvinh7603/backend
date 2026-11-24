import "server-only";
import { cacheLife } from "next/cache";
import { getPostsWithBody } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import type { Locale } from "@/lib/i18n";
import { PROJECT_INTRO_SLUG, projectPhases } from "@shared/data/project";
import { parseLab, plainStep } from "./parse";

// Bài tập: các khối "Tự tay làm" (::::lab) theo chặng của dự án MiniWallet (src/data/project.ts), đánh số liên tục.

export type LabSummary = { slug: string; number: number; title: string; task: string; steps: string[]; phaseId: string };
export type LabPhase = { id: string; number: number; title: string; goal: string; stack: string; labs: LabSummary[] };

export async function getLabPhases(locale: Locale): Promise<LabPhase[]> {
  "use cache";
  cacheLife("max");
  const posts = new Map((await getPostsWithBody(locale)).map((post) => [post.slug, post]));
  let number = 0;
  return projectPhases.map((phase, index) => ({
    id: phase.id,
    number: index,
    title: phase.title[locale],
    goal: phase.goal[locale],
    stack: phase.stack,
    labs: phase.labs.flatMap((slug) => {
      const post = posts.get(slug);
      const lab = post && parseLab(post.body);
      if (!post || !lab) return [];
      number++;
      return [{ slug, number, title: post.title, task: plainStep(lab.task), steps: lab.steps.map(plainStep), phaseId: phase.id }];
    }),
  }));
}

export async function getAllLabs(locale: Locale) {
  return (await getLabPhases(locale)).flatMap((phase) => phase.labs);
}

export type RenderedLab = { task: string; writeYourself?: string; steps: string[]; expected?: string; breakIt?: string; questions: string[] };

const html = async (markdown?: string) => (markdown ? (await renderMarkdown(markdown)).html : undefined);

export async function getRenderedLab(locale: Locale, slug: string): Promise<RenderedLab | undefined> {
  "use cache";
  cacheLife("max");
  const post = (await getPostsWithBody(locale)).find((item) => item.slug === slug);
  const lab = post && parseLab(post.body);
  if (!lab) return undefined;
  const [task, writeYourself, steps, expected, breakIt, questions] = await Promise.all([
    html(lab.task),
    html(lab.writeYourself),
    Promise.all(lab.steps.map(async (step) => (await html(step)) ?? "")),
    html(lab.expected),
    html(lab.breakIt),
    Promise.all(lab.questions.map(async (question) => (await html(question)) ?? "")),
  ]);
  return { task: task ?? "", writeYourself, steps, expected, breakIt, questions };
}

export { PROJECT_INTRO_SLUG };
