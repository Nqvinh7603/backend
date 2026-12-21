import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";

// Tỉ lệ nội dung mở (05/12/2026, để Pro đáng mua): giữ ở frontmatter trong Git, test này chặn lệch khi thêm / sửa nội dung.
//   câu hỏi (vi): ~50 free (2–3 câu Junior đầu mỗi chủ đề), ~15–20% không mở bằng lượt thử (pro_only + max), còn lại pro;
//   vi và en cùng mức. max (21/12/2026): ~60 câu senior thực chiến chỉ có ở Pro Max, không câu nào được link từ bài free
//   bài viết (vi): ~30 free, ~15% pro_only, còn lại pro; mọi bài ghi access tường minh
//   câu được link từ email / marketing luôn free
const ROOT = path.join(__dirname, "../../../../../src/content");
const read = (file: string) => matter(fs.readFileSync(file, "utf8")).data as { access?: string; draft?: boolean; level?: string };

function questions(lang: "vi" | "en") {
  const dir = path.join(ROOT, "interview", lang);
  return fs
    .readdirSync(dir)
    .filter((topic) => fs.statSync(path.join(dir, topic)).isDirectory())
    .flatMap((topic) =>
      fs
        .readdirSync(path.join(dir, topic))
        .filter((file) => /^[^_].*\.md$/.test(file))
        .map((file) => {
          const data = read(path.join(dir, topic, file));
          return { topic, slug: file.replace(/\.md$/, ""), access: data.access ?? "pro", level: data.level };
        }),
    );
}

function posts(lang: "vi" | "en") {
  const dir = path.join(ROOT, "posts", lang);
  return fs
    .readdirSync(dir)
    .filter((file) => /^[^_].*\.mdx?$/.test(file))
    .map((file) => ({ slug: file.replace(/\.mdx?$/, ""), data: read(path.join(dir, file)), body: fs.readFileSync(path.join(dir, file), "utf8") }))
    .filter(({ data }) => !data.draft)
    .map(({ slug, data, body }) => ({ slug, access: data.access, body }));
}

// Câu hỏi (chủ đề/slug) được link tuyệt đối từ bài viết free (bài để chia sẻ: người đọc bấm vào phải đọc được bằng Pro).
function linkedFromFreePosts() {
  const keys = new Set<string>();
  for (const lang of ["vi", "en"] as const) {
    for (const post of posts(lang).filter((item) => item.access === "free")) {
      for (const match of post.body.matchAll(/https:\/\/steelreed\.com\/(?:en\/)?interview\/([a-z0-9-]+)\/([a-z0-9-]+)/g)) keys.add(`${match[1]}/${match[2]}`);
    }
  }
  return keys;
}

const count = <T extends { access?: string }>(items: T[], access: string) => items.filter((item) => item.access === access).length;

// Link ra ngoài trỏ vào câu hỏi: email nhắc quay lại (ReengageService.QUESTION), checklist người mới (onboarding.ts),
// câu được quảng bá trên Threads (Integer cache, HashMap).
// Trần bài viết free: 36 + 2 mỗi tuần, tính từ tuần bắt đầu thứ Hai 14/12/2026 (giờ Việt Nam, tuần đó đã được 2 chỗ).
const FREE_POST_BASE = 36;
const FREE_POST_WEEKLY = 2;
const FREE_POST_ALLOWANCE_START = Date.parse("2026-12-14T00:00:00+07:00");
export function freePostCap(now: number) {
  if (now < FREE_POST_ALLOWANCE_START) return FREE_POST_BASE;
  const weeks = Math.floor((now - FREE_POST_ALLOWANCE_START) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return FREE_POST_BASE + FREE_POST_WEEKLY * weeks;
}

const MARKETING_QUESTIONS = ["transactions/transactional-self-invocation-rollback-rules", "caching-redis/cache-aside-pattern", "java-core/java-wrapper-autoboxing-integer-cache", "collections-dsa/hashmap-internals"];

describe("question access split", () => {
  const vi = questions("vi");
  const en = questions("en");

  it("keeps about 50 vi questions free and 15–20% beyond the trial (pro_only + max)", () => {
    expect(count(vi, "free")).toBeGreaterThanOrEqual(45);
    // 57: chủ đề Tester (automation-testing, 14/12/2026) mở 2 câu Junior nền tảng theo yêu cầu của chủ dự án.
    expect(count(vi, "free")).toBeLessThanOrEqual(57);
    const beyondTrial = count(vi, "pro_only") + count(vi, "max");
    expect(beyondTrial / vi.length).toBeGreaterThanOrEqual(0.15);
    expect(beyondTrial / vi.length).toBeLessThanOrEqual(0.2);
    expect(vi.every((item) => ["free", "pro", "pro_only", "max"].includes(item.access))).toBe(true);
  });

  it("keeps about 60 senior questions Max-only, so Pro still opens the clear majority", () => {
    // 21/12/2026 (chủ dự án): Pro và Pro Max giống nhau quá, nên ~60 câu senior thực chiến chỉ mở bằng Max.
    expect(count(vi, "max")).toBeGreaterThanOrEqual(50);
    expect(count(vi, "max") / vi.length).toBeLessThanOrEqual(0.12);
    expect(count(vi, "pro") + count(vi, "pro_only")).toBeGreaterThan(count(vi, "max") * 5);
    expect(vi.filter((item) => item.access === "max" && item.level !== "senior").map((item) => `${item.topic}/${item.slug}`)).toEqual([]);
  });

  it("never locks a question linked from a free post to Max", () => {
    const linked = linkedFromFreePosts();
    expect(linked.size).toBeGreaterThan(0);
    expect(vi.filter((item) => item.access === "max" && linked.has(`${item.topic}/${item.slug}`)).map((item) => `${item.topic}/${item.slug}`)).toEqual([]);
  });

  it("leaves at least 2 free questions in every topic", () => {
    const topics = [...new Set(vi.map((item) => item.topic))];
    for (const topic of topics) expect(count(vi.filter((item) => item.topic === topic), "free"), topic).toBeGreaterThanOrEqual(2);
  });

  it("keeps questions linked from email and marketing free", () => {
    for (const key of MARKETING_QUESTIONS) expect(vi.find((item) => `${item.topic}/${item.slug}` === key)?.access, key).toBe("free");
  });

  it("gives every en question the same access as its vi twin", () => {
    const byKey = new Map(vi.map((item) => [`${item.topic}/${item.slug}`, item.access]));
    for (const item of en) expect(item.access, `${item.topic}/${item.slug}`).toBe(byKey.get(`${item.topic}/${item.slug}`) ?? item.access);
  });
});

describe("post access split", () => {
  const vi = posts("vi");
  const en = posts("en");

  it("sets access explicitly on every post", () => {
    expect(vi.filter((post) => !post.access).map((post) => post.slug)).toEqual([]);
    expect(en.filter((post) => !post.access).map((post) => post.slug)).toEqual([]);
  });

  it("keeps about 30 vi posts free and about 15% pro_only", () => {
    expect(count(vi, "free")).toBeGreaterThanOrEqual(25);
    // 36 tới 14/12/2026 (2 bài free cho automation test). Từ tuần đó, mỗi tuần thêm 2 chỗ bài free để đăng mạng xã hội
    // (chủ dự án duyệt 14/12/2026): tuần bắt đầu thứ Hai 14/12 giờ Việt Nam được 38, tuần sau 40, ...
    expect(count(vi, "free")).toBeLessThanOrEqual(freePostCap(Date.now()));
    expect(count(vi, "pro_only") / vi.length).toBeGreaterThanOrEqual(0.1);
    expect(count(vi, "pro_only") / vi.length).toBeLessThanOrEqual(0.2);
  });

  it("grows the free post allowance by 2 a week from 14/12/2026", () => {
    expect(freePostCap(Date.parse("2026-12-13T23:59:00+07:00"))).toBe(36);
    expect(freePostCap(Date.parse("2026-12-14T00:00:00+07:00"))).toBe(38);
    expect(freePostCap(Date.parse("2026-12-20T23:59:00+07:00"))).toBe(38);
    expect(freePostCap(Date.parse("2026-12-21T00:00:00+07:00"))).toBe(40);
  });

  it("gives every en post the same access as its vi twin", () => {
    const byKey = new Map(vi.map((post) => [post.slug, post.access]));
    for (const post of en) expect(post.access, post.slug).toBe(byKey.get(post.slug) ?? post.access);
  });
});
