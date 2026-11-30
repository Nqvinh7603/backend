import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import table from "./legacy-redirects.json";
import { createLegacyResolver, mayBeLegacyInterviewPath, type LegacyRedirectTable } from "./legacy-redirects";

// Bảng nhỏ tự dựng: hành vi của bộ tra, không phụ thuộc nội dung thật.
const sample: LegacyRedirectTable = {
  topics: ["java-core", "sql-queries", "data-modeling"],
  questions: [
    ["jdk-jre-jvm", 0],
    ["explain-vs-explain-analyze", 1],
    ["partition-vs-sharding", 2],
  ],
  areas: { "java-core": 0, database: 1 },
  retired: { "database-sql": 1 },
  removed: { "explain-co-ban": 1 },
  sets: { "java-co-ban": 0, "database-phan-3": 1, "join-algorithm-va-partition": 2 },
  old: { "explain-la-gi": 1, "dung-partition-khi-nao": 2, "cau-da-bo": -3, "trung-slug": 0, "join-algorithm-va-partition/trung-slug": 2 },
};
const resolve = createLegacyResolver(sample);

describe("legacy interview redirects (behaviour)", () => {
  it("Given an old three-level vi URL of a mapped question, Then it points to the new topic/slug URL", () => {
    expect(resolve("/interview/database/database-phan-3/explain-la-gi/")).toBe("/interview/sql-queries/explain-vs-explain-analyze/");
  });

  it("Given the same URL under /en and without the trailing slash, Then the locale prefix is kept", () => {
    expect(resolve("/en/interview/database/database-phan-3/explain-la-gi")).toBe("/en/interview/sql-queries/explain-vs-explain-analyze/");
  });

  it("Given a dropped question, Then it points to the hub of the topic chosen for it", () => {
    expect(resolve("/interview/database/database-phan-3/cau-da-bo/")).toBe("/interview/data-modeling/");
  });

  it("Given an old slug that means different questions in two posts, Then the post-specific entry wins", () => {
    expect(resolve("/interview/java-core/java-co-ban/trung-slug/")).toBe("/interview/java-core/jdk-jre-jvm/");
    expect(resolve("/interview/database/join-algorithm-va-partition/trung-slug/")).toBe("/interview/data-modeling/partition-vs-sharding/");
  });

  it("Given an unknown question under a known old post or area, Then it falls back to the post's topic, then the area's topic", () => {
    expect(resolve("/interview/database/join-algorithm-va-partition/khong-co/")).toBe("/interview/data-modeling/");
    expect(resolve("/interview/database/bai-la/khong-co/")).toBe("/interview/sql-queries/");
  });

  it("Given an old set URL (area/post), Then it points to the post's topic hub", () => {
    expect(resolve("/interview/database/database-phan-3/")).toBe("/interview/sql-queries/");
    expect(resolve("/en/interview/java-core/java-co-ban/")).toBe("/en/interview/java-core/");
  });

  it("Given a question URL under a retired or wrong topic, Then it points to the question's current topic", () => {
    expect(resolve("/interview/database-sql/partition-vs-sharding/")).toBe("/interview/data-modeling/partition-vs-sharding/");
    expect(resolve("/en/interview/sql-queries/partition-vs-sharding/")).toBe("/en/interview/data-modeling/partition-vs-sharding/");
  });

  it("Given a merged or dropped question under its topic (or a retired topic), Then it points to the question that took its place", () => {
    expect(resolve("/interview/sql-queries/explain-co-ban/")).toBe("/interview/sql-queries/explain-vs-explain-analyze/");
    expect(resolve("/en/interview/sql-queries/explain-co-ban")).toBe("/en/interview/sql-queries/explain-vs-explain-analyze/");
    expect(resolve("/interview/java-core/explain-co-ban/")).toBe("/interview/sql-queries/explain-vs-explain-analyze/");
    expect(resolve("/interview/database-sql/explain-co-ban/")).toBe("/interview/sql-queries/explain-vs-explain-analyze/");
    expect(resolve("/interview/khong-co/explain-co-ban/")).toBeNull();
    expect(resolve("/interview/sql-queries/constructor/")).toBeNull();
  });

  it("Given a retired topic or an old area hub, Then it points to the replacement topic", () => {
    expect(resolve("/interview/database-sql/")).toBe("/interview/sql-queries/");
    expect(resolve("/interview/database-sql/khong-co/")).toBe("/interview/sql-queries/");
    expect(resolve("/en/interview/java-core/")).toBeNull();
  });

  it("Given an old area hub that is now a group id (database), Then the group page wins and nothing redirects", () => {
    expect(resolve("/interview/database/")).toBeNull();
    expect(resolve("/en/interview/database/")).toBeNull();
    expect(resolve("/interview/database/database-phan-3/")).toBe("/interview/sql-queries/");
  });

  it("Given current URLs and other interview routes, Then nothing is redirected", () => {
    for (const pathname of [
      "/interview/",
      "/interview/java-core/",
      "/interview/sql-queries/explain-vs-explain-analyze/",
      "/en/interview/data-modeling/partition-vs-sharding/",
      "/interview/review/",
      "/interview/mock/",
      "/interview/answers/sql-queries/",
      "/interview/khong-co/",
      "/interview/java-core/khong-co/",
      "/interview/khong-co/a/b/",
      "/interview/database/a/b/c/",
      "/interview/Database/database-phan-3/explain-la-gi/",
      "/vi/interview/database/database-phan-3/explain-la-gi/",
    ]) {
      expect(resolve(pathname), pathname).toBeNull();
    }
  });

  it("Given the cheap pre-check, Then only paths below /interview/<segment>/ need the table", () => {
    expect(mayBeLegacyInterviewPath("/interview/database")).toBe(true);
    expect(mayBeLegacyInterviewPath("/en/interview/a/b/c/")).toBe(true);
    expect(mayBeLegacyInterviewPath("/interview/")).toBe(false);
    expect(mayBeLegacyInterviewPath("/posts/interview/a/")).toBe(false);
  });
});

// Bảng thật (scripts/build-interview-redirects.mjs) khớp nội dung hiện tại: đích nào cũng tồn tại.
const CONTENT = path.join(__dirname, "../../../../../src/content/interview/vi");
const real = table as unknown as LegacyRedirectTable;
const resolveReal = createLegacyResolver(real);

describe("legacy interview redirects (generated table)", () => {
  it("Given the table, Then every topic exists and every listed question lives in that topic today", () => {
    for (const topic of real.topics) expect(fs.existsSync(path.join(CONTENT, topic, "_index.md")), topic).toBe(true);
    for (const [slug, topic] of real.questions) expect(fs.existsSync(path.join(CONTENT, real.topics[topic], `${slug}.md`)), `${real.topics[topic]}/${slug}`).toBe(true);
  });

  it("Given every removed question, Then it no longer exists and its URL lands on an existing question in both locales", () => {
    const slugs = new Set(real.questions.map(([slug]) => slug));
    for (const [slug, target] of Object.entries(real.removed)) {
      expect(slugs.has(slug), slug).toBe(false);
      const [targetSlug, topic] = real.questions[target];
      expect(resolveReal(`/interview/${real.topics[topic]}/${slug}/`), slug).toBe(`/interview/${real.topics[topic]}/${targetSlug}/`);
      expect(resolveReal(`/en/interview/${real.topics[topic]}/${slug}/`), slug).toBe(`/en/interview/${real.topics[topic]}/${targetSlug}/`);
    }
    expect(resolveReal("/interview/web-api/rest-dto-vs-jpa-entity/")).toBe("/interview/jpa-hibernate/jpa-entity-vs-dto-api-response/");
    expect(resolveReal("/en/interview/sql-queries/sql-gaps-and-islands/")).toBe("/en/interview/sql-queries/window-function-vs-group-by/");
  });

  it("Given every old entry, Then it resolves to an existing question or topic", () => {
    for (const [key, value] of Object.entries(real.old)) expect(value >= 0 ? real.questions[value] : real.topics[-1 - value], key).toBeDefined();
    for (const [key, value] of Object.entries({ ...real.sets, ...real.areas, ...real.retired })) expect(real.topics[value], key).toBeDefined();
  });

  it("Given real old URLs (vi, en, dropped, set, split topic), Then they land on the expected new pages", () => {
    expect(resolveReal("/interview/database/database-phan-3/covering-index-la-gi-nhan-biet-trong-explain-the-nao/")).toBe("/interview/sql-queries/covering-index-and-scan-types/");
    expect(resolveReal("/en/interview/devops-tooling/git/explain-git-s-object-model-what-is-a-branch-really/")).toBe("/en/interview/devops/git-object-model-commit-branch/");
    expect(resolveReal("/interview/spring/gio-hang-va-dat-hang-spring/ban-de-gio-hang-trong-httpsession-hay-trong-database/")).toBe("/interview/jpa-hibernate/"); // 30/11: câu phân trang/Specification của bài này sang jpa-hibernate
    expect(resolveReal("/interview/database/database-phan-3/")).toBe("/interview/sql-queries/");
    expect(resolveReal("/interview/database-sql/")).toBe("/interview/sql-queries/");
    expect(resolveReal("/interview/database-sql/partition-vs-sharding/")).toBe("/interview/data-modeling/partition-vs-sharding/");
  });

  it("Given every current question URL, Then none is redirected", () => {
    for (const [slug, topic] of real.questions) expect(resolveReal(`/interview/${real.topics[topic]}/${slug}/`)).toBeNull();
  });
});
