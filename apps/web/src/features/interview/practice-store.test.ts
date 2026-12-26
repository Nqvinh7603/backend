import { describe, expect, it } from "vitest";
import type { QuestionCard } from "./deck";
import { practiceAreas, practiceCards } from "./practice-deck";
import { needsCarry, placeNow, QUIZ_STORE, restoreQuiz, restoreSkim, resumeIndex, settledMoves, SKIM_STORE, type Move, type PracticeStore, type QuizSaved } from "./practice-store";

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

describe("while /api/me is slow", () => {
  const early = (place: Partial<QuizSaved>, more: Partial<Move> = {}): Move => ({ area: "all", level: "all", place: { index: 0, results: {}, ...place }, isEarly: true, isRestart: false, ...more });
  // Bộ câu miễn phí: java-1, docker, git. Bộ câu Pro: java-1, java-pro, docker, git.
  const settled = (store: PracticeStore, entries: Record<string, unknown>, move: Move) => placeNow(store, entries, scopeOf("all")[0], move, false);
  const old = { "all:all": { index: 3, results: { "java-1": ok } } };

  it("shows old results but converts no position", () => {
    expect(placeNow(QUIZ_STORE, old, scopeOf("all", false)[0], undefined, true)).toEqual({ index: 0, results: { "java-1": ok } });
  });

  it("Given a saved place past the free questions, Then the finished screen with its restart button is not shown", () => {
    expect(placeNow(SKIM_STORE, { "core:all:all": 4 }, scopeOf("all", false)[0], undefined, true).index).toBe(2);
    expect(placeNow(SKIM_STORE, { "core:all:all": 3 }, scopeOf("all", false)[0], undefined, true).index).toBe(3);
  });

  it("Given no progress and a move, Then a Pro member stays on the same question, not the same number", () => {
    const [, deck] = scopeOf("all");
    for (const store of [SKIM_STORE, QUIZ_STORE] as const) {
      expect(deck[settled(store, {}, early({ index: 1 })).index].id).toBe("docker");
      // Đã đi hết bộ miễn phí: đứng sau câu cuối của bộ đó.
      expect(settled(store, {}, early({ index: 3 })).index).toBe(4);
    }
  });

  it("Given a saved place, Then it wins and the answers given meanwhile are kept", () => {
    expect(settled(QUIZ_STORE, old, early({ index: 1, results: { git: wrong } }))).toEqual({ index: 2, results: { "java-1": ok, git: wrong } });
  });

  it("Given an answer, then another filter, Then both filters are saved", () => {
    const moves = { "core:all:all": early({ results: { "java-1": wrong } }), "core:extended:devops:all": early({ index: 1, results: { k8s: ok } }, { area: "extended:devops" }) };
    const { questions: cards, areas: options, canOpen } = scopeOf("all")[0];
    expect(Object.fromEntries(settledMoves(QUIZ_STORE, {}, { questions: cards, areas: options, canOpen }, moves))).toEqual({
      "core:all:all": { index: 0, results: { "java-1": wrong } },
      // Hết câu mở rộng miễn phí (k8s) thì sang câu Pro kế tiếp (aws).
      "core:extended:devops:all": { index: 1, results: { k8s: ok } },
    });
    // Đã lưu rồi thì không lưu lại.
    expect(settledMoves(QUIZ_STORE, {}, { questions: cards, areas: options, canOpen }, { "core:all:all": early({}, { isEarly: false }) })).toEqual([]);
  });

  it("Given a restart, Then the saved place and results do not come back, also after moving on", () => {
    const saved = { "core:all:all": { index: 3, results: { "java-1": wrong } } };
    expect(settled(QUIZ_STORE, saved, early({}, { isRestart: true }))).toEqual({ index: 0, results: {} });
    expect(settled(QUIZ_STORE, saved, early({ index: 1, results: { "java-1": ok } }, { isRestart: true }))).toEqual({ index: 2, results: { "java-1": ok } });
    expect(settled(SKIM_STORE, { "core:all:all": 3 }, early({}, { isRestart: true })).index).toBe(0);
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
