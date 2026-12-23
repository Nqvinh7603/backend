import { describe, expect, it } from "vitest";
import { dayKey, DAY_MS } from "@/features/progress/leitner";
import { emptyStore, type Store } from "@/features/progress/schema";
import type { TodayCatalog, TodayInput } from "../today-task";
import { buildDeck, keepFlags, nextInTopics, toCard, type IndexRow } from "./deck";
import { levelOf } from "./system";

const NOW = new Date(2030, 4, 15, 10).getTime();
const row = (slug: string, more: Partial<IndexRow> = {}): IndexRow => ({ title: `Q ${slug}`, href: `/interview/t/${slug}/`, level: "junior", ...more });
const cards = [row("a"), row("b"), row("c"), row("pro", { pro: true }), row("max", { pro: true, max: true })].map(toCard);
const FREE = { isPro: false, hasMax: false };
const PRO = { isPro: true, hasMax: false };
const MAX = { isPro: true, hasMax: true };
const question = (slug: string) => ({ id: `kb-${slug}`, title: `Q ${slug}`, href: `/interview/t/${slug}/`, access: "free" as const });
const catalog: TodayCatalog = { questions: { junior: ["a", "b", "c"].map(question), mid: [], senior: [] }, posts: [], exercises: [], sql: [], simulations: [], labs: [], starters: { junior: { exercise: "", simulation: "" }, mid: { exercise: "", simulation: "" }, senior: { exercise: "", simulation: "" } } };
const input = (store: Partial<Store>): TodayInput => ({ locale: "vi", store: { ...emptyStore(), ...store }, now: NOW, isPro: false, level: "junior", goal: null, plan: null, catalog });
const due = (days: number) => ({ box: 1, due: NOW - days * DAY_MS, at: NOW - 9 * DAY_MS });
const slugs = (deck: ReturnType<typeof buildDeck>) => deck.items.map((item) => item.key);

describe("member deck", () => {
  it("Given due questions, Then the longest overdue comes first and the count is what is left", () => {
    const deck = buildDeck(input({ cards: { "kb-a": due(1), "kb-b": due(3) } }), cards, FREE);
    expect(deck).toMatchObject({ state: "review", count: 2 });
    expect(slugs(deck)).toEqual(["kb-b", "kb-a"]);
  });

  it("Given due questions the member cannot read, Then they are neither shown nor counted", () => {
    const store = { cards: { "kb-a": due(1), "kb-pro": due(2), "kb-max": due(3) } };
    expect(slugs(buildDeck(input(store), cards, FREE))).toEqual(["kb-a"]);
    expect(slugs(buildDeck(input(store), cards, PRO))).toEqual(["kb-pro", "kb-a"]);
    expect(buildDeck(input(store), cards, MAX).count).toBe(3);
  });

  it("Given a day's worth of reviews already done, Then nothing more is due today", () => {
    const deck = buildDeck(input({ cards: { "kb-a": due(1) }, days: { [dayKey(NOW)]: { cards: 20, topics: 0, code: 0 } } }), cards, FREE);
    expect(deck.state).toBe("done");
    expect(slugs(deck)).not.toContain("kb-a");
  });

  it("Given a new member, Then their first question is on top with two more behind it", () => {
    const deck = buildDeck(input({}), cards, FREE);
    expect(deck.items[0]).toMatchObject({ type: "question", reason: "first" });
    expect(slugs(deck)).toEqual(["kb-a", "kb-b", "kb-c"]);
  });

  it("Given the question index did not load, Then one card links to the review page", () => {
    expect(buildDeck(input({ cards: { "kb-a": due(1) } }), null, FREE)).toMatchObject({ state: "review", items: [{ type: "link", task: { kind: "review", count: 1 } }] });
  });

  it("Given a topic group, Then its next question is unlearned and readable", () => {
    const store = { ...emptyStore(), cards: { "kb-a": due(1), "kb-b": due(1), "kb-c": due(1) } };
    expect(nextInTopics(cards, ["t"], store, FREE)).toBeUndefined();
    expect(nextInTopics(cards, ["t"], store, PRO)?.id).toBe("kb-pro");
  });

  it("keeps command flags on one line", () => {
    expect(keepFlags("pull --rebase, git -f")).toBe("pull -\u2060-\u2060rebase, git -\u2060f");
    expect(keepFlags("a - b, all-in-one")).toBe("a - b, all-in-one");
  });

  it("fills a part by its real share, with a thin line once started", () => {
    expect([levelOf(0, 81), levelOf(1, 81), levelOf(40, 80), levelOf(80, 80)]).toEqual([0, 0.05, 0.5, 1]);
  });
});
