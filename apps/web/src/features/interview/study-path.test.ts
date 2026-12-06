import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildStudySteps, STAGE_INTERVIEW_TOPICS, stageOfMockSearch, stepWindow, studyProgress, topPosts, type StudyStage, type StudyTopicInput } from "./study-path";
import { roadmapStrings } from "@/features/roadmap/strings";

const levels = { junior: 1, mid: 0, senior: 0 };
const sub = (id: string, slugs: string[], posts: string[] = []) => ({ id, title: id.toUpperCase(), description: `about ${id}`, slugs, levels, posts });
const topics: StudyTopicInput[] = [
  { id: "t1", title: "T1", subtopics: [sub("a", ["q1", "q2"], ["p1", "gone"]), sub("empty", []), sub("b", ["q3"])] },
  { id: "t2", title: "T2", subtopics: [sub("c", ["q4"])] },
];
const links = { setHref: (topic: string, set: string) => `/interview/${topic}/?set=${set}`, post: (slug: string) => (slug === "gone" ? undefined : { title: slug, href: `/posts/${slug}/` }) };
const stage = (id: string, topicIds: string[]): StudyStage => ({ id, title: id, intro: "", level: "junior", levelLabel: "Junior", color: "#000", steps: buildStudySteps(topicIds, topics, links) });

describe("study path steps", () => {
  it("Given a stage with two topics, When building steps, Then steps follow topic order then subtopic order and empty sets are dropped", () => {
    const steps = buildStudySteps(["t2", "t1"], topics, links);
    expect(steps.map((step) => step.key)).toEqual(["t2/c", "t1/a", "t1/b"]);
    expect(steps[1]).toMatchObject({ title: "A", description: "about a", topicTitle: "T1", href: "/interview/t1/?set=a", slugs: ["q1", "q2"] });
  });

  it("Given a topic that does not exist, When building steps, Then it is skipped", () => {
    expect(buildStudySteps(["missing", "t2"], topics, links).map((step) => step.key)).toEqual(["t2/c"]);
  });

  it("Given a background post that no longer exists, When building steps, Then only existing posts are linked", () => {
    expect(buildStudySteps(["t1"], topics, links)[0].posts).toEqual([{ title: "p1", href: "/posts/p1/" }]);
  });

  it("Given questions citing posts, When picking background posts, Then the most cited come first, ties keep first appearance, at most the limit", () => {
    expect(topPosts([["x", "y"], ["y", "z"], ["w"], ["z"]], 3)).toEqual(["y", "z", "x"]);
  });
});

describe("study path progress", () => {
  const stages = [stage("s1", ["t1"]), stage("s2", ["t2"])];
  const learned = (...slugs: string[]) => (slug: string) => slugs.includes(slug);

  it("Given nothing learned, When summarised, Then the first step of stage 1 is next and every stage is todo", () => {
    const result = studyProgress(stages, learned());
    expect(result.next).toMatchObject({ stageId: "s1", stageNumber: 1, learned: 0, step: { key: "t1/a" } });
    expect(result.stages.map((item) => item.status)).toEqual(["todo", "todo"]);
    expect({ learned: result.learned, total: result.total }).toEqual({ learned: 0, total: 4 });
  });

  it("Given a step half learned, When summarised, Then that step is still next and its stage is doing", () => {
    const result = studyProgress(stages, learned("q1"));
    expect(result.next).toMatchObject({ step: { key: "t1/a" }, learned: 1 });
    expect(result.stages[0]).toEqual({ id: "s1", learned: 1, total: 3, status: "doing" });
  });

  it("Given stage 1 finished, When summarised, Then stage 2 is current and stage 1 is done", () => {
    const result = studyProgress(stages, learned("q1", "q2", "q3"));
    expect(result.currentId).toBe("s2");
    expect(result.next).toMatchObject({ stageNumber: 2, step: { key: "t2/c" } });
    expect(result.stages[0].status).toBe("done");
  });

  it("Given steps learned out of order, When summarised, Then the earliest unfinished step is next", () => {
    expect(studyProgress(stages, learned("q4")).next?.step.key).toBe("t1/a");
  });

  it("Given everything learned, When summarised, Then there is no next step and no current stage", () => {
    const result = studyProgress(stages, learned("q1", "q2", "q3", "q4"));
    expect(result.next).toBeUndefined();
    expect(result.currentId).toBeUndefined();
    expect(result.learned).toBe(4);
  });
});

describe("study path stages and links", () => {
  const ids = ["java-basics", "dsa", "advanced-java", "database", "spring", "production", "system-design", "senior-skills"];

  it("Given the eight stages, When mapping to interview topics, Then every stage has topics that exist in both languages and an intro in both languages", () => {
    const root = path.join(process.cwd(), "../../src/content/interview");
    for (const id of ids) {
      const topicIds = STAGE_INTERVIEW_TOPICS[id] ?? [];
      expect(topicIds.length, id).toBeGreaterThan(0);
      for (const topic of topicIds) for (const lang of ["vi", "en"]) expect(fs.existsSync(path.join(root, lang, topic, "_index.md")), `${lang}/${topic}`).toBe(true);
      for (const lang of ["vi", "en"] as const) expect(roadmapStrings(lang).intros[id], `${lang} intro ${id}`).toBeTruthy();
    }
  });

  it("Given a mock link with ?stage=, When read, Then only a known stage id is accepted", () => {
    expect(stageOfMockSearch("?stage=database")).toBe("database");
    expect(stageOfMockSearch("?stage=nope")).toBeUndefined();
    expect(stageOfMockSearch("?stage=constructor")).toBeUndefined();
    expect(stageOfMockSearch("")).toBeUndefined();
  });
});

describe("study path step window", () => {
  const shown = (visible: boolean[]) => visible.flatMap((isShown, index) => (isShown ? [index] : []));

  it("Given a long stage, When the first step is the one to study, Then only it and the next two are shown", () => {
    expect(shown(stepWindow(18, 0, false))).toEqual([0, 1, 2]);
  });

  it("Given a long stage, When step 5 is the one to study, Then the window starts at step 5", () => {
    expect(shown(stepWindow(18, 4, false))).toEqual([4, 5, 6]);
  });

  it("Given a long stage, When the learner asks to see all steps, Then every step is shown", () => {
    expect(stepWindow(18, 4, true).every(Boolean)).toBe(true);
  });

  it("Given a stage only one step longer than the window, When rendered, Then every step is shown (no toggle)", () => {
    expect(stepWindow(4, 2, false).every(Boolean)).toBe(true);
  });

  it("Given the last step is the one to study, When rendered, Then the window does not run past the end", () => {
    expect(shown(stepWindow(8, 7, false))).toEqual([7]);
  });
});
