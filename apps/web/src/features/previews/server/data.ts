import "server-only";
import { archCategories } from "@shared/data/architecture";
import { getPostInterviewLinks } from "@/features/interview/server/catalog";
import { labAccess, type LabAccess } from "@/features/labs/access";
import { getAllLabs, getLabPhases, getRenderedLab } from "@/features/labs/server/labs";
import { getPracticeExercises, getPracticeStarter } from "@/features/practice/server/catalog";
import { getPosts } from "@/features/posts/server/content";
import { orderedFlows, placeFlow, toneOf, type Tone } from "@/features/simulations/layout";
import { getSqlExercise, getSqlExercises, getSqlSamples, getSqlSchema } from "@/features/sql-practice/server/catalog";
import type { SqlSample, SqlTable } from "@/features/sql-practice/types";
import type { Locale } from "@/lib/i18n";
import { oneLine } from "../summary";

// Dữ liệu của bản xem trước cho khách (và máy tìm kiếm): CHỈ những gì trang xem trước được phép hiện. Trang xem trước
// chỉ đọc từ đây, nên mọi thứ không có trong các kiểu dưới đây (bước sau bước thứ PREVIEW_STEPS, nhật ký, lời giải,
// gợi ý, kết quả đúng, test, code mẫu của bài Pro, các bước / câu hỏi của lab) không thể lọt vào HTML hay RSC.
// Bài pro_only (khó nhất, chỉ Pro, không lượt thử): chỉ tên, độ khó, thẻ và một dòng tóm tắt (summary); không đề, không
// code mẫu, không bảng dữ liệu, không nhiệm vụ lab. data.test.ts kiểm điều đó cho mọi luồng và mọi bài.

export const PREVIEW_STEPS = 3;

// labelEn: tên tiếng Anh của khối, chỉ để chọn logo / icon (node-icons.ts).
export type DiagramNode = { id: string; label: string; labelEn: string; sub?: string; x: number; y: number };
export type DiagramEdge = { key: string; x1: number; y1: number; x2: number; y2: number; isAsync: boolean };
export type FlowPreview = {
  id: string;
  title: string;
  level: "mid" | "senior";
  category: string;
  summary: string;
  totalSteps: number;
  steps: { number: number; text: string; from: string; to: string; tone: Tone }[];
  diagram: { width: number; height: number; nodes: DiagramNode[]; edges: DiagramEdge[] };
  posts: { title: string; path: string }[];
  questions: { title: string; href: string }[];
  index: number;
  total: number;
};

export async function getFlowPreview(locale: Locale, id: string): Promise<FlowPreview | null> {
  const index = orderedFlows.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const flow = orderedFlows[index];
  const layout = placeFlow(flow);
  const label = (nodeId: string) => layout.byId.get(nodeId)?.label[locale] ?? nodeId;
  const asyncEdges = new Set(flow.steps.filter((step) => step.kind === "async").map((step) => `${step.from}>${step.to}`));
  const [posts, links] = await Promise.all([getPosts(locale), getPostInterviewLinks(locale, flow.post, 4)]);
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  return {
    id: flow.id,
    title: flow.title[locale],
    level: flow.level,
    category: archCategories[flow.category][locale],
    summary: flow.takeaway[locale],
    totalSteps: flow.steps.length,
    steps: flow.steps.slice(0, PREVIEW_STEPS).map((step, number) => ({ number: number + 1, text: step.text[locale], from: label(step.from), to: label(step.to), tone: toneOf(step) })),
    diagram: {
      width: layout.width,
      height: layout.height,
      nodes: layout.nodes.map((node) => ({ id: node.id, label: node.label[locale], labelEn: node.label.en, sub: node.sub, x: node.x, y: node.y })),
      edges: [...layout.edges.values()].map((edge) => ({ ...edge, isAsync: asyncEdges.has(edge.key) })),
    },
    posts: [flow.post, ...(flow.also ?? [])].flatMap((slug) => {
      const post = bySlug.get(slug);
      return post ? [{ title: post.title, path: `/posts/${slug}/` }] : [];
    }),
    questions: links.questions.map((question) => ({ title: question.title, href: question.href })),
    index,
    total: orderedFlows.length,
  };
}

export type CodePreview = {
  slug: string;
  title: string;
  kind: "write" | "fix-ai";
  difficulty: "easy" | "medium" | "hard";
  minutes: number;
  topic: string;
  access: "free" | "pro" | "pro_only";
  // Một dòng tóm tắt (≤ 160 ký tự, đoạn đầu của đề): mô tả SEO, và là phần duy nhất của đề ở bài pro_only.
  summary: string;
  // Đề và lời AI: bài pro_only thì null.
  statement: string | null;
  aiClaim: string | null;
  // Code mẫu chỉ cho bài free; bài Pro: null.
  starter: string | null;
};

export async function getCodePreview(locale: Locale, slug: string): Promise<CodePreview | null> {
  const exercise = (await getPracticeExercises(locale)).find((item) => item.slug === slug);
  if (!exercise) return null;
  const starter = exercise.access === "free" ? await getPracticeStarter(slug) : null;
  const { title, kind, difficulty, minutes, topic, access, statement, aiClaim } = exercise;
  const isOpen = access !== "pro_only";
  return { slug, title, kind, difficulty, minutes, topic, access, summary: oneLine(statement), statement: isOpen ? statement : null, aiClaim: isOpen ? aiClaim : null, starter };
}

export type SqlPreview = {
  slug: string;
  title: string;
  kind: "write" | "fix";
  difficulty: "easy" | "medium" | "hard";
  minutes: number;
  access: "free" | "pro" | "pro_only";
  // Một dòng tóm tắt (đoạn đầu của đề); bài pro_only: phần duy nhất của đề.
  summary: string;
  // Đề: bài pro_only thì null.
  prompt: string | null;
  // Bảng của bài (cột, kiểu) và vài dòng mẫu: phần công khai của bộ dữ liệu (bài pro_only: rỗng).
  tables: { table: SqlTable; sample: SqlSample | null }[];
  // Code mẫu chỉ cho bài free; bài Pro: null.
  starter: string | null;
};

export function getSqlPreview(locale: Locale, slug: string): SqlPreview | null {
  const exercise = getSqlExercise(locale, slug);
  if (!exercise) return null;
  const schema = getSqlSchema();
  const samples = getSqlSamples();
  const tables = exercise.tables.flatMap((name) => {
    const table = schema.find((item) => item.name === name);
    return table ? [{ table, sample: samples[name] ?? null }] : [];
  });
  const { title, kind, difficulty, minutes, access, prompt } = exercise;
  const isOpen = access !== "pro_only";
  return { slug, title, kind, difficulty, minutes, access, summary: oneLine(prompt), prompt: isOpen ? prompt : null, tables: isOpen ? tables : [], starter: access === "free" ? exercise.starter : null };
}

export function getSqlPreviewSlugs(locale: Locale) {
  return getSqlExercises(locale).map((item) => item.slug);
}

export type LabPreview = {
  slug: string;
  title: string;
  number: number;
  total: number;
  phase: { number: number; title: string } | null;
  access: LabAccess;
  // Một dòng tóm tắt của nhiệm vụ; bài pro_only: phần duy nhất của nhiệm vụ.
  summary: string;
  // Nhiệm vụ (HTML đã render) chỉ khi bài nguồn công khai và bài không phải pro_only; còn lại: null.
  task: string | null;
  stepCount: number;
  postPath: string | null;
};

export async function getLabPreview(locale: Locale, slug: string): Promise<LabPreview | null> {
  const labs = await getAllLabs(locale);
  const lab = labs.find((item) => item.slug === slug);
  if (!lab) return null;
  const [phases, rendered, posts] = await Promise.all([getLabPhases(locale), getRenderedLab(locale, slug), getPosts(locale)]);
  const phase = phases.find((item) => item.id === lab.phaseId);
  const isPublic = posts.some((post) => post.slug === slug && post.status !== "members");
  const access = labAccess(slug);
  return {
    slug,
    title: lab.title,
    number: lab.number,
    total: labs.length,
    phase: phase ? { number: phase.number, title: phase.title } : null,
    access,
    summary: oneLine(lab.task),
    task: isPublic && access !== "pro_only" ? (rendered?.task ?? null) : null,
    stepCount: lab.steps.length,
    postPath: isPublic ? `/posts/${slug}/` : null,
  };
}
