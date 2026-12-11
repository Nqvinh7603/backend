import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { parseQuiz } from "@/features/interview/server/parse";
import { stageOfPost } from "@/features/roadmap/stages";
import { defaultAccess, frontmatterStatus, type ContentLang, type ContentType, type StatusFields } from "../status";

// Nguồn nội dung cho lớp trạng thái: mọi bài và câu hỏi (cả hai ngôn ngữ) kèm trạng thái ghi trong frontmatter.
// Hôm nay là Markdown trong Git; muốn chuyển nội dung vào database thì viết một ContentSource khác (đọc bảng)
// rồi đổi `contentSource` bên dưới: proxy, route làm mới và danh mục quản trị chỉ biết tới interface này.
// quiz (câu hỏi): vị trí 0–3 của lựa chọn đúng trong câu trắc nghiệm, gửi kèm danh mục để API tự chấm bài Kiểm tra trình độ.
export type SourceItem = { type: ContentType; slug: string; lang: ContentLang; title: string; group: string; groupLabel: string; date?: string; frontmatter: StatusFields; level?: string; quiz?: number; order?: number };

export interface ContentSource {
  items(): Promise<SourceItem[]>;
}

const POSTS_DIR = process.env.CONTENT_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../../src/content/posts");
const INTERVIEW_DIR = process.env.INTERVIEW_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../../src/content/interview");
const LANGS: ContentLang[] = ["vi", "en"];

async function readPosts(lang: ContentLang): Promise<SourceItem[]> {
  const dir = path.join(/*turbopackIgnore: true*/ POSTS_DIR, lang);
  const files = (await fs.readdir(dir).catch(() => [] as string[])).filter((file) => /^[^_].*\.mdx?$/.test(file));
  const items = await Promise.all(
    files.map(async (file): Promise<SourceItem | null> => {
      const { data } = matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8"));
      if (data.draft) return null;
      const slug = file.replace(/\.mdx?$/, "");
      const stage = stageOfPost(slug);
      return { type: "post", slug, lang, title: String(data.title ?? slug), group: stage?.id ?? "other", groupLabel: stage?.title.vi ?? "Ngoài lộ trình", date: data.date ? new Date(data.date).toISOString() : undefined, frontmatter: frontmatterStatus(data) };
    }),
  );
  return items.filter((item): item is SourceItem => item !== null);
}

async function readQuestions(lang: ContentLang): Promise<SourceItem[]> {
  const root = path.join(/*turbopackIgnore: true*/ INTERVIEW_DIR, lang);
  const topics = (await fs.readdir(root, { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const lists = await Promise.all(
    topics.map(async (topic) => {
      const dir = path.join(/*turbopackIgnore: true*/ root, topic);
      const files = await fs.readdir(dir);
      const index = files.includes("_index.md") ? matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, "_index.md"), "utf8")).data : {};
      return Promise.all(
        files
          .filter((file) => /^[^_].*\.md$/.test(file))
          .map(async (file): Promise<SourceItem> => {
            const slug = file.replace(/\.md$/, "");
            const { data } = matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8"));
            const quiz = parseQuiz(data.quiz);
            return { type: "question", slug, lang, title: String(data.title ?? slug), group: topic, groupLabel: String(index.title ?? topic), frontmatter: frontmatterStatus(data), level: typeof data.level === "string" ? data.level : undefined, ...(quiz ? { quiz: quiz.answer } : {}), ...(Number.isInteger(data.order) && data.order >= 0 ? { order: data.order as number } : {}) };
          }),
      );
    }),
  );
  return lists.flat();
}

export const markdownSource: ContentSource = {
  async items() {
    const lists = await Promise.all(LANGS.flatMap((lang) => [readPosts(lang), readQuestions(lang)]));
    return lists.flat();
  },
};

export const contentSource: ContentSource = markdownSource;

// Đọc một lần mỗi tiến trình (nội dung đi theo bản build); lúc dev đọc lại sau 5 giây để sửa Markdown là thấy.
let cached: { at: number; items: Promise<SourceItem[]> } | null = null;
export function sourceItems(): Promise<SourceItem[]> {
  const isStale = process.env.NODE_ENV !== "production" && cached && Date.now() - cached.at > 5_000;
  if (!cached || isStale) {
    const items = contentSource.items();
    cached = { at: Date.now(), items };
    items.catch(() => (cached = null));
  }
  return cached.items;
}

export type CatalogEntry = { type: ContentType; slug: string; titleVi?: string; titleEn?: string; group: string; groupLabel: string; date?: string; status?: string; featured: boolean; publishAt?: string; access?: string; level?: string; quiz?: number; order?: number };

// Danh mục gửi cho API (bảng quản trị lọc và phân trang bằng SQL): một dòng mỗi mục, gộp hai ngôn ngữ.
// Trạng thái frontmatter lấy theo bản tiếng Việt, không có thì bản tiếng Anh. level (câu hỏi): thử thách hằng ngày cuối tuần chọn câu junior.
// quiz (câu hỏi): vị trí đáp án đúng, giống nhau ở hai ngôn ngữ (content.test.ts kiểm), để API chấm bài Kiểm tra trình độ.
// order (câu hỏi): thứ tự học trong chủ đề (frontmatter `order:`, dễ → khó), để Lộ trình ôn lấy câu theo đúng thứ tự.
export function toCatalog(items: SourceItem[]): { hash: string; entries: CatalogEntry[] } {
  const byKey = new Map<string, CatalogEntry>();
  const ordered = [...items].sort((a, b) => (a.lang === b.lang ? 0 : a.lang === "vi" ? -1 : 1));
  for (const item of ordered) {
    const key = `${item.type}:${item.slug}`;
    const entry = byKey.get(key) ?? { type: item.type, slug: item.slug, group: item.group, groupLabel: item.groupLabel, date: item.date, status: item.frontmatter.status ?? undefined, featured: Boolean(item.frontmatter.featured), publishAt: item.frontmatter.publishAt ?? undefined, access: item.frontmatter.access ?? defaultAccess(item.type), ...(item.level ? { level: item.level } : {}), ...(item.quiz !== undefined ? { quiz: item.quiz } : {}), ...(item.order !== undefined ? { order: item.order } : {}) };
    if (item.lang === "vi") entry.titleVi = item.title;
    else entry.titleEn = item.title;
    byKey.set(key, entry);
  }
  const entries = [...byKey.values()].sort((a, b) => `${a.type}:${a.slug}`.localeCompare(`${b.type}:${b.slug}`));
  const hash = createHash("sha256").update(JSON.stringify(entries)).digest("hex");
  return { hash, entries };
}
