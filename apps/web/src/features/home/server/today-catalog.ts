import "server-only";
import { startersFor, type Level as WelcomeLevel } from "@/features/activation/welcome";
import type { QuestionCard, QuestionLevel } from "@/features/interview/deck";
import { getQuestionDeck } from "@/features/interview/server/catalog";
import { labAccess } from "@/features/labs/access";
import { getAllLabs } from "@/features/labs/server/labs";
import { getPosts, type PostMeta } from "@/features/posts/server/content";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { stages } from "@/features/roadmap/stages";
import { orderedFlows } from "@/features/simulations/layout";
import { progressKey } from "@/features/sql-practice/attempts";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import type { Locale } from "@/lib/i18n";
import type { TodayCatalog } from "../today-task";

const WELCOME_LEVEL: Record<QuestionLevel, WelcomeLevel> = { junior: "junior", mid: "middle", senior: "senior" };
const FREE_PER_LEVEL = 12;
const PRO_PER_LEVEL = 24;
const SIMULATION_MINUTES = 4;
const LAB_MINUTES = 60;

const EASIER: Record<QuestionLevel, QuestionLevel[]> = { junior: [], mid: ["junior"], senior: ["mid", "junior"] };

// Câu của một level: câu free, câu Pro của chính level đó, rồi câu free của level thấp hơn gần nhất (kho chưa có câu Senior free,
// nên Senior chưa có Pro nhận câu Middle, không phải câu Junior đầu tiên). Không có câu chỉ dành cho Max.
export function levelQuestions(deck: QuestionCard[], level: QuestionLevel): TodayCatalog["questions"][QuestionLevel] {
  const freeOf = (wanted: QuestionLevel) => deck.filter((card) => card.access === "free" && card.level === wanted).slice(0, FREE_PER_LEVEL);
  const pro = deck.filter((card) => card.access !== "free" && !card.max && card.level === level).slice(0, PRO_PER_LEVEL);
  return [...freeOf(level), ...pro, ...EASIER[level].flatMap(freeOf)].map(({ id, title, href, access }) => ({ id, title, href, access }));
}

// Bài trong lộ trình đi trước, đúng thứ tự học; bài ngoài lộ trình đứng sau (chỉ để nhận ra bài đang đọc dở).
export function orderPosts(posts: PostMeta[]): TodayCatalog["posts"] {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const levels = new Map<string, QuestionLevel>();
  for (const stage of stages) for (const node of stage.nodes) for (const slug of node.posts) if (!levels.has(slug)) levels.set(slug, stage.level);
  const slugs = [...new Set([...levels.keys(), ...bySlug.keys()])];
  return slugs.flatMap((slug) => {
    const post = bySlug.get(slug);
    return post ? [{ id: slug, title: post.title, minutes: post.minutes, access: post.access ?? "free", level: levels.get(slug) ?? post.level ?? "senior" }] : [];
  });
}

const slugOf = (path: string) => path.split("/").filter(Boolean).at(-1)!;

function starterIds(level: QuestionLevel) {
  const starters = startersFor(WELCOME_LEVEL[level]);
  const idOf = (key: "code" | "simulation") => slugOf(starters.find((starter) => starter.key === key)!.path);
  return { exercise: idOf("code"), simulation: idOf("simulation") };
}

// Mục lục cho thẻ "Việc hôm nay" (today-task.ts): chỉ tên, số phút và quyền mở, không có nội dung.
export async function getTodayCatalog(locale: Locale): Promise<TodayCatalog> {
  const [deck, posts, exercises, labs] = await Promise.all([getQuestionDeck(locale), getPosts(locale), getPracticeSummaries(locale), getAllLabs(locale)]);
  return {
    questions: { junior: levelQuestions(deck, "junior"), mid: levelQuestions(deck, "mid"), senior: levelQuestions(deck, "senior") },
    posts: orderPosts(posts),
    exercises: exercises.map(({ slug, title, minutes, access }) => ({ id: slug, title, minutes, access })),
    sql: getSqlExercises(locale).map(({ slug, title, minutes, access }) => ({ id: progressKey(slug), title, minutes, access })),
    simulations: orderedFlows.map((flow) => ({ id: flow.id, title: flow.title[locale], minutes: SIMULATION_MINUTES, access: "free", total: flow.steps.length })),
    labs: labs.map((lab) => ({ id: lab.slug, title: lab.title, minutes: LAB_MINUTES, access: labAccess(lab.slug), total: lab.steps.length })),
    starters: { junior: starterIds("junior"), mid: starterIds("mid"), senior: starterIds("senior") },
  };
}
