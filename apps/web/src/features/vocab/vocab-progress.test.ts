import { describe, expect, it } from "vitest";
import { buildQueue, DAY_MS, nextSchedule } from "../progress/leitner";
import { mergeStores } from "../progress/merge";
import { hasLegacyQuestions, migrateLegacyQuestions } from "../progress/migrate";
import { isQuestionCardId, questionCardId } from "../progress/question-ids";
import { emptyStore, type Store } from "../progress/schema";
import { isVocabCardId, vocabCardId } from "./ids";

const store = (patch: Partial<Store>): Store => ({ ...emptyStore(), ...patch });
const id = vocabCardId("idempotency-key");

describe("vocab cards in the progress store", () => {
  it("Given a term slug, When building its card id, Then it uses the vocab- prefix and is not an interview question id", () => {
    expect(id).toBe("vocab-idempotency-key");
    expect(isVocabCardId(id)).toBe(true);
    expect(isQuestionCardId(id)).toBe(false);
    expect(isVocabCardId(questionCardId("x"))).toBe(false);
  });

  it("Given a vocab card answered on two devices, When merged, Then the later answer wins like any other card", () => {
    const local = store({ cards: { [id]: { box: 3, due: 9_000, at: 100 } } });
    const remote = store({ cards: { [id]: { box: 1, due: 2_000, at: 500 } } });
    expect(mergeStores(local, remote).cards?.[id]).toEqual({ box: 1, due: 2_000, at: 500 });
  });

  it("Given vocab cards on one side and interview cards on the other, When merged, Then both are kept untouched", () => {
    const local = store({ cards: { [id]: { box: 2, due: 10, at: 1 } } });
    const remote = store({ cards: { "kb-a": { box: 4, due: 20, at: 2 } } });
    const merged = mergeStores(local, remote);
    expect(merged.cards).toEqual({ [id]: { box: 2, due: 10, at: 1 }, "kb-a": { box: 4, due: 20, at: 2 } });
    expect(mergeStores(merged, merged)).toEqual(merged);
  });

  it("Given a store with only vocab cards, When the legacy question migration runs, Then nothing changes", () => {
    const only = store({ cards: { [id]: { box: 1, due: 10, at: 1 } } });
    expect(hasLegacyQuestions(only)).toBe(false);
    expect(migrateLegacyQuestions(only, {})).toBe(only);
  });

  it("Given legacy interview keys next to vocab cards, When migrated, Then vocab cards survive", () => {
    const mixed = store({ cards: { [id]: { box: 1, due: 10, at: 1 }, "interview-old": { box: 2, due: 20, at: 2 } } });
    const migrated = migrateLegacyQuestions(mixed, { "interview-old": "new" });
    expect(migrated.cards).toEqual({ [id]: { box: 1, due: 10, at: 1 }, "kb-new": { box: 2, due: 20, at: 2 } });
  });

  it("Given due, future and unseen vocab cards, When a session queue is built, Then due cards come first, then unseen, future ones skipped", () => {
    const now = 10 * DAY_MS;
    const cards = ["a", "b", "c", "d"].map((slug) => ({ id: vocabCardId(slug) }));
    const schedules = { [vocabCardId("b")]: { box: 1, due: now - 1 }, [vocabCardId("c")]: nextSchedule(undefined, true, now) };
    expect(buildQueue(cards, schedules, now, 10).map((card) => card.id)).toEqual([vocabCardId("b"), vocabCardId("a"), vocabCardId("d")]);
  });
});
