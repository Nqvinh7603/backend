// "Dán JD, ra lịch ôn" (/jd/): ánh xạ kỹ năng → câu phỏng vấn, dựng từ frontmatter (thư mục chủ đề + tags) của
// src/content/interview/<vi|en> theo quy tắc `questions` trong src/features/jd/skills.ts. Ghi một JSON tĩnh:
//   src/features/jd/questions.generated.json
//     q:     { "<chủ đề>/<slug>": [tên vi, tên en, cấp j|m|s, truy cập f|p, "x" nếu là câu mở rộng] }  chỉ câu có trong ít nhất một kỹ năng
//     skill: { "<mã kỹ năng>": ["<chủ đề>/<slug>", …] }                       dễ trước khó, rồi theo thứ tự tác giả
//     senior: { "<mã kỹ năng>": ["<chủ đề>/<slug>", …] }                      câu mở rộng cấp Senior của kỹ năng rộng, chỉ lịch Senior dùng
//     product: { "<tag sản phẩm>": ["<chủ đề>/<slug>", …] }                    câu riêng của sản phẩm (tag ở `faces`), cùng thứ tự
// Câu mở rộng chỉ vào kỹ năng khi JD ghi đúng công nghệ đó: kỹ năng chọn câu bằng tag (Kubernetes, AWS…), sản phẩm gọi đích danh
// (Oracle), hoặc chủ đề không có câu hay hỏi nào (AI, Automation test). Kỹ năng rộng (Java, SQL, Redis…) chỉ có câu hay hỏi;
// riêng lịch Senior lấy thêm câu mở rộng cấp Senior (`senior`), vì phần hay hỏi có rất ít câu Senior. Câu mang tag trùng mã một công nghệ
// phải gọi đích danh (MongoDB: `nosql`) thì không vào `senior`: vẫn chỉ có mặt khi JD ghi công nghệ đó.
// Chỉ tên câu, không đáp án. Bỏ câu chỉ mở với Pro Max (access: max): trang nói "Pro mở hết lịch này" nên lịch không được có câu Pro
// không mở được. Sửa nội dung hay quy tắc thì chạy lại:
//   node scripts/build-jd-questions.mjs          ghi file
//   node scripts/build-jd-questions.mjs --check  chỉ kiểm (thoát 1 khi file đã cũ); test jd/questions.test.ts cũng kiểm
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SKILLS } from "../src/features/jd/skills.ts";
import { LEVEL_RANK, readLocale } from "./build-project-questions.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const OUTPUT_FILE = path.join(here, "../src/features/jd/questions.generated.json");

export function buildJdQuestions() {
  const vi = readLocale("vi");
  const en = readLocale("en");
  const skill = {};
  const senior = {};
  const product = {};
  const namedTechs = new Set(SKILLS.filter((item) => !item.questions.topics).map((item) => item.id));
  const used = new Set();
  for (const { id, questions, faces = [] } of SKILLS) {
    const topics = new Set(questions.topics ?? []);
    const tags = new Set(questions.tags ?? []);
    const without = new Set(questions.without ?? []);
    const productTags = faces.flatMap((face) => face.tag ?? []);
    const matching = [...vi.entries()]
      .filter(([, q]) => !q.isMaxOnly && (topics.has(q.topic) || q.tags.some((tag) => tags.has(tag))) && !q.tags.some((tag) => without.has(tag)))
      .sort(([ka, a], [kb, b]) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.order - b.order || (ka < kb ? -1 : ka > kb ? 1 : 0));
    const isNamedTech = !questions.topics || matching.every(([, q]) => q.isExtended);
    skill[id] = matching.filter(([, q]) => isNamedTech || !q.isExtended || q.tags.some((tag) => productTags.includes(tag))).map(([key]) => key);
    const open = new Set(skill[id]);
    const extra = matching.filter(([key, q]) => q.level === "s" && !open.has(key) && !q.tags.some((tag) => namedTechs.has(tag))).map(([key]) => key);
    if (extra.length > 0) senior[id] = extra;
    for (const key of [...skill[id], ...extra]) used.add(key);
    for (const { tag } of faces) if (tag) product[tag] = skill[id].filter((key) => vi.get(key).tags.includes(tag));
  }
  const q = {};
  for (const key of [...used].sort()) {
    const item = vi.get(key);
    q[key] = [item.title, en.get(key)?.title ?? item.title, item.level, item.access, ...(item.isExtended ? ["x"] : [])];
  }
  return { q, skill, senior, product };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const json = `${JSON.stringify(buildJdQuestions())}\n`;
  if (process.argv.includes("--check")) {
    const current = fs.existsSync(OUTPUT_FILE) ? fs.readFileSync(OUTPUT_FILE, "utf8") : "";
    if (current !== json) {
      console.error("jd/questions.generated.json đã cũ: chạy node scripts/build-jd-questions.mjs");
      process.exit(1);
    }
  } else {
    fs.writeFileSync(OUTPUT_FILE, json);
    const data = JSON.parse(json);
    console.log(`jd/questions.generated.json: ${Object.keys(data.q).length} câu, ${Object.keys(data.skill).length} kỹ năng`);
  }
}
