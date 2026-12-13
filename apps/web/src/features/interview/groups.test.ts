import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { groupOfTopic, groupTopicOptions, INTERVIEW_GROUPS, isInterviewGroupId, topicRank } from "./groups";
import legacy from "./legacy-redirects.json";

const ROOT = path.join(__dirname, "../../../../../src/content/interview");
const folders = (locale: string) =>
  fs
    .readdirSync(path.join(ROOT, locale), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(ROOT, locale, entry.name, "_index.md")))
    .map((entry) => entry.name)
    .sort();

describe("interview topic groups", () => {
  it.each(["vi", "en"])("Given every topic folder in %s, Then it belongs to exactly one group", (locale) => {
    const topics = folders(locale);
    expect(topics.length).toBeGreaterThan(0);
    for (const topic of topics) {
      const owners = INTERVIEW_GROUPS.filter((group) => group.topics.includes(topic)).map((group) => group.id);
      expect(owners, topic).toHaveLength(1);
    }
  });

  it("Given the groups, Then every listed topic is a real folder (no typos, no stale topics)", () => {
    const topics = new Set(folders("vi"));
    for (const group of INTERVIEW_GROUPS) for (const topic of group.topics) expect(topics.has(topic), `${group.id}/${topic}`).toBe(true);
  });

  it("Given group ids, Then they are unique and never collide with a topic id or a reserved /interview/ segment", () => {
    const ids = INTERVIEW_GROUPS.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
    const taken = new Set([...folders("vi"), ...legacy.topics, "review", "mock", "answers"]);
    for (const id of ids) expect(taken.has(id), id).toBe(false);
  });

  it("Given a group, Then it has a title and description in both languages", () => {
    for (const group of INTERVIEW_GROUPS) for (const locale of ["vi", "en"] as const) expect(group.title[locale] && group.description[locale], `${group.id}/${locale}`).toBeTruthy();
  });

  it("Given topics, Then lookups and rank follow the group order", () => {
    expect(groupOfTopic("jvm")?.id).toBe("java");
    expect(groupOfTopic("messaging-kafka")?.id).toBe("distributed");
    expect(groupOfTopic("nope")).toBeUndefined();
    expect(isInterviewGroupId("database")).toBe(true);
    expect(isInterviewGroupId("sql-queries")).toBe(false);
    expect(topicRank("java-core")).toBeLessThan(topicRank("oop-design"));
    expect(topicRank("concurrency")).toBeLessThan(topicRank("spring-boot"));
    expect(topicRank("behavioral")).toBeLessThan(topicRank("nope"));
  });
});

describe("groupTopicOptions", () => {
  it("Given topics in and out of groups, When grouped, Then group order is kept, empty groups dropped, strays go to Other", () => {
    const topics = [{ id: "jvm", title: "JVM" }, { id: "devops", title: "DevOps" }, { id: "java-core", title: "Java core" }, { id: "new-topic", title: "New" }];
    expect(groupTopicOptions(topics, "en")).toEqual([
      { label: "Java & JVM", options: [{ value: "java-core", label: "Java core" }, { value: "jvm", label: "JVM" }] },
      { label: "DevOps & security", options: [{ value: "devops", label: "DevOps" }] },
      { label: "Other", options: [{ value: "new-topic", label: "New" }] },
    ]);
  });

  it("Given no topics, Then no groups", () => {
    expect(groupTopicOptions([], "vi")).toEqual([]);
  });
});
