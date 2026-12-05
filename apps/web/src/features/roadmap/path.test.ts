import { describe, expect, it } from "vitest";
import { groupProgress, pathProgress, stageGroups, stagePosts, type PathStage } from "./path";

const post = (slug: string) => ({ slug, title: slug.toUpperCase(), minutes: 5 });
const stage = (id: string, groups: string[][]): PathStage => ({ id, title: id, goal: "", level: "junior", levelLabel: "Junior", color: "#000", topics: [], groups: groups.map((slugs, index) => ({ title: `g${index}`, posts: slugs.map(post) })) });

const stages = [stage("s1", [["a", "b"], ["b", "c"]]), stage("s2", [["d"], ["c", "e"]])];
const readOf = (...slugs: string[]) => (slug: string) => slugs.includes(slug);

describe("roadmap path progress", () => {
  it("Given a post listed under two topics, When listing the stage, Then it appears once in learning order", () => {
    expect(stagePosts(stages[0]).map((item) => item.slug)).toEqual(["a", "b", "c"]);
  });

  it("Given nothing read, When summarised, Then the first post is next and every stage is not started", () => {
    const result = pathProgress(stages, readOf());
    expect(result.next).toEqual({ slug: "a", title: "A", minutes: 5, stageId: "s1" });
    expect(result.currentId).toBe("s1");
    expect(result.stages.map((item) => item.status)).toEqual(["todo", "todo"]);
    expect({ read: result.read, total: result.total }).toEqual({ read: 0, total: 5 });
  });

  it("Given stage 1 finished and stage 2 started, When summarised, Then stage 2 is current and its first unread post is next", () => {
    const result = pathProgress(stages, readOf("a", "b", "c", "d"));
    expect(result.stages).toEqual([
      { id: "s1", read: 3, total: 3, status: "done" },
      { id: "s2", read: 2, total: 3, status: "doing" },
    ]);
    expect(result.next?.slug).toBe("e");
    expect(result.currentId).toBe("s2");
    expect(result.read).toBe(4);
  });

  it("Given posts read out of order, When summarised, Then the earliest unread post on the path is next", () => {
    const result = pathProgress(stages, readOf("d", "e"));
    expect(result.next?.slug).toBe("a");
    expect(result.stages[1].status).toBe("doing");
  });

  it("Given every post read, When summarised, Then there is no next post and no current stage", () => {
    const result = pathProgress(stages, readOf("a", "b", "c", "d", "e"));
    expect(result.next).toBeUndefined();
    expect(result.currentId).toBeUndefined();
    expect(result.stages.every((item) => item.status === "done")).toBe(true);
  });

  it("Given a post shared by two stages, When counting the whole path, Then it counts once overall but in both stages", () => {
    const result = pathProgress(stages, readOf("c"));
    expect(result.total).toBe(5);
    expect(result.read).toBe(1);
    expect(result.stages.map((item) => item.read)).toEqual([1, 1]);
  });
});

describe("roadmap topic cards", () => {
  it("Given a post listed under two topics, When building the stage cards, Then it stays in the first topic and an emptied topic is dropped", () => {
    const groups = stageGroups(stage("s", [["a", "b"], ["b"], ["b", "c"]]));
    expect(groups.map((group) => group.posts.map((item) => item.slug))).toEqual([["a", "b"], ["c"]]);
  });

  it("Given a topic with its first post read, When summarised, Then it counts reads and minutes and the next post is the first unread one", () => {
    const result = groupProgress({ title: "g", posts: [post("a"), post("b"), post("c")] }, readOf("a", "c"));
    expect(result).toEqual({ read: 2, total: 3, minutes: 15, next: post("b") });
  });

  it("Given every post of a topic read, When summarised, Then there is no next post", () => {
    expect(groupProgress({ title: "g", posts: [post("a")] }, readOf("a")).next).toBeUndefined();
  });

  it("Given a guest (nothing counts as read), When summarised, Then the next post is the topic's first post", () => {
    expect(groupProgress({ title: "g", posts: [post("a"), post("b")] }, () => false)).toMatchObject({ read: 0, next: post("a") });
  });
});

describe("stage interview topics", () => {
  it("Given the eight stages, When mapping stages to interview topics, Then every stage has topics and every topic exists in both languages", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { STAGE_INTERVIEW_TOPICS } = await import("./interview-topics");
    const root = path.join(process.cwd(), "../../src/content/interview");
    for (const id of ["java-basics", "dsa", "advanced-java", "database", "spring", "production", "system-design", "senior-skills"]) {
      const topics = STAGE_INTERVIEW_TOPICS[id] ?? [];
      expect(topics.length, id).toBeGreaterThan(0);
      for (const topic of topics) for (const lang of ["vi", "en"]) expect(fs.existsSync(path.join(root, lang, topic)), `${lang}/${topic}`).toBe(true);
    }
  });
});
