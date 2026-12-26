import { describe, expect, it } from "vitest";
import type { QuestionCard } from "./deck";
import { practiceAreas, practiceCards } from "./practice-deck";
import { needsCarry, previewQuiz, restoreQuiz, restoreSkim, resumeIndex, settleQuiz } from "./practice-store";

const card = (topic: string, slug: string, more: Partial<QuestionCard> = {}): QuestionCard => ({ id: slug, title: slug, level: "mid", access: "free", topic, href: `/interview/${topic}/${slug}/`, ...more });
const extended = { extended: true as const };
const pro = { access: "pro" as const };
const questions = [
  card("java-core", "java-1"),
  card("java-core", "java-pro", pro),
  card("devops", "k8s", extended),
  card("devops", "docker"),
  card("devops", "aws", { ...extended, ...pro }),
  card("devops", "git"),
];
const topic = (id: string, questionCount: number, coreCount: number) => ({ id, title: id, questionCount, coreCount });
const areas = practiceAreas([{ id: "java", title: "Java", coreCount: 2, topics: [topic("java-core", 2, 2)] }, { id: "devops-security", title: "DevOps", coreCount: 2, topics: [topic("devops", 4, 2)] }], "Mở rộng");
const scopeOf = (area: string, isPro = true) => {
  const canOpen = (item: QuestionCard) => isPro || item.access === "free";
  const scope = { questions, areas, area, level: "all" as const, canOpen };
  return [scope, practiceCards(questions, areas, area, "all").filter(canOpen)] as const;
};
const ok = { ok: true, pick: 1 };
const wrong = { ok: false, pick: 2 };

describe("restoring an old position", () => {
  it("Given a Pro member, Then it is counted on the questions Pro opens; a free member's on the free ones", () => {
    const at = (isPro: boolean, index: number) => {
      const [scope, deck] = scopeOf("all", isPro);
      return deck[restoreSkim({ "all:all": index }, scope, deck)!]?.id;
    };
    expect(at(true, 3)).toBe("docker");
    expect(at(false, 2)).toBe("docker");
  });

  it("Given a new entry, Then the old one is ignored", () => {
    expect(restoreSkim({ "all:all": 5, "core:all:all": 1 }, ...scopeOf("all"))).toBe(1);
  });

  it("Given an extended topic, Then its place comes from the group it used to be in", () => {
    expect(restoreSkim({ "devops-security:all": 2 }, ...scopeOf("extended:devops"))).toBe(1);
  });

  it("Given nothing saved, Then undefined", () => {
    expect(restoreSkim({}, ...scopeOf("all"))).toBeUndefined();
    expect(restoreQuiz({}, ...scopeOf("extended:devops"))).toBeUndefined();
  });
});

describe("restoring old quiz results", () => {
  it("Given extended questions answered in the group and in all topics, Then the extended entry has them, and a miss anywhere stays a miss", () => {
    const entries = { "devops-security:all": { index: 3, results: { k8s: ok, docker: ok } }, "all:all": { index: 6, results: { k8s: wrong, aws: ok, "java-1": wrong } } };
    expect(restoreQuiz(entries, ...scopeOf("extended:devops"))?.results).toEqual({ k8s: wrong, aws: ok });
  });

  it("Given the extended entry was restarted, Then old results do not come back", () => {
    const entries = { "all:all": { index: 6, results: { k8s: wrong } }, "core:extended:devops:all": { index: 0, results: {} } };
    expect(restoreQuiz(entries, ...scopeOf("extended:devops"))).toEqual({ index: 0, results: {} });
  });
});

describe("before /api/me answers", () => {
  const entries = { "all:all": { index: 3, results: { "java-1": ok } } };

  it("shows old results but converts no position", () => {
    const [scope, deck] = scopeOf("all", false);
    expect(previewQuiz(entries, scope, deck)).toEqual({ index: 0, results: { "java-1": ok } });
  });

  it("Given the member answered meanwhile, Then the saved place wins and the answer is kept", () => {
    const early = { index: 1, results: { git: wrong } };
    expect(settleQuiz(restoreQuiz(entries, ...scopeOf("all")), early)).toEqual({ index: 2, results: { "java-1": ok, git: wrong } });
    expect(settleQuiz(undefined, early)).toEqual(early);
  });
});

describe("resumeIndex (interview page)", () => {
  it("Given only an old position, Then it is converted like the two screens do", () => {
    expect(needsCarry({ "all:all": 3 })).toBe(true);
    expect(resumeIndex({ "all:all": 3 }, questions)).toBe(2);
    expect(resumeIndex({ "all:all": { index: 3, results: {} } }, questions)).toBe(2);
  });

  it("Given a new position, Then that one, without the question list", () => {
    expect(needsCarry({ "all:all": 3, "core:all:all": 1 })).toBe(false);
    expect(resumeIndex({ "all:all": 3, "core:all:all": 1 }, [])).toBe(1);
  });

  it("Given the old deck was finished, Then there is nothing to resume", () => {
    expect(resumeIndex({ "all:all": questions.length }, questions)).toBe(0);
  });
});
