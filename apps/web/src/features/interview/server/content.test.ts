import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { parseContributor } from "@/features/contribute/program";
import { isLevel, parseQuiz, splitSections } from "./parse";

// Kiểm nội dung bộ câu hỏi (src/content/interview): đủ hai ngôn ngữ, slug duy nhất toàn bộ, đủ ba mục, liên kết không gãy.
const ROOT = path.join(__dirname, "../../../../../../src/content/interview");
const POSTS = path.join(__dirname, "../../../../../../src/content/posts/vi");

type Entry = { topic: string; slug: string; data: Record<string, unknown>; content: string };

function read(locale: string): Entry[] {
  const dir = path.join(ROOT, locale);
  return fs.readdirSync(dir).flatMap((topic) =>
    fs
      .readdirSync(path.join(dir, topic))
      .filter((file) => /^[^_].*\.md$/.test(file))
      .map((file) => {
        const { data, content } = matter(fs.readFileSync(path.join(dir, topic, file), "utf8"));
        return { topic, slug: file.slice(0, -3), data, content };
      }),
  );
}

const vi = read("vi");
const en = read("en");
// Chủ đề đã viết lại theo chuẩn "cô đọng cho người mất gốc" (README "Cách viết đáp án", 03/12/2026): `concise: true` trong
// _index.md (vi) của chủ đề. Cờ nằm ở từng chủ đề để nhiều PR viết lại song song không sửa chung một dòng.
const CONCISE_TOPICS = new Set(
  fs.readdirSync(path.join(ROOT, "vi")).filter((topic) => {
    const index = path.join(ROOT, "vi", topic, "_index.md");
    return fs.existsSync(index) && matter(fs.readFileSync(index, "utf8")).data.concise === true;
  }),
);
const wordCount = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
// Bỏ khối code / mermaid: chữ người đọc phải đọc, như count-words.mjs (cột visible). Thẻ chốt bỏ thêm bảng (hình của thẻ).
const stripCode = (markdown: string) => markdown.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, "");
const stripFigures = (markdown: string) =>
  stripCode(markdown)
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("|"))
    .join("\n");

const posts = new Set(fs.readdirSync(POSTS).map((file) => file.replace(/\.mdx?$/, "")));

describe("interview knowledge base content", () => {
  it("Given the vi and en trees, Then they hold exactly the same topic/slug pairs", () => {
    const key = (entry: Entry) => `${entry.topic}/${entry.slug}`;
    expect(en.map(key).sort()).toEqual(vi.map(key).sort());
    expect(vi.length).toBeGreaterThan(0);
  });

  it("Given every question, Then its slug is unique across all topics (progress ids are kb-<slug>)", () => {
    const seen = new Map<string, string>();
    for (const entry of vi) {
      expect(seen.get(entry.slug), `${entry.slug} in ${entry.topic} and ${seen.get(entry.slug)}`).toBeUndefined();
      seen.set(entry.slug, entry.topic);
    }
  });

  it("Given every question in both languages, Then frontmatter is valid and the three answer sections are filled", () => {
    for (const entry of [...vi, ...en]) {
      const where = `${entry.topic}/${entry.slug}`;
      expect(typeof entry.data.title === "string" && entry.data.title.trim().endsWith("?"), `${where} title`).toBe(true);
      expect(isLevel(entry.data.level), `${where} level`).toBe(true);
      expect(Number.isInteger(entry.data.order), `${where} order`).toBe(true);
      const sections = splitSections(entry.content);
      expect(sections.short && sections.details && sections.tips, `${where} sections`).toBeTruthy();
      // Chương trình đóng góp: `contributor:` nếu có là tên 1–60 ký tự (features/contribute/program.ts đọc nó).
      if (entry.data.contributor !== undefined) expect(parseContributor(entry.data.contributor), `${where} contributor`).toBe(String(entry.data.contributor).trim());
    }
  });

  it("Given related questions and posts, Then every link points to something that exists", () => {
    const slugs = new Set(vi.map((entry) => entry.slug));
    for (const entry of vi) {
      for (const related of (entry.data.related as string[] | undefined) ?? []) expect(slugs.has(related), `${entry.slug} related ${related}`).toBe(true);
      for (const post of (entry.data.posts as string[] | undefined) ?? []) expect(posts.has(post), `${entry.slug} post ${post}`).toBe(true);
    }
  });

  // Câu trùng ý giữ giải thích đầy đủ ở một chỗ, chỗ kia một câu tóm + link trong thân (30/11/2026).
  it("Given links to other questions inside answers, Then each points to an existing question at its current topic, en under /en", () => {
    const topicOf = new Map(vi.map((entry) => [entry.slug, entry.topic]));
    for (const [locale, entries] of [["vi", vi], ["en", en]] as const) {
      for (const entry of entries) {
        for (const match of entry.content.matchAll(/\]\(((?:\/en)?)\/interview\/([a-z0-9-]+)\/([a-z0-9-]+)\/\)/g)) {
          const [, prefix, topic, slug] = match;
          const where = `${locale}/${entry.topic}/${entry.slug} → ${match[1]}/interview/${topic}/${slug}/`;
          expect(prefix, `${where} locale prefix`).toBe(locale === "en" ? "/en" : "");
          expect(topicOf.get(slug), where).toBe(topic);
        }
      }
    }
  });

  it("Given the questions, Then none mentions course material or the source posts", () => {
    for (const entry of [...vi, ...en]) expect(/\b(slides?|ronin|hỏi dân it)\b/i.test(entry.content), `${entry.topic}/${entry.slug}`).toBe(false);
  });

  it("Given each topic, Then it has an _index.md with a title and description in both languages", () => {
    for (const locale of ["vi", "en"]) {
      for (const topic of fs.readdirSync(path.join(ROOT, locale))) {
        const { data } = matter(fs.readFileSync(path.join(ROOT, locale, topic, "_index.md"), "utf8"));
        expect(Boolean(data.title && data.description), `${locale}/${topic}`).toBe(true);
      }
    }
  });

  // Chủ đề con (bộ câu): _index.md liệt kê subtopics (id, title, description), mỗi câu ghi `subtopic:` trỏ tới một id trong đó.
  const subtopicsOf = (locale: string, topic: string) => {
    const { data } = matter(fs.readFileSync(path.join(ROOT, locale, topic, "_index.md"), "utf8"));
    return (Array.isArray(data.subtopics) ? data.subtopics : []) as { id?: string; title?: string; description?: string }[];
  };

  it("Given each topic, Then its _index.md lists subtopics with the same ids in both languages, each titled and described", () => {
    for (const topic of fs.readdirSync(path.join(ROOT, "vi"))) {
      const [viSubs, enSubs] = [subtopicsOf("vi", topic), subtopicsOf("en", topic)];
      expect(viSubs.length, `${topic} has subtopics`).toBeGreaterThan(1);
      expect(enSubs.map((sub) => sub.id), `${topic} en ids`).toEqual(viSubs.map((sub) => sub.id));
      for (const sub of [...viSubs, ...enSubs]) expect(Boolean(sub.id && sub.title && sub.description), `${topic}/${sub.id}`).toBe(true);
    }
  });

  it("Given every question, When grouped into subtopics, Then it names a declared subtopic, the same in both languages, and no subtopic is empty", () => {
    const enBySlug = new Map(en.map((entry) => [entry.slug, entry]));
    for (const topic of fs.readdirSync(path.join(ROOT, "vi"))) {
      const ids = subtopicsOf("vi", topic).map((sub) => sub.id);
      const used = new Set<unknown>();
      for (const entry of vi.filter((item) => item.topic === topic)) {
        expect(ids, `${topic}/${entry.slug} subtopic ${String(entry.data.subtopic)}`).toContain(entry.data.subtopic);
        expect(enBySlug.get(entry.slug)?.data.subtopic, `${entry.slug} en subtopic`).toBe(entry.data.subtopic);
        used.add(entry.data.subtopic);
      }
      for (const id of ids) expect(used.has(id), `${topic}/${id} is empty`).toBe(true);
    }
  });

  // Chủ dự án 30/11/2026: "phải đi từ từ". Trong một bộ câu, theo `order`, cấp độ không bao giờ lùi (Junior → Middle → Senior).
  it("Given each subtopic in order, Then levels never step back from senior to mid or from mid to junior", () => {
    const rank = { junior: 0, mid: 1, senior: 2 } as Record<string, number>;
    for (const topic of fs.readdirSync(path.join(ROOT, "vi"))) {
      for (const { id } of subtopicsOf("vi", topic)) {
        const levels = vi
          .filter((entry) => entry.topic === topic && entry.data.subtopic === id)
          .sort((a, b) => Number(a.data.order) - Number(b.data.order))
          .map((entry) => rank[String(entry.data.level)]);
        expect(levels, `${topic}/${id}`).toEqual([...levels].sort((a, b) => a - b));
      }
    }
  });
  // Thẻ chốt (README "Thẻ chốt", 01/12/2026): Trả lời ngắn = 1–2 câu + đúng một hình (sơ đồ mermaid hoặc bảng) + "3 ý phải nói".
  // Tóm tắt ở cuối bài đã lên thẻ chốt nên không còn mục đó.
  it("Given every question in both languages, Then its short answer is a key card: one visual and exactly three points, and no Summary section remains", () => {
    const label = { vi: "**3 ý phải nói:**", en: "**3 points to say:**" } as const;
    const summary = { vi: /^## Tóm tắt\s*$/m, en: /^## Summary\s*$/m } as const;
    const problems: string[] = [];
    for (const [locale, entries] of [["vi", vi], ["en", en]] as const) {
      for (const entry of entries) {
        const id = `${locale}/${entry.topic}/${entry.slug}`;
        const { short } = splitSections(entry.content);
        const parts = short.split(label[locale]);
        const mermaid = (short.match(/^```mermaid$/gm) ?? []).length;
        const table = /^\|/m.test(parts[0] ?? "") ? 1 : 0;
        const points = (parts[1] ?? "").trim().split("\n").filter((line) => line.trim());
        if (parts.length !== 2) problems.push(`${id}: needs one ${label[locale]}`);
        else if (points.map((line) => line.slice(0, 3)).join(",") !== "1. ,2. ,3. ") problems.push(`${id}: needs exactly three points 1. 2. 3.`);
        if (mermaid + table !== 1) problems.push(`${id}: needs exactly one visual (mermaid or table), found ${mermaid + table}`);
        if (summary[locale].test(entry.content)) problems.push(`${id}: Summary section should be gone`);
      }
    }
    expect(problems).toEqual([]);
  });
  it("Given every question in both languages, Then it has one quiz: 4 distinct short options, the same correct index in vi and en, and a short why", () => {
    const problems: string[] = [];
    const enBy = new Map(en.map((entry) => [`${entry.topic}/${entry.slug}`, entry]));
    for (const entry of vi) {
      const id = `${entry.topic}/${entry.slug}`;
      const pair = [["vi", parseQuiz(entry.data.quiz)], ["en", parseQuiz(enBy.get(id)?.data.quiz)]] as const;
      for (const [locale, quiz] of pair) {
        if (!quiz) {
          problems.push(`${locale}/${id}: missing or malformed quiz (question, 4 distinct options, answer 0–3, why)`);
          continue;
        }
        if (quiz.question.length > 200) problems.push(`${locale}/${id}: quiz question over 200 chars`);
        if (quiz.options.some((option) => option.length > 140)) problems.push(`${locale}/${id}: an option is over 140 chars`);
        if (quiz.why.length > 320) problems.push(`${locale}/${id}: why over 320 chars`);
        const hasWrong = "wrong" in ((locale === "vi" ? entry : enBy.get(id)!).data.quiz as object);
        if (hasWrong && !quiz.wrong) problems.push(`${locale}/${id}: wrong needs exactly 3 lines, one per wrong option`);
        if (quiz.wrong?.some((line) => line.length > 160)) problems.push(`${locale}/${id}: a wrong line is over 160 chars`);
      }
      if (Boolean(pair[0][1]?.wrong) !== Boolean(pair[1][1]?.wrong)) problems.push(`${id}: wrong is only in one language`);
      if (pair[0][1] && pair[1][1] && pair[0][1].answer !== pair[1][1].answer) problems.push(`${id}: vi and en mark different correct options`);
    }
    expect(problems).toEqual([]);
  });

  // Chuẩn "cô đọng cho người mất gốc" (README, 03/12/2026): chủ đề nào đã viết lại thì vào CONCISE_TOPICS và phải giữ giới hạn.
  it("Given the topics rewritten for beginners, Then each question stays short: small key card, 2–4 sections, 2–3 follow-ups and a trap, no deep blocks", () => {
    const limits = { vi: { card: 60, visible: 300, trap: "**Bẫy:**" }, en: { card: 70, visible: 330, trap: "**Trap:**" } } as const;
    const problems: string[] = [];
    for (const [locale, entries] of [["vi", vi], ["en", en]] as const) {
      const limit = limits[locale];
      for (const entry of entries.filter((item) => CONCISE_TOPICS.has(item.topic))) {
        const id = `${locale}/${entry.topic}/${entry.slug}`;
        const { short, tips } = splitSections(entry.content);
        const card = wordCount(stripFigures(short));
        const visible = wordCount(stripCode(entry.content));
        const sections = (entry.content.match(/^## \d+\. /gm) ?? []).length;
        const bullets = tips.split("\n").filter((line) => line.startsWith("- "));
        const traps = bullets.filter((line) => line.startsWith(`- ${limit.trap}`)).length;
        if (card > limit.card) problems.push(`${id}: key card ${card} words > ${limit.card}`);
        if (visible > limit.visible) problems.push(`${id}: ${visible} visible words > ${limit.visible}`);
        if (sections < 2 || sections > 4) problems.push(`${id}: ${sections} numbered sections, want 2–4`);
        if (/^:{4,}deep\b/m.test(entry.content)) problems.push(`${id}: ::::deep is not used in concise topics`);
        if (traps !== 1 || bullets.length - traps < 2 || bullets.length - traps > 3) problems.push(`${id}: want 2–3 follow-ups and one trap, got ${bullets.length - traps} + ${traps}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("Given the quizzes of a topic, Then the correct option is not stuck in one position (at most half of them)", () => {
    const byTopic = new Map<string, number[]>();
    for (const entry of vi) {
      const quiz = parseQuiz(entry.data.quiz);
      if (quiz) byTopic.set(entry.topic, [...(byTopic.get(entry.topic) ?? []), quiz.answer]);
    }
    const problems: string[] = [];
    for (const [topic, answers] of byTopic) {
      for (let slot = 0; slot < 4; slot++) {
        const count = answers.filter((answer) => answer === slot).length;
        if (answers.length >= 8 && count > answers.length / 2) problems.push(`${topic}: ${count}/${answers.length} answers at position ${slot}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
