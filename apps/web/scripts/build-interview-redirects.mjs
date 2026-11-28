// Bảng chuyển hướng URL câu hỏi phỏng vấn cũ → URL mới (301 trong proxy.ts, trước cổng đăng nhập).
// Chạy: node scripts/build-interview-redirects.mjs   (cần lịch sử git đầy đủ; chạy lại khi đổi chỗ câu hỏi hay bỏ chủ đề)
//
// Hai đời URL cũ:
//   1. Trước khi tách bộ câu hỏi riêng (PR #29), câu hỏi là khối :::interview trong bài viết, URL ba tầng
//      /interview/<khu vực>/<bài>/<slug tiêu đề câu>/ (vi và /en/…). Đọc lại nội dung bài ở các commit còn chạy URL đó,
//      tính slug y như bản cũ, rồi tra id cũ ("interview-<slug tiêu đề>") trong features/progress/legacy-question-map.json.
//      Câu bị bỏ (null hoặc không có trong bảng) về trang chủ đề gần nhất: chủ đề nhiều câu cùng bài cũ nhất, rồi chủ đề
//      ứng với khu vực cũ, cuối cùng là /interview/.
//   2. Chủ đề đã bỏ hay tách (RETIRED_TOPICS): /interview/<chủ đề cũ>/ về chủ đề mới; câu chuyển chỗ tra theo chỉ mục
//      slug → chủ đề hiện tại (slug câu không đổi, khoá tiến độ là kb-<slug>).
//   3. Câu đã gộp hay bỏ khỏi bộ câu hỏi (REMOVED_QUESTIONS): /interview/<chủ đề>/<slug cũ>/ về câu nhận phần gộp hoặc câu gần nhất.
//
// Ra: src/features/interview/legacy-redirects.json, gọn (~200 KB, proxy.ts chỉ nạp khi gặp URL phỏng vấn lạ):
//   topics     id chủ đề hiện tại; mọi số chủ đề bên dưới là chỉ số trong mảng này
//   questions  [slug, số chủ đề] của mọi câu hiện tại
//   areas      khu vực cũ → số chủ đề; retired: chủ đề đã bỏ → số chủ đề; sets: bài cũ → số chủ đề
//   removed    slug câu đã gộp/bỏ → số câu đích trong questions
//   old        slug câu cũ (hoặc "<bài>/<slug>" khi cùng slug mà khác đích) → n ≥ 0: câu questions[n]; n < 0: trang chủ đề -1 - n
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = join(ROOT, "../..");
const OUT = join(ROOT, "src/features/interview/legacy-redirects.json");
const LEGACY_MAP = JSON.parse(readFileSync(join(ROOT, "src/features/progress/legacy-question-map.json"), "utf8"));
const INTERVIEW = join(REPO, "src/content/interview/vi");

// Các commit trên main còn phục vụ URL ba tầng (#23 thêm route, #28 sửa bài; #29 bỏ route).
const LEGACY_COMMITS = ["c4411eee70ceefe112a90953f4b01956a85f6cb1", "6531a6117d9656c13546f21bd1c7ba6bf00fc8a0"];

// Khu vực của bản cũ (src/lib/taxonomy.ts lúc đó) → chủ đề mới gần nhất.
const AREA_TOPICS = {
  "java-core": "java-core",
  "oop-design": "oop-design",
  dsa: "collections-dsa",
  database: "sql-queries",
  "api-web": "web-api",
  spring: "spring-boot",
  concurrency: "concurrency",
  "devops-tooling": "devops",
  "system-design": "system-design",
  security: "security",
};

// Chủ đề không còn → chủ đề thay thế (trang chủ đề cũ chuyển về đây).
const RETIRED_TOPICS = { "database-sql": "sql-queries" };

// Câu đã gộp vào câu khác hoặc bỏ (đợt lược 28/11/2026: câu phỏng vấn thật hầu như không hỏi, hoặc trùng ý) → câu đích.
// Giữ mãi ở đây để URL cũ còn sống; thêm câu bị bỏ thì ghi vào đây rồi chạy lại script.
const REMOVED_QUESTIONS = {
  "architectural-drivers-nfr": "functional-vs-non-functional-requirements",
  "bcnf-4nf-5nf-normal-forms": "database-normalization-1nf-2nf-3nf",
  "build-once-promote-artifact": "ci-cd-pipeline-stages-spring-boot",
  "chaos-engineering-steady-state": "circuit-breaker-bulkhead-cascading-failure",
  "hybrid-search-reranker-latency-incident": "llm-reduce-latency-p99",
  "jackson-generic-type-reference": "java-type-erasure-limitations",
  "java-compile-runtime-logic-errors": "java-checked-vs-unchecked-exceptions",
  "java-static-final-constant-inlining": "java-final-finally-finalize",
  "java-switch-expression-exhaustiveness": "sealed-interface-pattern-matching-switch",
  "kubernetes-deploy-service-components": "kubernetes-pod-deployment-service",
  "kubernetes-liveness-readiness-spring-boot": "kubernetes-readiness-liveness-probes",
  "llm-data-exfiltration-markdown-image": "prompt-injection-what-and-why",
  "llm-tool-calling-least-privilege": "agent-tool-authorization-least-privilege",
  "many-to-many-relationship-erd": "foreign-keys-and-relationship-tables",
  "mybatis-first-second-level-cache": "mybatis-resulttype-vs-resultmap",
  "mybatis-vs-mybatis-plus": "jpa-vs-hibernate-vs-jdbc-mybatis",
  "nginx-location-proxy-pass-rules": "nginx-in-front-of-spring-boot",
  "nginx-upstream-keepalive-buffering-retry": "nginx-in-front-of-spring-boot",
  "pgvector-filter-returns-fewer-results": "what-is-rag-and-when-pgvector-is-enough",
  "problem-definition-5-whys-root-cause": "blameless-postmortem-action-items",
  "resolve-kafka-vs-rabbitmq-disagreement": "handling-technical-disagreement",
  "rest-api-pagination-offset-vs-cursor": "offset-vs-keyset-pagination",
  "rest-dto-vs-jpa-entity": "jpa-entity-vs-dto-api-response",
  "rest-error-response-format": "spring-api-error-response-design",
  "searchable-encrypted-pii-blind-index": "aes-gcm-encrypt-pii-column",
  "spring-boot-graceful-shutdown-zero-downtime": "zero-downtime-rolling-update-graceful-shutdown",
  "spring-content-negotiation-produces-consumes": "spring-request-mapping-path-variable-request-param",
  "spring-data-jpa-auditing-createddate": "audit-columns-soft-delete-triggers",
  "sql-gaps-and-islands": "window-function-vs-group-by",
  "stable-sort": "merge-sort-vs-quicksort",
  "stream-sorted-distinct-limit-skip": "java-stream-pipeline-lazy-map-flatmap",
  "what-is-agents-md": "where-to-enforce-conventions-for-agents",
  "workload-model-coordinated-omission": "load-stress-soak-test-types",
};

// --- Logic slug của bản cũ (apps/web/src/lib/slug.ts, features/interview/server/parse.ts ở commit 6531a61) ---
function slugify(text) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function questionSlug(title, max = 72) {
  const full = slugify(title) || "cau-hoi";
  if (full.length <= max) return full;
  const cut = full.slice(0, max + 1);
  const end = cut.lastIndexOf("-");
  return (end > 20 ? cut.slice(0, end) : full.slice(0, max)).replace(/-$/, "");
}

function uniqueSlugs(titles) {
  const used = new Set();
  return titles.map((title) => {
    const base = questionSlug(title);
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    return slug;
  });
}

const OPEN = /^:::interview\[(.+)\](?:\{([^}]*)\})?\s*$/;
const FENCE = /^(```|~~~)/;

function interviewTitles(markdown) {
  const titles = [];
  const lines = markdown.split("\n");
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    if (FENCE.test(lines[i])) fence = fence ? null : lines[i].slice(0, 3);
    if (fence) continue;
    const open = OPEN.exec(lines[i]);
    if (!open) continue;
    let inner = null;
    for (i++; i < lines.length; i++) {
      if (FENCE.test(lines[i])) inner = inner ? null : lines[i].slice(0, 3);
      if (!inner && lines[i].trim() === ":::") break;
    }
    titles.push(open[1].replace(/`|\*\*/g, ""));
  }
  return titles;
}

// --- Đọc bài viết ở một commit (một tiến trình git cat-file cho cả trăm file) ---
function postsAt(commit) {
  const names = execFileSync("git", ["ls-tree", "-r", "--name-only", commit, "src/content/posts"], { cwd: REPO, encoding: "utf8" })
    .split("\n")
    .filter((name) => /^src\/content\/posts\/(vi|en)\/[^_][^/]*\.mdx?$/.test(name));
  const raw = execFileSync("git", ["cat-file", "--batch"], { cwd: REPO, input: names.map((name) => `${commit}:${name}`).join("\n") + "\n", maxBuffer: 1 << 28 });
  const posts = [];
  let offset = 0;
  for (const name of names) {
    const headerEnd = raw.indexOf(10, offset);
    const size = Number(raw.subarray(offset, headerEnd).toString().split(" ")[2]);
    const text = raw.subarray(headerEnd + 1, headerEnd + 1 + size).toString("utf8");
    offset = headerEnd + 1 + size + 1;
    const { data, content } = matter(text);
    if (data.draft || !(data.area in AREA_TOPICS)) continue;
    posts.push({ slug: name.split("/").pop().replace(/\.mdx?$/, ""), area: data.area, content });
  }
  return posts;
}

// --- Bộ câu hỏi hiện tại ---
const topics = readdirSync(INTERVIEW, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const index = matter(readFileSync(join(INTERVIEW, entry.name, "_index.md"), "utf8")).data;
    return { id: entry.name, order: Number(index.order ?? 999) };
  })
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  .map((topic) => topic.id);
const topicIndex = new Map(topics.map((id, index) => [id, index]));
const questions = {};
for (const topic of topics) {
  for (const file of readdirSync(join(INTERVIEW, topic)).filter((name) => /^[^_].*\.md$/.test(name)).sort()) questions[file.slice(0, -3)] = topicIndex.get(topic);
}
const questionIndex = new Map(Object.keys(questions).map((slug, index) => [slug, index]));
for (const [area, topic] of Object.entries({ ...AREA_TOPICS, ...RETIRED_TOPICS })) {
  if (!topicIndex.has(topic)) throw new Error(`${area} → ${topic}: không có chủ đề này`);
}
const removed = {};
for (const [slug, target] of Object.entries(REMOVED_QUESTIONS)) {
  if (slug in questions) throw new Error(`${slug}: vẫn còn trong bộ câu hỏi, không phải câu đã bỏ`);
  if (!questionIndex.has(target)) throw new Error(`${slug} → ${target}: không có câu này`);
  removed[slug] = questionIndex.get(target);
}
// Đích trong bảng cũ có thể là câu đã gộp/bỏ: đi tiếp tới câu nhận nó.
const currentTarget = (slug) => (slug && slug in REMOVED_QUESTIONS ? REMOVED_QUESTIONS[slug] : slug);

// --- URL cũ ---
const byPost = new Map(); // bài → { area, items: [{ key, target }] }
for (const commit of LEGACY_COMMITS) {
  for (const post of postsAt(commit)) {
    const titles = interviewTitles(post.content);
    const slugs = uniqueSlugs(titles);
    const entry = byPost.get(post.slug) ?? { area: post.area, items: new Map() };
    titles.forEach((title, index) => {
      const target = currentTarget(LEGACY_MAP[`interview-${slugify(title)}`]);
      entry.items.set(slugs[index], target && target in questions ? target : null);
    });
    byPost.set(post.slug, entry);
  }
}

// Chủ đề "gần nhất" của một bài cũ: chủ đề có nhiều câu (đã chuyển) nhất; hoà thì ưu tiên chủ đề của khu vực cũ.
const sets = {};
for (const [post, { area, items }] of byPost) {
  const counts = new Map();
  for (const target of new Set(items.values())) if (target) counts.set(questions[target], (counts.get(questions[target]) ?? 0) + 1);
  const areaTopic = topicIndex.get(AREA_TOPICS[area]);
  const best = [...counts].sort((a, b) => b[1] - a[1] || (b[0] === areaTopic) - (a[0] === areaTopic) || a[0] - b[0])[0];
  sets[post] = best ? best[0] : areaTopic;
}

// Khoá là slug câu cũ (trùng giữa các bài thì cùng tiêu đề nên cùng đích); khác đích thì ghi thêm "<bài>/<slug>".
const values = new Map(); // slug cũ → [[bài, đích]]
for (const [post, { items }] of byPost) {
  for (const [slug, target] of items) {
    const value = target ? questionIndex.get(target) : -1 - sets[post];
    values.set(slug, [...(values.get(slug) ?? []), [post, value]]);
  }
}
const old = {};
let mapped = 0;
let dropped = 0;
for (const [slug, list] of [...values].sort((a, b) => a[0].localeCompare(b[0]))) {
  const tally = new Map();
  for (const [, value] of list) tally.set(value, (tally.get(value) ?? 0) + 1);
  const common = [...tally].sort((a, b) => b[1] - a[1])[0][0];
  old[slug] = common;
  for (const [post, value] of list) if (value !== common) old[`${post}/${slug}`] = value;
  for (const [, value] of list) if (value >= 0) mapped++; else dropped++;
}

const areas = Object.fromEntries(Object.entries(AREA_TOPICS).map(([area, topic]) => [area, topicIndex.get(topic)]));
const retired = Object.fromEntries(Object.entries(RETIRED_TOPICS).map(([id, topic]) => [id, topicIndex.get(topic)]));
const table = { topics, questions: Object.entries(questions), areas, retired, removed, sets: Object.fromEntries(Object.entries(sets).sort()), old };
writeFileSync(OUT, JSON.stringify(table) + "\n");
console.log(`${OUT.slice(ROOT.length + 1)}: ${Object.keys(old).length} khoá (${mapped} URL câu → câu mới, ${dropped} URL câu bị bỏ → trang chủ đề), ${Object.keys(sets).length} bài cũ, ${Object.keys(questions).length} câu hiện tại, ${(JSON.stringify(table).length / 1024).toFixed(0)} KB`);
