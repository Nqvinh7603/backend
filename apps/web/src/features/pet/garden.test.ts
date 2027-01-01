import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DAY_MS } from "@/features/progress/leitner";
import { mergeStores } from "@/features/progress/merge";
import { emptyStore, isEmptyStore, type Garden, type Store } from "@/features/progress/schema";
import { cropOfGroup, fedTotal, foodLeft, GIFT_MEALS, isPetId, levelOf, newGarden, plotOf, RARE, skyOf, ZODIAC, zodiacOf } from "./garden";

const NOW = Date.parse("2026-03-10T05:00:00Z");
const garden = (patch: Partial<Garden>): Garden => ({ got: {}, fed: {}, ...patch });
const store = (patch: Partial<Store>): Store => ({ ...emptyStore(), ...patch });

describe("food and levels", () => {
  it("Given harvests and feedings, When counting, Then food is the difference and never below zero", () => {
    expect(foodLeft(undefined)).toBe(0);
    expect(foodLeft(garden({ got: { "2026-03-01": 4, "2026-03-02": 2 }, fed: { "2026-03-02:ty": 5 } }))).toBe(1);
    expect(foodLeft(garden({ got: { "2026-03-01": 2 }, fed: { "2026-03-01:ty": 2, "2026-03-01:ran": 2 } }))).toBe(0);
  });

  it("Given a new garden, Then the gift grows the first pet once, and two devices opening it still share one gift", () => {
    expect(foodLeft(newGarden())).toBe(GIFT_MEALS);
    expect(levelOf(GIFT_MEALS).stage).toBe("baby");
    expect(foodLeft(mergeStores(store({ garden: newGarden() }), store({ garden: newGarden() })).garden)).toBe(GIFT_MEALS);
  });

  it("Given several pets were fed, Then each pet counts only its own meals", () => {
    const g = garden({ fed: { "2026-03-01:ran": 3, "2026-03-02:ran": 4, "2026-03-02:lan": 9 } });
    expect(fedTotal(g, "ran")).toBe(7);
    expect(fedTotal(g, "lan")).toBe(9);
    expect(fedTotal(g, "ty")).toBe(0);
  });

  it.each([
    [0, 1, "newborn", 0, 3],
    [2, 1, "newborn", 2, 3],
    [3, 2, "baby", 0, 5],
    [14, 3, "baby", 6, 7],
    [15, 4, "adult", 0, 10],
    [150, 10, "adult", 0, 50],
    [251, 12, "adult", 1, 50],
  ] as const)("Given %i meals, Then level %i, stage %s, %i of %i", (fed, level, stage, have, need) => {
    expect(levelOf(fed)).toEqual({ level, stage, have, need });
  });

  it("Given more meals, Then the level never goes down", () => {
    for (let fed = 1; fed < 400; fed++) expect(levelOf(fed).level).toBeGreaterThanOrEqual(levelOf(fed - 1).level);
  });
});

describe("zodiac", () => {
  it.each([[1996, "ty"], [1997, "suu"], [1998, "dan"], [1999, "mao"], [2000, "rong"], [2001, "ran"], [2003, "mui"], [2007, "hoi"]] as const)("Given birth year %i, Then %s", (year, pet) => {
    expect(zodiacOf(year, 2026)).toBe(pet);
  });
  it("Given a year that cannot be a birth year, Then nothing", () => {
    for (const year of [0, 1929, 2027, 2000.5, NaN]) expect(zodiacOf(year, 2026)).toBeNull();
  });
  it("Then ids are unique and recognised", () => {
    const all = [...ZODIAC, ...RARE];
    expect(new Set(all).size).toBe(15);
    expect(all.every(isPetId)).toBe(true);
    expect(isPetId("cat")).toBe(false);
    expect(isPetId(undefined)).toBe(false);
  });
});

describe("plotOf", () => {
  const card = (box: number, days: number) => ({ box, due: NOW + days * DAY_MS });

  it("Given no cards, Then an empty plot", () => {
    expect(plotOf(undefined, NOW)).toEqual({ ripe: 0, growing: 0, nextInDays: null, shown: [] });
  });

  it("Given due and waiting cards, Then ripe ones come first, longest wait first, and the rest by day", () => {
    const plot = plotOf({ later: card(5, 12), soon: card(3, 1), due: card(1, 0), overdue: card(2, -3) }, NOW);
    expect(plot.shown).toEqual([
      { id: "overdue", growth: 2, inDays: 0 },
      { id: "due", growth: 2, inDays: 0 },
      { id: "soon", growth: 1, inDays: 1 },
      { id: "later", growth: 0, inDays: 12 },
    ]);
    expect(plot).toMatchObject({ ripe: 2, growing: 2, nextInDays: 1 });
  });

  it("Given many cards, Then only the first few are drawn but all are counted", () => {
    const cards = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`c${i}`, card(3, i < 10 ? 0 : 3)]));
    const plot = plotOf(cards, NOW, 8);
    expect(plot.shown).toHaveLength(8);
    expect(plot).toMatchObject({ ripe: 10, growing: 30 });
  });
});

describe("merging the garden", () => {
  const a = garden({ got: { d1: 3, d2: 1 }, fed: { "d1:ty": 2 }, pick: { id: "ty", at: 10 } });
  const b = garden({ got: { d1: 2, d3: 5 }, fed: { "d1:ty": 1, "d3:ran": 4 }, pick: { id: "ran", at: 20 } });

  it("Given two devices, When merged, Then each counter keeps the larger value and the latest pick wins", () => {
    const merged = mergeStores(store({ garden: a }), store({ garden: b }));
    expect(merged.garden).toEqual({ got: { d1: 3, d2: 1, d3: 5 }, fed: { "d1:ty": 2, "d3:ran": 4 }, pick: { id: "ran", at: 20 } });
    expect(mergeStores(store({ garden: b }), store({ garden: a })).garden).toEqual(merged.garden);
  });

  it("Given a merged result, When merged again with either side, Then nothing changes", () => {
    const merged = mergeStores(store({ garden: a }), store({ garden: b }));
    expect(mergeStores(merged, store({ garden: a }))).toEqual(merged);
    expect(mergeStores(merged, store({ garden: b }))).toEqual(merged);
    expect(mergeStores(merged, merged)).toEqual(merged);
  });

  it("Given only one side has a garden, Then it is kept; Given none, Then no key appears", () => {
    expect(mergeStores(store({}), store({ garden: b })).garden).toEqual(b);
    expect(mergeStores(store({ garden: a }), store({})).garden).toEqual(a);
    expect("garden" in mergeStores(store({}), store({}))).toBe(false);
  });

  it("Given a garden and nothing else, Then the store is not empty", () => {
    expect(isEmptyStore(store({ garden: garden({}) }))).toBe(false);
    expect(isEmptyStore(store({}))).toBe(true);
  });
});

describe("grading, picking and feeding", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());
  const load = async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => void memory.set(key, value) });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("document", { dispatchEvent: () => true });
    return import("@/features/progress/store");
  };

  it("Given no garden, When a due card is remembered, Then no garden is created", async () => {
    const progress = await load();
    progress.gradeCard("kb-a", true, NOW);
    progress.gradeCard("kb-a", true, NOW + DAY_MS);
    expect(progress.getProgress().garden).toBeUndefined();
  });

  it("Given a garden, When cards are graded, Then only a due card that is remembered gives food, once", async () => {
    const progress = await load();
    progress.openGarden();
    progress.gradeCard("kb-a", true, NOW);
    expect(foodLeft(progress.getProgress().garden)).toBe(GIFT_MEALS);
    progress.gradeCard("kb-a", true, NOW + DAY_MS);
    expect(foodLeft(progress.getProgress().garden)).toBe(GIFT_MEALS + 1);
    progress.gradeCard("kb-a", true, NOW + DAY_MS);
    expect(foodLeft(progress.getProgress().garden)).toBe(GIFT_MEALS + 1);
    progress.gradeCard("kb-b", false, NOW);
    progress.gradeCard("kb-b", false, NOW + DAY_MS);
    expect(foodLeft(progress.getProgress().garden)).toBe(GIFT_MEALS + 1);
  });

  it("Given a garden or none, Then the review schedule is the same", async () => {
    const grade = (progress: Awaited<ReturnType<typeof load>>) => {
      [0, 1, 1, 3, 9].forEach((day, index) => progress.gradeCard("kb-a", index !== 3, NOW + day * DAY_MS));
      return { cards: progress.getProgress().cards, days: progress.getProgress().days };
    };
    const plain = grade(await load());
    vi.resetModules();
    const withGarden = await load();
    withGarden.openGarden();
    expect(grade(withGarden)).toEqual(plain);
  });

  it("Given food, When feeding, Then it goes to that pet until nothing is left", async () => {
    const progress = await load();
    progress.openGarden();
    progress.gradeCard("kb-a", true, NOW);
    progress.gradeCard("kb-a", true, NOW + DAY_MS);
    progress.pickPet("mao", NOW);
    expect(Array.from({ length: GIFT_MEALS + 2 }, () => progress.feedPet("mao", NOW))).toEqual([...Array.from({ length: GIFT_MEALS + 1 }, () => true), false]);
    const { garden: saved } = progress.getProgress();
    expect(saved?.pick).toEqual({ id: "mao", at: NOW });
    expect(fedTotal(saved, "mao")).toBe(GIFT_MEALS + 1);
    expect(foodLeft(saved)).toBe(0);
  });
});

it("maps question groups to crops and hours to sky", () => {
  expect([cropOfGroup("java"), cropOfGroup("database"), cropOfGroup("distributed"), cropOfGroup(undefined)]).toEqual(["java", "sql", "sys", "sys"]);
  expect([5, 6, 16, 17, 19].map(skyOf)).toEqual(["night", "day", "day", "dusk", "night"]);
});
