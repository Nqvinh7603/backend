import { describe, expect, it } from "vitest";
import { buildQueue, DAY_MS, isDue, nextSchedule, startOfVnDay } from "./leitner";
import { mergeStores, sameStore } from "./merge";
import { emptyStore, type Store } from "./schema";

const store = (patch: Partial<Store>): Store => ({ ...emptyStore(), ...patch });

describe("mergeStores", () => {
  it("Given simulation progress on two devices, When merged, Then each flow keeps the furthest step and latest time", () => {
    const local = store({ sims: { a: { step: 3, at: 200 }, b: { step: 2, at: 50 } } });
    const remote = store({ sims: { a: { step: 5, at: 100 }, c: { step: 4, at: 300 } } });
    const merged = mergeStores(local, remote);
    expect(merged.sims).toEqual({ a: { step: 5, at: 200 }, b: { step: 2, at: 50 }, c: { step: 4, at: 300 } });
    expect(mergeStores(merged, remote)).toEqual(merged);
  });

  it("Given learned posts on both sides, When merged, Then the result is the union keeping the earlier time", () => {
    const local = store({ learned: { a: 200, b: 100 } });
    const remote = store({ learned: { a: 100, c: 300 } });
    expect(mergeStores(local, remote).learned).toEqual({ a: 100, b: 100, c: 300 });
  });

  it("Given lessons finished on both sides, When merged, Then the union keeps the first time each was finished", () => {
    const merged = mergeStores(store({ lessons: { "vong-lap-for": 200 } }), store({ lessons: { "vong-lap-for": 100, mang: 300 } }));
    expect(merged.lessons).toEqual({ "vong-lap-for": 100, mang: 300 });
  });

  it("Given the same card answered on both sides with `at`, When merged, Then the later answer wins even with an earlier due", () => {
    const local = store({ cards: { x: { box: 5, due: 9_000, at: 100 } } });
    const remote = store({ cards: { x: { box: 1, due: 2_000, at: 500 } } });
    expect(mergeStores(local, remote).cards?.x).toEqual({ box: 1, due: 2_000, at: 500 });
  });

  it("Given old-site cards without `at`, When merged, Then the later due wins and a tie goes to the higher box", () => {
    const later = mergeStores(store({ cards: { x: { box: 2, due: 100 } } }), store({ cards: { x: { box: 1, due: 300 } } }));
    expect(later.cards?.x).toEqual({ box: 1, due: 300 });
    const tie = mergeStores(store({ cards: { x: { box: 2, due: 100 } } }), store({ cards: { x: { box: 4, due: 100 } } }));
    expect(tie.cards?.x.box).toBe(4);
  });

  it("Given the same day logged on both devices, When merged, Then each counter takes the max and done tags are united", () => {
    const local = store({ days: { "2026-11-24": { cards: 5, topics: 1, code: 0, done: ["topics:a"] } } });
    const remote = store({ days: { "2026-11-24": { cards: 3, topics: 1, code: 2, interviews: 4, done: ["topics:b"] } } });
    expect(mergeStores(local, remote).days?.["2026-11-24"]).toEqual({ cards: 5, topics: 2, code: 2, interviews: 4, done: ["topics:a", "topics:b"] });
  });

  it("Given different days on each side, When merged, Then all days are kept", () => {
    const merged = mergeStores(store({ days: { d1: { cards: 1, topics: 0, code: 0 } } }), store({ days: { d2: { cards: 2, topics: 0, code: 0 } } }));
    expect(Object.keys(merged.days ?? {}).sort()).toEqual(["d1", "d2"]);
  });

  it("Given reading, nodes, labs and solved on both sides, When merged, Then each keeps the furthest progress", () => {
    const local = store({ reading: { p: { percent: 80, at: 1 } }, nodes: { n: "doing" }, labs: { l: [0, 2] }, solved: { s: 1 } });
    const remote = store({ reading: { p: { percent: 40, at: 9 } }, nodes: { n: "done" }, labs: { l: [1, 2] }, solved: { s: 3 } });
    const merged = mergeStores(local, remote);
    expect(merged.reading.p).toEqual({ percent: 80, at: 9 });
    expect(merged.nodes.n).toBe("done");
    expect(merged.labs?.l).toEqual([0, 1, 2]);
    expect(merged.solved?.s).toBe(3);
  });

  it("Given interview scores on both sides, When merged, Then the latest score per question wins", () => {
    const merged = mergeStores(store({ interview: { q: { score: 2, at: 10 } } }), store({ interview: { q: { score: 5, at: 20 } } }));
    expect(merged.interview?.q).toEqual({ score: 5, at: 20 });
  });

  it("Given plans on both sides, When merged, Then the one changed later wins, and without timestamps the local one wins", () => {
    const remoteLater = mergeStores(store({ plan: { perDay: 1, scope: "core" }, planAt: 1 }), store({ plan: { perDay: 3, scope: "all" }, planAt: 2 }));
    expect(remoteLater.plan).toEqual({ perDay: 3, scope: "all" });
    const noTimes = mergeStores(store({ plan: { perDay: 1, scope: "core" } }), store({ plan: { perDay: 3, scope: "all" } }));
    expect(noTimes.plan).toEqual({ perDay: 1, scope: "core" });
    const onlyRemote = mergeStores(store({}), store({ plan: { perDay: 2, scope: "core" } }));
    expect(onlyRemote.plan).toEqual({ perDay: 2, scope: "core" });
  });

  it("Given an item saved on one device and saved items only on the other, When merged, Then all saved items are kept", () => {
    const merged = mergeStores(store({ saved: { "post:a": { at: 10 } } }), store({ saved: { "question:q": { at: 20 } } }));
    expect(merged.saved).toEqual({ "post:a": { at: 10 }, "question:q": { at: 20 } });
  });

  it("Given code edited on two devices, When merged either way, Then the later edit wins and solved keeps the earliest set", () => {
    const here = store({ code: { lab: { source: "new", at: 20 } }, solved: { lab: 5 } });
    const there = store({ code: { lab: { source: "old", at: 10 }, other: { source: "x", at: 1 } } });
    expect(mergeStores(here, there).code).toEqual({ lab: { source: "new", at: 20 }, other: { source: "x", at: 1 } });
    expect(mergeStores(there, here).code?.lab).toEqual({ source: "new", at: 20 });
    expect(mergeStores(there, here).solved).toEqual({ lab: 5 });
  });

  it("Given an item unsaved on one device after it was saved on the other, When merged either way, Then it stays unsaved (no resurrection)", () => {
    const unsavedHere = store({ saved: { "post:a": { at: 50, off: true } } });
    const stillSavedThere = store({ saved: { "post:a": { at: 10 } } });
    expect(mergeStores(unsavedHere, stillSavedThere).saved?.["post:a"]).toEqual({ at: 50, off: true });
    expect(mergeStores(stillSavedThere, unsavedHere).saved?.["post:a"]).toEqual({ at: 50, off: true });
  });

  it("Given an item saved again after an older unsave elsewhere, When merged, Then the later save wins", () => {
    const merged = mergeStores(store({ saved: { "post:a": { at: 10, off: true } } }), store({ saved: { "post:a": { at: 90 } } }));
    expect(merged.saved?.["post:a"]).toEqual({ at: 90 });
  });

  it("Given a save and an unsave at the same instant, When merged in either order, Then unsave wins on both (deterministic)", () => {
    const saved = store({ saved: { k: { at: 5 } } });
    const unsaved = store({ saved: { k: { at: 5, off: true } } });
    expect(mergeStores(saved, unsaved).saved?.k).toEqual({ at: 5, off: true });
    expect(mergeStores(unsaved, saved).saved?.k).toEqual({ at: 5, off: true });
  });

  it("Given saved items, When merged again with either side, Then nothing changes (idempotent)", () => {
    const local = store({ saved: { a: { at: 1 }, b: { at: 9, off: true } } });
    const remote = store({ saved: { a: { at: 3, off: true }, b: { at: 2 }, c: { at: 4 } } });
    const once = mergeStores(local, remote);
    expect(once.saved).toEqual({ a: { at: 3, off: true }, b: { at: 9, off: true }, c: { at: 4 } });
    expect(sameStore(mergeStores(once, remote), once)).toBe(true);
    expect(sameStore(mergeStores(remote, once), once)).toBe(true);
  });

  it("Given a remote value that is not a progress store (null or junk), When merged, Then local is returned unchanged", () => {
    const local = store({ learned: { a: 1 } });
    expect(mergeStores(local, null)).toBe(local);
    expect(mergeStores(local, { version: 2 })).toBe(local);
  });

  it("Given unknown extra fields, When merged, Then they are preserved", () => {
    const remote = { ...store({}), futureField: { x: 1 } };
    expect((mergeStores(store({}), remote) as Store & { futureField?: unknown }).futureField).toEqual({ x: 1 });
  });

  it("Given any two stores, When the result is merged again with either side, Then nothing changes (idempotent)", () => {
    const local = store({ learned: { a: 1 }, cards: { x: { box: 2, due: 5, at: 1 } }, days: { d: { cards: 2, topics: 1, code: 0, done: ["topics:z"] } } });
    const remote = store({ learned: { b: 2 }, cards: { x: { box: 3, due: 9, at: 4 } }, days: { d: { cards: 1, topics: 3, code: 0 } } });
    const once = mergeStores(local, remote);
    expect(sameStore(mergeStores(once, remote), once)).toBe(true);
    expect(sameStore(mergeStores(once, local), once)).toBe(true);
    expect(sameStore(mergeStores(local, local), local)).toBe(true);
  });

  it("Given inputs, When merged, Then neither input is mutated", () => {
    const local = store({ learned: { a: 1 } });
    const remote = store({ learned: { b: 2 } });
    mergeStores(local, remote);
    expect(local.learned).toEqual({ a: 1 });
    expect(remote.learned).toEqual({ b: 2 });
  });
});

describe("Leitner scheduling", () => {
  const vn = (iso: string) => Date.parse(`${iso}+07:00`);

  it("Given a new card, When remembered late in the evening, Then it goes to box 1, due from 00:00 the next day in Vietnam", () => {
    const now = vn("2027-03-01T23:59:59");
    expect(nextSchedule(undefined, true, now)).toEqual({ box: 1, due: vn("2027-03-02T00:00:00"), at: now });
    expect(nextSchedule(undefined, true, now + 1000).due).toBe(vn("2027-03-03T00:00:00"));
  });

  it("Given progress saved with the hour of the study session, When its due day starts in Vietnam, Then the card is already due", () => {
    const saved = { box: 1, due: vn("2027-03-02T22:15:00") };
    expect(isDue(saved, vn("2027-03-01T23:59:59"))).toBe(false);
    expect(isDue(saved, vn("2027-03-02T00:00:00"))).toBe(true);
    expect(isDue(undefined, vn("2027-03-02T00:00:00"))).toBe(false);
    expect(buildQueue([{ id: "a" }], { a: saved }, vn("2027-03-02T07:00:00"), 5)).toHaveLength(1);
    expect(buildQueue([{ id: "a" }], { a: saved }, vn("2027-03-01T23:00:00"), 5)).toHaveLength(0);
  });

  it("Given a card in box 4, When remembered twice, Then it caps at box 5 with 16 days", () => {
    const once = nextSchedule({ box: 4, due: 0 }, true, 0);
    expect(once).toMatchObject({ box: 5, due: startOfVnDay(0) + 16 * DAY_MS });
    expect(nextSchedule(once, true, 0).box).toBe(5);
  });

  it("Given a card in box 5, When forgotten, Then it goes back to box 1", () => {
    expect(nextSchedule({ box: 5, due: 0 }, false, 10)).toEqual({ box: 1, due: startOfVnDay(10) + DAY_MS, at: 10 });
  });

  it("Given due, future and unseen cards, When a queue is built, Then due cards come first by due date, then unseen, and future ones are skipped", () => {
    const cards = ["future", "unseen1", "dueLate", "dueEarly", "unseen2"].map((id) => ({ id }));
    const schedules = { future: { box: 1, due: DAY_MS }, dueLate: { box: 1, due: 90 }, dueEarly: { box: 1, due: 10 } };
    expect(buildQueue(cards, schedules, 100, 10).map((card) => card.id)).toEqual(["dueEarly", "dueLate", "unseen1", "unseen2"]);
    expect(buildQueue(cards, schedules, 100, 3)).toHaveLength(3);
  });
});
