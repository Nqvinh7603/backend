import { describe, expect, it } from "vitest";
import { firstName, MAX_CONVERSATIONS, type OttoMessage, parseConversations, suggestionKeys, toConversation, upsertConversation } from "./ask-otto";

describe("suggestionKeys", () => {
  it("given a free member or a guest, when picking, then asks what Pro adds; a Pro member gets the AI quota instead", () => {
    expect(suggestionKeys(undefined)).toEqual(["start", "pro", "tx", "cram"]);
    expect(suggestionKeys("FREE")).toEqual(["start", "pro", "tx", "cram"]);
    expect(suggestionKeys("PRO")).toEqual(["start", "quota", "tx", "cram"]);
    expect(suggestionKeys("MAX")).toContain("quota");
  });
});

describe("firstName", () => {
  it("given a Vietnamese full name, when greeting in vi, then uses the last word; en uses the first", () => {
    expect(firstName("Nguyễn Quang Vinh", "vi")).toBe("Vinh");
    expect(firstName("Jane Doe", "en")).toBe("Jane");
    expect(firstName("  ", "vi")).toBeUndefined();
    expect(firstName("someone@example.com", "vi")).toBeUndefined();
    expect(firstName(undefined, "en")).toBeUndefined();
  });
});

describe("recent conversations", () => {
  const done = (id: number, role: "user" | "assistant", text: string): OttoMessage => ({ id, role, text });

  it("given finished messages, when turned into a conversation, then drops streaming and failed ones and titles it by the first question", () => {
    const c = toConversation("a", [done(1, "user", "ACID là gì?"), done(2, "assistant", "Bốn lời hứa."), { id: 3, role: "assistant", text: "", streaming: true }, { id: 4, role: "assistant", text: "x", error: "failed" }], 10);
    expect(c).toEqual({ id: "a", title: "ACID là gì?", at: 10, messages: [{ role: "user", text: "ACID là gì?" }, { role: "assistant", text: "Bốn lời hứa." }] });
    expect(toConversation("b", [], 1)).toBeNull();
  });

  it("given a full list, when one is saved, then it moves to the top, replaces its old copy and keeps at most five", () => {
    const list = Array.from({ length: MAX_CONVERSATIONS }, (_, i) => ({ id: `c${i}`, title: `t${i}`, at: i, messages: [] }));
    const next = upsertConversation(list, { id: "c3", title: "new", at: 99, messages: [] });
    expect(next.map((c) => c.id)).toEqual(["c3", "c0", "c1", "c2", "c4"]);
    expect(upsertConversation(list, { id: "z", title: "z", at: 1, messages: [] })).toHaveLength(MAX_CONVERSATIONS);
  });

  it("given broken or foreign storage, when parsed, then returns only well-formed conversations", () => {
    expect(parseConversations(null)).toEqual([]);
    expect(parseConversations("{not json")).toEqual([]);
    expect(parseConversations('{"a":1}')).toEqual([]);
    expect(parseConversations('[{"id":"a","title":"t","at":1,"messages":[]},{"id":2}]')).toHaveLength(1);
  });
});
