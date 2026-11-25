import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mergeStores, sameStore } from "./merge";
import { hasLegacyQuestions, migrateLegacyQuestions, type LegacyQuestionMap } from "./migrate";
import { emptyStore, type Store } from "./schema";

const store = (patch: Partial<Store>): Store => ({ ...emptyStore(), ...patch });

// Hai câu cũ tiếng Việt và bản tiếng Anh của câu đầu cùng gộp vào một câu mới; một câu bị bỏ.
const MAP: LegacyQuestionMap = {
  "interview-arraylist-khac-linkedlist": "arraylist-vs-linkedlist",
  "interview-khi-nao-dung-linkedlist": "arraylist-vs-linkedlist",
  "interview-arraylist-vs-linkedlist": "arraylist-vs-linkedlist",
  "interview-hashmap-hoat-dong-ra-sao": "hashmap-internals",
  "interview-cau-bai-tap-rieng": null,
};

const migrate = (value: Store) => migrateLegacyQuestions(value, MAP);

describe("migrateLegacyQuestions", () => {
  it("Given a store without legacy question keys, When migrated, Then the very same object is returned", () => {
    const current = store({ cards: { "kb-hashmap-internals": { box: 2, due: 5, at: 1 }, other: { box: 1, due: 1 } } });
    expect(hasLegacyQuestions(current)).toBe(false);
    expect(migrate(current)).toBe(current);
  });

  it("Given Leitner cards under legacy ids, When migrated, Then they move to kb-<slug> and legacy keys are removed", () => {
    const result = migrate(store({ cards: { "interview-hashmap-hoat-dong-ra-sao": { box: 3, due: 900, at: 100 }, "flashcard-x": { box: 1, due: 1 } } }));
    expect(result.cards).toEqual({ "kb-hashmap-internals": { box: 3, due: 900, at: 100 }, "flashcard-x": { box: 1, due: 1 } });
    expect(hasLegacyQuestions(result)).toBe(false);
  });

  it("Given several legacy questions (vi and en) merged into one new question, When migrated, Then the latest answer wins", () => {
    const result = migrate(
      store({
        cards: {
          "interview-arraylist-khac-linkedlist": { box: 4, due: 5_000, at: 300 },
          "interview-khi-nao-dung-linkedlist": { box: 1, due: 9_000, at: 700 },
          "interview-arraylist-vs-linkedlist": { box: 5, due: 99_000 },
        },
      }),
    );
    expect(result.cards).toEqual({ "kb-arraylist-vs-linkedlist": { box: 1, due: 9_000, at: 700 } });
  });

  it("Given the new key already has a newer answer, When a stale legacy key comes back, Then the newer answer is kept", () => {
    const result = migrate(store({ cards: { "kb-arraylist-vs-linkedlist": { box: 2, due: 3_000, at: 800 }, "interview-arraylist-khac-linkedlist": { box: 5, due: 99_000, at: 200 } } }));
    expect(result.cards).toEqual({ "kb-arraylist-vs-linkedlist": { box: 2, due: 3_000, at: 800 } });
  });

  it("Given an old card without `at` (very old data) and a new card with `at`, When migrated, Then the card with `at` wins even with an earlier due", () => {
    const result = migrate(store({ cards: { "kb-hashmap-internals": { box: 1, due: 10, at: 5 }, "interview-hashmap-hoat-dong-ra-sao": { box: 5, due: 99_999 } } }));
    expect(result.cards?.["kb-hashmap-internals"]).toEqual({ box: 1, due: 10, at: 5 });
  });

  it("Given dropped or unknown legacy ids, When migrated, Then their progress is removed (the questions no longer exist)", () => {
    const result = migrate(store({ cards: { "interview-cau-bai-tap-rieng": { box: 1, due: 1, at: 1 }, "interview-khong-co-trong-bang": { box: 1, due: 1, at: 1 } }, interview: { "interview-cau-bai-tap-rieng": { score: 2, at: 1 } } }));
    expect(result.cards).toEqual({});
    expect(result.interview).toEqual({});
  });

  it("Given mock-interview scores under legacy ids, When migrated, Then the latest score is kept under the new id", () => {
    const result = migrate(store({ interview: { "interview-arraylist-khac-linkedlist": { score: 2, at: 10 }, "interview-khi-nao-dung-linkedlist": { score: 5, at: 20 } } }));
    expect(result.interview).toEqual({ "kb-arraylist-vs-linkedlist": { score: 5, at: 20 } });
  });

  it("Given saved legacy questions (including an unsave tombstone), When migrated, Then they become question:kb-<slug> with the latest click winning", () => {
    const result = migrate(
      store({
        saved: {
          "post:java-collections": { at: 1 },
          "question:interview-arraylist-khac-linkedlist": { at: 10 },
          "question:interview-khi-nao-dung-linkedlist": { at: 30, off: true },
          "question:interview-hashmap-hoat-dong-ra-sao": { at: 40 },
          "question:interview-cau-bai-tap-rieng": { at: 50 },
        },
      }),
    );
    expect(result.saved).toEqual({ "post:java-collections": { at: 1 }, "question:kb-arraylist-vs-linkedlist": { at: 30, off: true }, "question:kb-hashmap-internals": { at: 40 } });
  });

  it("Given a migrated store, When migrated again, Then nothing changes (idempotent)", () => {
    const once = migrate(store({ cards: { "interview-arraylist-khac-linkedlist": { box: 2, due: 10, at: 3 } }, saved: { "question:interview-hashmap-hoat-dong-ra-sao": { at: 4 } } }));
    expect(migrate(once)).toBe(once);
  });

  it("Given two devices — one migrated, one still on legacy ids — When synced in either order and migrated, Then both converge to the same store", () => {
    const legacyDevice = store({ cards: { "interview-arraylist-khac-linkedlist": { box: 3, due: 4_000, at: 100 }, "interview-hashmap-hoat-dong-ra-sao": { box: 1, due: 2_000, at: 50 } }, saved: { "question:interview-hashmap-hoat-dong-ra-sao": { at: 60 } } });
    const migratedDevice = migrate(store({ cards: { "interview-arraylist-khac-linkedlist": { box: 3, due: 4_000, at: 100 } } }));
    const answeredLater = { ...migratedDevice, cards: { ...migratedDevice.cards, "kb-arraylist-vs-linkedlist": { box: 4, due: 8_000, at: 900 } } };
    const a = migrate(mergeStores(answeredLater, legacyDevice));
    const b = migrate(mergeStores(legacyDevice, answeredLater));
    expect(sameStore(a, b)).toBe(true);
    expect(a.cards).toEqual({ "kb-arraylist-vs-linkedlist": { box: 4, due: 8_000, at: 900 }, "kb-hashmap-internals": { box: 1, due: 2_000, at: 50 } });
    expect(a.saved).toEqual({ "question:kb-hashmap-internals": { at: 60 } });
    // Gộp lại kết quả với bản cũ lần nữa rồi chuyển: không đổi gì.
    expect(sameStore(migrate(mergeStores(a, legacyDevice)), a)).toBe(true);
  });
});

describe("legacy-question-map.json", () => {
  const map = JSON.parse(fs.readFileSync(path.join(__dirname, "legacy-question-map.json"), "utf8")) as LegacyQuestionMap;
  const contentDir = path.join(__dirname, "../../../../../src/content/interview");
  const slugs = new Set<string>();
  for (const locale of ["vi", "en"]) {
    const dir = path.join(contentDir, locale);
    if (!fs.existsSync(dir)) continue;
    for (const topic of fs.readdirSync(dir)) for (const file of fs.readdirSync(path.join(dir, topic))) if (/^[^_].*\.md$/.test(file)) slugs.add(file.slice(0, -3));
  }

  it("Given the committed map, Then every key is a legacy id and every target is an existing question slug (or null)", () => {
    for (const [legacyId, slug] of Object.entries(map)) {
      expect(legacyId.startsWith("interview-")).toBe(true);
      if (slug !== null) expect(slugs.has(slug), `${legacyId} -> ${slug}`).toBe(true);
    }
  });
});
