import { describe, expect, it } from "vitest";
import { dayKey, DAY_MS } from "@/features/progress/leitner";
import { emptyStore, type Store } from "@/features/progress/schema";
import { taskCopy } from "./today-strings";
import { dueTomorrow, REVIEW_PER_DAY, todayView, type TodayCatalog, type TodayInput } from "./today-task";

const NOW = new Date(2030, 4, 15, 10).getTime();
const HOUR = 3_600_000;

const question = (id: string, access: "free" | "pro" = "free") => ({ id: `kb-${id}`, title: `Q ${id}`, href: `/interview/t/${id}/`, access });
const catalog: TodayCatalog = {
  questions: { junior: [question("j1"), question("j2"), question("jp", "pro")], mid: [question("m1")], senior: [question("s1")] },
  posts: [
    { id: "junior-post", title: "Junior post", minutes: 5, access: "free", level: "junior" },
    { id: "mid-pro", title: "Mid Pro post", minutes: 6, access: "pro_only", level: "mid" },
    { id: "mid-post", title: "Mid post", minutes: 7, access: "free", level: "mid" },
  ],
  exercises: [
    { id: "easy", title: "Easy code", minutes: 10, access: "free" },
    { id: "paid", title: "Paid code", minutes: 10, access: "pro_only" },
  ],
  sql: [{ id: "sql:count", title: "Count", minutes: 6, access: "free" }],
  simulations: [{ id: "cache", title: "Cache", minutes: 4, access: "free", total: 6 }],
  labs: [{ id: "lab-1", title: "Lab 1", minutes: 60, access: "free", total: 4 }],
  starters: { junior: { exercise: "easy", simulation: "cache" }, mid: { exercise: "easy", simulation: "cache" }, senior: { exercise: "easy", simulation: "cache" } },
};
const learned = (at = NOW - 3 * DAY_MS, due = NOW + 5 * DAY_MS) => ({ box: 2, due, at });
const view = (store: Partial<Store>, input: Partial<TodayInput> = {}) => todayView({ locale: "vi", store: { ...emptyStore(), ...store }, now: NOW, isPro: false, level: "junior", goal: null, plan: null, catalog, ...input });
const plan = (items: object[]) => ({ interviewDate: "2030-05-20", startDate: "2030-05-14", days: 5, today: 2, level: "junior", focusTopics: [], weakTopics: [], pro: false, total: 2, done: 0, plan: [{ day: 1, date: "2030-05-14", items }] }) as unknown as TodayInput["plan"];
const entry = (slug: string, more: object = {}) => ({ id: 1, kind: "question", topic: "sql", slug, titleVi: `Plan ${slug}`, titleEn: `Plan ${slug} en`, locked: false, done: false, ...more });

describe("today's task", () => {
  it("Given a brand-new member, Then the first free question of their level", () => {
    expect(view({}, { level: "mid" })).toEqual({ state: "todo", task: { kind: "question", title: "Q m1", href: "/interview/t/m1/", isFirst: true } });
  });

  it("Given cards due for review, Then review comes before unfinished work", () => {
    const store = { cards: { "kb-j1": learned(NOW - DAY_MS, NOW - HOUR), "kb-j2": learned() }, reading: { "junior-post": { percent: 40, at: NOW - HOUR } } };
    expect(view(store)).toEqual({ state: "todo", task: { kind: "review", count: 1 } });
  });

  it("Given a member back after a long break, Then at most one day's worth of reviews, and none once that is done", () => {
    const cards = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`kb-x${i}`, learned(NOW - 90 * DAY_MS, NOW - 60 * DAY_MS)]));
    expect(view({ cards }).task).toEqual({ kind: "review", count: REVIEW_PER_DAY });
    const after = view({ cards, days: { [dayKey(NOW)]: { cards: REVIEW_PER_DAY, topics: 0, code: 0 } } });
    expect(after.state).toBe("done");
    expect(after.task.kind).not.toBe("review");
  });

  it("Given vocabulary cards due, Then they do not count as interview reviews", () => {
    expect(view({ cards: { "vocab-x": learned(NOW - DAY_MS, NOW - HOUR) } }).task.kind).toBe("question");
  });

  it("Given several unfinished things, Then the most recent one", () => {
    const store = { reading: { "junior-post": { percent: 40, at: NOW - 5 * HOUR } }, code: { "sql:count": { source: "select 1", at: NOW - 2 * HOUR } }, sims: { cache: { step: 3, at: NOW - 4 * HOUR } } };
    expect(view(store).task).toMatchObject({ kind: "continue", source: "sql", href: "/practice/sql/count/" });
  });

  it("Given an unfinished simulation on the English site, Then the link keeps /en and says how far they got", () => {
    const { task } = view({ sims: { cache: { step: 3, at: NOW - HOUR } } }, { locale: "en" });
    expect(task).toMatchObject({ href: "/en/architecture/cache/", step: 3, total: 6 });
    expect(taskCopy("en", task).note).toBe("You finished 3 of 6 steps in this simulation.");
  });

  it("Given work that is solved, learned, or left over a month ago, Then it is not offered again", () => {
    const store = { reading: { "junior-post": { percent: 60, at: NOW - 31 * DAY_MS }, "mid-post": { percent: 60, at: NOW - HOUR } }, learned: { "mid-post": NOW - DAY_MS }, code: { easy: { source: "x", at: NOW - HOUR } }, solved: { easy: NOW - DAY_MS } };
    expect(view(store).task.kind).toBe("question");
  });

  it("Given a paid exercise left unfinished after Pro ended, Then a free member is not sent to a lock, a Pro member continues", () => {
    const store = { code: { paid: { source: "x", at: NOW - HOUR } } };
    expect(view(store).task.kind).toBe("question");
    expect(view(store, { isPro: true }).task).toMatchObject({ kind: "continue", title: "Paid code" });
  });

  it("Given a plan for the interview date, Then its first open question, skipping locked, ticked and studied ones", () => {
    const items = [entry("a", { locked: true }), entry("b", { done: true }), entry("c"), entry("d")];
    expect(view({ cards: { "kb-c": learned() } }, { plan: plan(items) }).task).toEqual({ kind: "question", title: "Plan d", href: "/interview/sql/d/", day: 2, isFirst: false });
  });

  it("Given an interview within two weeks, Then questions only; with more time, a first exercise then a first simulation", () => {
    const cards = { "kb-j1": learned() };
    expect(view({ cards }, { goal: "two_weeks" }).task).toMatchObject({ kind: "question", title: "Q j2" });
    expect(view({ cards }, { goal: "one_two_months" }).task).toMatchObject({ kind: "start", source: "code", href: "/practice/easy/" });
    expect(view({ cards, solved: { easy: NOW - DAY_MS } }, { goal: "one_two_months" }).task).toMatchObject({ kind: "start", source: "simulation" });
  });

  it("Given a member who just wants to learn, Then the next readable post of their level", () => {
    expect(view({}, { goal: "learning", level: "mid" }).task).toMatchObject({ kind: "start", source: "post", title: "Mid post" });
  });

  it("Given every free question is studied, Then a free member gets a post and a Pro member the next Pro question", () => {
    const store = { cards: { "kb-j1": learned(), "kb-j2": learned() } };
    expect(view(store, { goal: "two_weeks" }).task).toMatchObject({ kind: "start", source: "post" });
    expect(view(store, { goal: "two_weeks", isPro: true }).task).toMatchObject({ kind: "question", title: "Q jp" });
  });

  it("Given three cards today and nothing due, Then done for today with one more to do", () => {
    const store = { cards: { "kb-j1": learned(NOW - HOUR, NOW + DAY_MS) }, days: { [dayKey(NOW)]: { cards: 3, topics: 0, code: 0 } } };
    expect(view(store, { goal: "two_weeks" })).toMatchObject({ state: "done", task: { kind: "question", title: "Q j2" } });
    expect(dueTomorrow({ ...emptyStore(), ...store }, NOW)).toBe(1);
  });

  it("Given two cards today, Then the day is not done yet; an exercise solved today finishes it", () => {
    expect(view({ days: { [dayKey(NOW)]: { cards: 2, topics: 0, code: 0 } } }).state).toBe("todo");
    expect(view({ solved: { easy: NOW - HOUR } }).state).toBe("done");
  });

  it("Given nothing left to suggest, Then the roadmap", () => {
    const empty = { ...catalog, questions: { junior: [], mid: [], senior: [] }, posts: [] };
    expect(view({}, { catalog: empty }).task).toEqual({ kind: "roadmap" });
  });
});
