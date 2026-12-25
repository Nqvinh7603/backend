import { afterEach, describe, expect, it, vi } from "vitest";
import { loadProAnswer, optionOrder, questionTotal, sameIdeaCard, type QuestionCard } from "./deck";

describe("optionOrder", () => {
  it("Given a question id, Then it returns a permutation of the four options", () => {
    expect([...optionOrder("kb-hashmap")].sort()).toEqual([0, 1, 2, 3]);
  });

  it("Given the same id twice, Then the order is the same (server and browser agree)", () => {
    expect(optionOrder("kb-x")).toEqual(optionOrder("kb-x"));
  });

  it("Given many ids, Then the original first option lands in every position", () => {
    const positions = new Set(Array.from({ length: 40 }, (_, i) => optionOrder(`kb-${i}`).indexOf(0)));
    expect(positions.size).toBe(4);
  });
});

describe("questionTotal", () => {
  const card = (id: string) => ({ id });

  it("Given the filtered deck, Then the total is the number of questions in it (same number for home hero and interview header)", () => {
    expect(questionTotal([card("a"), card("b"), card("c")])).toBe(3);
  });

  it("Given a question listed twice, Then it is counted once", () => {
    expect(questionTotal([card("a"), card("a"), card("b")])).toBe(2);
  });

  it("Given an empty deck (everything hidden), Then the total is 0", () => {
    expect(questionTotal([])).toBe(0);
  });
});

describe("loadProAnswer (paid answer behind the proxy gate)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const card = (slug: string): QuestionCard => ({ id: `kb-${slug}`, title: slug, level: "senior", access: "pro", max: true, topic: "system-design", href: `/interview/system-design/${slug}/` });
  const answering = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

  it("Given a Max-only question the member cannot read, When the proxy says max_required, Then max (the Max lock, not the Pro one)", async () => {
    answering(403, { error: "max_required" });
    expect(await loadProAnswer("vi", card("max-a"))).toBe("max");
  });

  it("Given a Pro question without Pro, When the proxy says pro_required, Then locked", async () => {
    answering(403, { error: "pro_required" });
    expect(await loadProAnswer("vi", card("max-b"))).toBe("locked");
  });
});

describe("sameIdeaCard", () => {
  const card = (id: string, set?: string, level: QuestionCard["level"] = "mid"): QuestionCard => ({ id, title: id, level, access: "free", topic: "sql", ...(set ? { set } : {}), href: `/interview/sql/${id}/` });
  const cards = [card("a", "joins"), card("b", "joins", "senior"), card("c", "joins"), card("d", "index"), card("e")];

  it("Given a missed question, Then an unanswered one from the same set, same level first", () => {
    expect(sameIdeaCard(cards, cards[0], { a: 1 })?.id).toBe("c");
    expect(sameIdeaCard(cards, cards[0], { a: 1, c: 1 })?.id).toBe("b");
  });

  it("Given the whole set is done, or a question without a set, Then nothing", () => {
    expect(sameIdeaCard(cards, cards[0], { a: 1, b: 1, c: 1 })).toBeUndefined();
    expect(sameIdeaCard(cards, cards[4], {})).toBeUndefined();
  });
});
