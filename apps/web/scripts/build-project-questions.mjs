// "Câu sẽ bị hỏi" của Hồ sơ dự án: ánh xạ công nghệ → câu phỏng vấn, dựng từ frontmatter (thư mục chủ đề + tags) của
// src/content/interview/<vi|en> theo quy tắc `questions` trong src/features/projects/techs.ts. Ghi một JSON tĩnh:
//   src/features/projects/questions.generated.json
//     q:     { "<chủ đề>/<slug>": [tên vi, tên en, cấp j|m|s, truy cập f|p] }  chỉ câu có trong ít nhất một công nghệ
//     tech:  { "<mã công nghệ>": ["<chủ đề>/<slug>", …] }                     dễ trước khó, rồi theo thứ tự tác giả
//     story: năm câu "Kể về dự án" (behavioral), cùng thứ tự với sáu ô ở tab Kể dự án
// Chỉ tên câu, không đáp án (đáp án câu Pro vẫn do proxy chặn). Sửa nội dung hay quy tắc thì chạy lại:
//   node scripts/build-project-questions.mjs          ghi file
//   node scripts/build-project-questions.mjs --check  chỉ kiểm (thoát 1 khi file đã cũ); test projects/questions.test.ts cũng kiểm
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { STORY_QUESTION_KEYS } from "../src/features/projects/story-questions.ts";
import { TECHS } from "../src/features/projects/techs.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const INTERVIEW_DIR = path.join(here, "../../../src/content/interview");
export const OUTPUT_FILE = path.join(here, "../src/features/projects/questions.generated.json");

// Năm câu của tab Kể dự án (behavioral), theo thứ tự sáu ô (ô 1 và 2 cùng câu giới thiệu): src/features/projects/story-questions.ts.
export const STORY_QUESTIONS = STORY_QUESTION_KEYS.map((item) => item.key);

const LEVELS = { junior: "j", mid: "m", senior: "s" };
export const LEVEL_RANK = { j: 0, m: 1, s: 2 };

export function readLocale(locale) {
  const root = path.join(INTERVIEW_DIR, locale);
  const questions = new Map();
  for (const topic of fs.readdirSync(root).sort()) {
    const dir = path.join(root, topic);
    if (!fs.statSync(dir).isDirectory()) continue;
    // Tầng câu, cùng luật với server/catalog.ts: bộ mở rộng trong _index.md, từng câu đi ngược bộ bằng `tier: core | extended`.
    const sets = matter(fs.readFileSync(path.join(dir, "_index.md"), "utf8")).data.subtopics ?? [];
    const extendedSets = new Set(sets.filter((set) => set.tier === "extended").map((set) => set.id));
    for (const file of fs.readdirSync(dir).sort()) {
      if (!/^[^_].*\.md$/.test(file)) continue;
      const { data } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
      if (!LEVELS[data.level]) continue;
      const slug = file.slice(0, -3);
      questions.set(`${topic}/${slug}`, {
        topic,
        title: String(data.title ?? slug).replaceAll("`", ""),
        level: LEVELS[data.level],
        access: data.access === "free" ? "f" : "p",
        isMaxOnly: data.access === "max",
        isExtended: data.tier === "extended" || (data.tier !== "core" && extendedSets.has(data.subtopic)),
        order: Number(data.order ?? 999),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      });
    }
  }
  return questions;
}

export function buildProjectQuestions() {
  const vi = readLocale("vi");
  const en = readLocale("en");
  const tech = {};
  const used = new Set(STORY_QUESTIONS);
  for (const { id, questions: rules } of TECHS) {
    if (!rules) continue;
    const topics = new Set(rules.topics ?? []);
    const tags = new Set(rules.tags ?? []);
    const keys = [...vi.entries()]
      .filter(([, q]) => q.topic !== "behavioral" && (topics.has(q.topic) || q.tags.some((t) => tags.has(t))))
      .sort(([ka, a], [kb, b]) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.order - b.order || (ka < kb ? -1 : ka > kb ? 1 : 0))
      .map(([key]) => key);
    if (keys.length === 0) continue;
    tech[id] = keys;
    for (const key of keys) used.add(key);
  }
  const q = {};
  for (const key of [...used].sort()) {
    const item = vi.get(key);
    if (!item) throw new Error(`build-project-questions: không có câu ${key}`);
    q[key] = [item.title, en.get(key)?.title ?? item.title, item.level, item.access];
  }
  return { q, tech, story: STORY_QUESTIONS };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const json = `${JSON.stringify(buildProjectQuestions())}\n`;
  if (process.argv.includes("--check")) {
    const current = fs.existsSync(OUTPUT_FILE) ? fs.readFileSync(OUTPUT_FILE, "utf8") : "";
    if (current !== json) {
      console.error("questions.generated.json đã cũ: chạy node scripts/build-project-questions.mjs");
      process.exit(1);
    }
  } else {
    fs.writeFileSync(OUTPUT_FILE, json);
    const data = JSON.parse(json);
    console.log(`projects/questions.generated.json: ${Object.keys(data.q).length} câu, ${Object.keys(data.tech).length} công nghệ`);
  }
}
